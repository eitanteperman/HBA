"""
Limpieza de ruido de los mapas de luz con Open Image Denoise (la biblioteca viene adentro de bpy).
"""
import ctypes as C
import glob
import os

import numpy as np
from scipy import ndimage as nd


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


def rellenar(capas, cartas, eps=.012):
    """Los téxeles tapados por otra pieza toman la luz del vecino más cercano de su misma carta;
    el espacio entre cartas se llena para que nada oscuro se cuele por los bordes."""
    A = capas['A']
    val = np.zeros(A.shape, bool)
    for c in cartas:
        y0, y1, x0, x1 = rect(c)
        a = A[y0:y1, x0:x1]
        ok = a > max(eps, .10 * np.median(a[a > eps])) if (a > eps).any() else None
        if ok is None:
            continue
        val[y0:y1, x0:x1] = True
        if not ok.all():
            i = nd.distance_transform_edt(~ok, return_distances=False, return_indices=True)
            for k in capas:
                s = capas[k][y0:y1, x0:x1]
                capas[k][y0:y1, x0:x1] = s[i[0], i[1]]
    i = nd.distance_transform_edt(~val, return_distances=False, return_indices=True)
    return {k: v[i[0], i[1]] for k, v in capas.items()}
