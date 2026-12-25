"""
Limpieza del ruido del cálculo.

  oidn          sol y cielo de los paños, con Open Image Denoise (la biblioteca viene adentro de bpy)
  alisar        luz de las ventanas en los paños: es tan débil y salpicada que oidn la convierte en manchas
  alisar_piezas lo mismo para la luz guardada en los vértices, que no es una imagen
"""
import ctypes as C
import glob
import os

import numpy as np
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree


def _lib():
    import importlib.util
    d = os.path.join(os.path.dirname(importlib.util.find_spec('bpy').origin), 'lib')
    for n in ('libtbb.so*', 'libOpenImageDenoise_core.so*', 'libOpenImageDenoise.so*'):
        for f in sorted(glob.glob(os.path.join(d, n))):
            try:
                l = C.CDLL(f, mode=C.RTLD_GLOBAL)
            except OSError:
                pass
    return l


def oidn(img):
    """img: alto x ancho, float32 lineal. Devuelve la imagen limpia."""
    l = _lib()
    P = C.c_void_p
    l.oidnNewDevice.restype = P; l.oidnNewDevice.argtypes = [C.c_int]
    l.oidnNewFilter.restype = P; l.oidnNewFilter.argtypes = [P, C.c_char_p]
    l.oidnCommitDevice.argtypes = [P]; l.oidnCommitFilter.argtypes = [P]; l.oidnExecuteFilter.argtypes = [P]
    l.oidnSetSharedFilterImage.argtypes = [P, C.c_char_p, P, C.c_int] + [C.c_size_t] * 5
    l.oidnGetDeviceError.argtypes = [P, C.POINTER(C.c_char_p)]; l.oidnGetDeviceError.restype = C.c_int
    dev = l.oidnNewDevice(1); l.oidnCommitDevice(dev)
    h, w = img.shape
    a = np.repeat(img[..., None], 3, -1).astype(np.float32).copy(order='C'); b = np.zeros_like(a)
    f = l.oidnNewFilter(dev, b'RT')
    l.oidnSetFilterBool.argtypes = [P, C.c_char_p, C.c_bool]; l.oidnSetFilterBool(f, b'hdr', True)
    l.oidnSetSharedFilterImage(f, b'color', a.ctypes.data, 3, w, h, 0, 0, 0)
    l.oidnSetSharedFilterImage(f, b'output', b.ctypes.data, 3, w, h, 0, 0, 0)
    l.oidnCommitFilter(f); l.oidnExecuteFilter(f)
    m = C.c_char_p()
    if l.oidnGetDeviceError(dev, C.byref(m)):
        raise RuntimeError(m.value)
    return b.mean(-1)


def rect(c):
    w, h = (c['h'], c['w']) if c['rot'] else (c['w'], c['h'])
    return c['y'], c['y'] + h, c['x'], c['x'] + w


def alisar(v, ok, c=.02):
    """Promedia cada téxel con sus vecinos de carta hasta donde la diferencia se explique por ruido.
    Va de lo borroso a lo nítido y sólo recupera el detalle que supera el ruido esperable (que crece con la luz: c),
    así la luz tenue queda lisa y los bordes de luz de verdad, filosos."""
    v = np.where(ok, v, 0).astype(np.float64)
    # uno o dos téxeles sueltos, más claros que todo lo que los rodea, son ruido (donde hay buena luz se saca sólo el que está solo)
    dos, tres = (nd.rank_filter(v, -k, size=3, mode='nearest') for k in (2, 3))
    v = np.minimum(v, np.where(tres < .05, tres, dos))
    est = None
    for s, k0, k1 in ((6, 0, 0), (3, 1.6, 3.6), (1.5, 2, 4.5), (.75, 2.6, 5.5), (0, 3.5, 7)):
        g = nd.gaussian_filter(v, s, mode='constant', truncate=2.5) / np.maximum(nd.gaussian_filter(ok.astype(np.float64), s, mode='constant', truncate=2.5), 1e-6) if s else v
        if est is None:
            est = g
            continue
        z = np.abs(g - est) / np.sqrt(c * np.maximum(est, 1e-5) / max(4 * np.pi * s * s, 1))
        w = np.clip((z - k0) / (k1 - k0), 0, 1)
        est = np.where(ok, est + w * w * (3 - 2 * w) * (g - est), est)
    return est


def rellenar(capas, cartas, eps=.012, sin=None):
    """Los téxeles tapados por otra pieza toman la luz del vecino más cercano de su misma carta;
    el espacio entre cartas se llena para que nada oscuro se cuele por los bordes.
    La capa W se alisa antes, sólo con los téxeles que quedaron al aire (menos los marcados en sin)."""
    A = capas['A']
    val = np.zeros(A.shape, bool)
    for c in cartas:
        y0, y1, x0, x1 = rect(c)
        a = A[y0:y1, x0:x1]
        ok = a > max(eps, .10 * np.median(a[a > eps])) if (a > eps).any() else None
        if ok is None:
            continue
        val[y0:y1, x0:x1] = True
        okW = ok if sin is None else ok & ~sin[y0:y1, x0:x1]
        capas['W'][y0:y1, x0:x1] = alisar(capas['W'][y0:y1, x0:x1], okW)
        for k in capas:
            m = okW if k == 'W' else ok
            if not m.all():
                i = nd.distance_transform_edt(~m, return_distances=False, return_indices=True)
                capas[k][y0:y1, x0:x1] = capas[k][y0:y1, x0:x1][i[0], i[1]]
    i = nd.distance_transform_edt(~val, return_distances=False, return_indices=True)
    return {k: v[i[0], i[1]] for k, v in capas.items()}


def soldar(V, val):
    """Grupos de vértices que son el mismo punto de la misma pieza en caras casi alineadas.
    Cada cara mide su luz por separado: si no se promedian, una curva hecha de tramos se ve como un damero."""
    n = len(V['pos'])
    p = np.round(V['pos'] * 500).astype(np.int64)
    o = np.lexsort((p[:, 2], p[:, 1], p[:, 0], V['pid']))
    ii, jj = [], []
    for salto in range(1, 9):
        a, b = o[:-salto], o[salto:]
        ok = (V['pid'][a] == V['pid'][b]) & (p[a] == p[b]).all(1) & ((V['nor'][a] * V['nor'][b]).sum(1) > .90) & val[a] & val[b]
        ii.append(a[ok]); jj.append(b[ok])
    ii, jj = np.concatenate(ii), np.concatenate(jj)
    return connected_components(coo_matrix((np.ones(len(ii), bool), (ii, jj)), (n, n)), directed=False)[1]


def alisar_piezas(V, luz, val, c=.006, radio=.32):
    """Limpia la luz guardada en los vértices de las piezas. luz: columnas S, A, W; val: los que quedaron al aire.
      1. los puntos repetidos de caras casi alineadas toman el promedio (las tres capas);
      2. en W, un vértice mucho más claro que la mediana de sus vecinos es ruido: toma la mediana;
      3. en W, cada uno se promedia con los vecinos cuya diferencia se explica por ruido. Un borde de luz verdadero no entra.
    Vecinos: los de su misma cara y los que tiene cerca, en el mismo plano y mirando para el mismo lado."""
    n, k = len(luz), soldar(V, val)
    m = k.max() + 1
    peso = np.maximum(np.bincount(k, val, m), 1e-9)
    prom = lambda x: np.bincount(k, x * val, m) / peso
    L = np.stack([prom(luz[:, i]) for i in range(3)], -1)
    viv = np.bincount(k, val, m) > 0
    P = np.stack([np.bincount(k, V['pos'][:, i], m) for i in range(3)], -1) / np.bincount(k, minlength=m)[:, None]
    N = np.stack([np.bincount(k, V['nor'][:, i], m) for i in range(3)], -1)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    # aristas: las de los triángulos y las de cercanía
    t = k[V['idx']]
    a = np.concatenate([t[:, 0], t[:, 1], t[:, 2]]); b = np.concatenate([t[:, 1], t[:, 2], t[:, 0]])
    q = np.where(viv)[0]
    d, j = cKDTree(P[q]).query(P[q], k=25, distance_upper_bound=radio)
    i = np.repeat(q, 24); ok = np.isfinite(d[:, 1:].reshape(-1)); i = i[ok]; j = q[j[:, 1:].reshape(-1)[ok]]
    plano = np.abs(((P[j] - P[i]) * N[i]).sum(1)) < .05
    a, b = np.concatenate([a, b, i[plano], j[plano]]), np.concatenate([b, a, j[plano], i[plano]])
    ok = (a != b) & viv[a] & viv[b] & ((N[a] * N[b]).sum(1) > .80)
    e = np.unique(a[ok] * m + b[ok])
    a, b = e // m, e % m
    pd = np.exp(-(np.linalg.norm(P[a] - P[b], axis=1) / (radio * .6)) ** 2)
    w = L[:, 2].copy()
    for _ in range(2):                                   # atípicos contra la mediana
        o = np.lexsort((w[b], a))
        ini = np.searchsorted(a[o], np.arange(m)); cuantos = np.bincount(a, minlength=m)
        med = np.where(cuantos > 1, w[b[o[np.minimum(ini + cuantos // 2, len(o) - 1)]]], w)
        w = np.where(w > med * 1.8 + 3.5 * np.sqrt(c * np.maximum(med, 2e-4)), med, w)
    for _ in range(4):                                   # suavizado que respeta los bordes
        z = np.abs(w[a] - w[b]) / np.sqrt(2 * c * np.maximum(.5 * (w[a] + w[b]), 2e-4))
        g = pd * np.exp(-(z / 2.6) ** 2)
        w = (w + np.bincount(a, g * w[b], m)) / (1 + np.bincount(a, g, m))
    L[:, 2] = w
    return np.where(val[:, None], L[k], luz)
