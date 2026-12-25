"""
Empaqueta geometría + luz para la web.

  maqueta.bin   gzip: [u32 largo][json][planos]  (deltas por componente: comprime mejor)
  luz-S/A/W     mapas de luz en grises

uso: python exportar.py <carpeta_calculo> <salida> [lado de los mapas...]
"""
import gzip
import json
import math
import os
import pickle
import struct
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import edificio as E

ESC = 500.0            # 2 mm
KS, KA, KW = 1.5, 1.5, 12.0
LIMPIAR = os.environ.get('LIMPIAR', '1') == '1'


def cod(v, capa):
    if capa == 'W':
        return np.clip(np.round(np.cbrt(np.clip(v, 0, None) / KW) * 255), 0, 255).astype(np.uint8)
    k = KS if capa == 'S' else KA
    return np.clip(np.round(np.sqrt(np.clip(v, 0, None) / k) * 255), 0, 255).astype(np.uint8)


class Planos:
    """Cada componente se guarda en su propio plano, como diferencia con el anterior."""

    def __init__(self):
        self.meta, self.buf = {}, []

    def agregar(self, nombre, a, delta=True):
        a = np.asarray(a)
        if a.ndim == 1:
            a = a[:, None]
        n, c = a.shape
        tipo = {np.dtype('int16'): 'i16', np.dtype('uint16'): 'u16', np.dtype('uint8'): 'u8', np.dtype('int8'): 'i8', np.dtype('uint32'): 'u32'}[a.dtype]
        partes = []
        for k in range(c):
            x = a[:, k]
            if delta:
                ent = x.astype(np.int64)
                d = np.diff(ent, prepend=0)
                bits = a.dtype.itemsize * 8
                d = d & ((1 << bits) - 1)
                # zigzag para que los negativos chicos sigan siendo chicos
                m = 1 << (bits - 1)
                sd = np.where(d >= m, d - (1 << bits), d)
                z = np.where(sd >= 0, sd * 2, -sd * 2 - 1).astype(np.uint64)
                for b in range(a.dtype.itemsize):
                    partes.append(((z >> np.uint64(8 * b)) & np.uint64(255)).astype(np.uint8).tobytes())
            else:
                partes.append(x.tobytes())
        self.meta[nombre] = dict(t=tipo, n=int(n), c=int(c), d=int(delta))
        self.buf.append((nombre, b''.join(partes)))

    def escribir(self, ruta, extra):
        cab = dict(extra); cab['planos'] = self.meta; cab['orden'] = [n for n, _ in self.buf]
        j = json.dumps(cab, separators=(',', ':')).encode()
        crudo = struct.pack('<I', len(j)) + j + b''.join(b for _, b in self.buf)
        z = gzip.compress(crudo, 9, mtime=0)
        open(ruta, 'wb').write(z)
        return len(crudo), len(z)


def rellenar_ocultos(idx, luz, a, eps=.012):
    """Un vértice embutido en otra pieza no recibe luz: toma la de sus vecinos de cara."""
    n = len(a)
    osc = a < eps
    for _ in range(2):
        acum = np.zeros((n, luz.shape[1])); cnt = np.zeros(n)
        for i, j, k in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
            t = idx[:, i]
            for o in (idx[:, j], idx[:, k]):
                ok = osc[t] & ~osc[o]
                np.add.at(acum, t[ok], luz[o[ok]]); np.add.at(cnt, t[ok], 1)
        ok = osc & (cnt > 0)
        luz[ok] = acum[ok] / cnt[ok][:, None]
        osc = osc & ~ok
    return luz


def main():
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    G = pickle.load(open(src + '/geo.pkl', 'rb'))
    ms = json.load(open(src + '/muestras.json'))
    L, V = G['L'], G['V']
    g = E.construir()
    lv = {c: np.load('%s/V_%s.npy' % (src, c)) for c in 'SAW'}
    nV = len(V['pos'])
    cort = np.array(ms['cort'], int)
    luz = np.stack([lv[c][:nV] for c in 'SAW'], -1)
    o = nV
    rev = np.stack([lv[c][o:o + len(cort)] for c in 'SAW'], -1)
    o += len(cort)
    luz[cort] = luz[cort] * .45 + rev * .62       # tela: deja pasar la luz de adentro
    # lo que quedó encerrado adentro de otra pieza no se ve nunca: no viaja
    nada = (luz[:, 0] < .004) & (luz[:, 1] < .004) & (luz[:, 2] < .01)
    tri = V['idx'][~nada[V['idx']].all(1)]
    from limpiar import alisar_piezas, oidn, rect, rellenar
    if LIMPIAR:
        luz = alisar_piezas(V, luz, luz[:, 1] > .012)
    luz = rellenar_ocultos(V['idx'], luz, luz[:, 1].copy())
    usados = np.unique(tri)
    mapa_ = np.full(nV, -1); mapa_[usados] = np.arange(len(usados))
    print('triángulos V %d -> %d, vértices %d -> %d' % (len(V['idx']), len(tri), nV, len(usados)))
    pos = [V['pos'][usados]]; lz = [luz[usados]]; mat = [V['mat'][usados]]; bay = [V['bay'][usados]]; ton = [V['tono'][usados]]; idx = [mapa_[tri]]
    base = len(usados)
    P = Planos()
    arboles = []
    for t, (x, y, sc, giro, m) in enumerate(E.ARBOLES):
        nh, ntr = ms['arb'][t]
        fr = np.stack([lv[c][o:o + nh] for c in 'SAW'], -1); o += nh
        bk = np.stack([lv[c][o:o + nh] for c in 'SAW'], -1); o += nh
        tr = np.stack([lv[c][o:o + ntr] for c in 'SAW'], -1); o += ntr
        # la espuma deja pasar un poco de luz
        f2, b2 = fr * .8 + bk * .2, bk * .8 + fr * .2
        P.agregar('h%d' % t, np.concatenate([np.stack([cod(f2[:, i], c) for i, c in enumerate('SAW')], -1), np.stack([cod(b2[:, i], c) for i, c in enumerate('SAW')], -1)], 1), delta=False)
        arboles.append([x, y, sc, giro, m, nh])
        import hornear as H
        T = H.aplanar_V([q for q in g.arboles[m].V if q['mat'] == E.TRONCO])
        c_, s_ = math.cos(giro), math.sin(giro)
        R = np.array([[c_, -s_, 0], [s_, c_, 0], [0, 0, 1]])
        tr = rellenar_ocultos(T['idx'], tr, tr[:, 1].copy())
        pos.append((T['pos'] * sc) @ R.T + np.array([x, y, 0.])); lz.append(tr); mat.append(T['mat']); bay.append(T['bay']); ton.append(T['tono']); idx.append(T['idx'] + base)
        base += ntr
    for m, a in enumerate(g.arboles):
        P.agregar('c%d' % m, np.round(a.centros * ESC).astype(np.int16), delta=False)
    pos, lz, mat, bay, ton, idx = map(np.concatenate, (pos, lz, mat, bay, ton, idx))
    P.agregar('Vp', np.round(pos * ESC).astype(np.int16))
    P.agregar('Vl', np.stack([cod(lz[:, i], c) for i, c in enumerate('SAW')], -1))
    P.agregar('Vm', mat); P.agregar('Vb', bay)
    P.agregar('Vt', np.clip(np.round(ton * 1000), -127, 127).astype(np.int8))
    P.agregar('Vi', idx.reshape(-1).astype(np.uint32))
    P.agregar('Lp', np.clip(np.round(L['pos'] * ESC), -32767, 32767).astype(np.int16))   # la mesa llega a 65,59 m: 6 cm más de lo que entra
    P.agregar('Lu', np.round(L['uv'] * 65535).astype(np.uint16))
    P.agregar('Lq', np.clip(np.round(L['q'] * 200), -32767, 32767).astype(np.int16))
    P.agregar('Lm', L['mat']); P.agregar('Lb', L['bay'])
    P.agregar('Lt', np.clip(np.round(L['tono'] * 1000), -127, 127).astype(np.int8))
    P.agregar('Li', L['idx'].reshape(-1).astype(np.uint32))
    # vidrios (abanico por polígono)
    gp, gi, gb = [], [], []
    for q in G['vidrios']:
        b = len(gp); gp += [p for p in q['pts']]; gb += [q['bay']] * len(q['pts'])
        gi += [(b, b + k, b + k + 1) for k in range(1, len(q['pts']) - 1)]
    P.agregar('Gp', np.round(np.array(gp) * ESC).astype(np.int16)); P.agregar('Gb', np.array(gb, np.uint8)); P.agregar('Gi', np.array(gi, np.uint32).reshape(-1))
    extra = dict(esc=ESC, k=[KS, KA, KW], arboles=arboles, vanos=[[v['id'], v['tipo']] + [round(c, 2) for c in v['c']] for v in G['vanos']],
                 puerta=G['puerta'], farol=G['farol'], altura=E.ALTURA, colores={str(k): E_hex(k) for k in range(22)})
    a, b = P.escribir(out + '/maqueta.bin', extra)
    print('maqueta.bin crudo %.0f KB  gzip %.0f KB' % (a / 1024, b / 1024), ' V', len(pos), 'L', len(L['pos']))
    capas = {c: np.load('%s/L_%s.npy' % (src, c)) for c in 'SAW'}
    capas['W'] = np.minimum(capas['W'], KW)
    adentro = np.zeros(capas['A'].shape, bool)
    for p, c in zip(g.L, L['cartas']):
        if 'cala' in p:
            # la última hilera de téxeles de la pizarra ya cae adentro del tambor y trae la luz de la cortina
            y0, y1, x0, x1 = rect(c)
            hueco = nd.binary_opening(capas['A'][y0:y1, x0:x1] < .012, iterations=3)
            adentro[y0:y1, x0:x1] = nd.binary_dilation(hueco, iterations=4)
    capas = rellenar(capas, L['cartas'], sin=adentro)
    for c in 'SAW':
        im = oidn(capas[c]) if LIMPIAR and c != 'W' else capas[c]
        q = cod(im, c)
        I = Image.fromarray(q, 'L')      # fila 0 = v 0
        for lado in [int(x) for x in sys.argv[3:]] or [L['N']]:
            J = I if lado == L['N'] else I.resize((lado, lado), Image.BOX)
            r = '%s/luz-%s-%d.webp' % (out, c, lado)
            J.save(r, quality=int(os.environ.get('Q', 94 if c == 'W' else 82)), method=6)      # W es tan tenue que con menos se le ven los cuadraditos
            print(r, '%.0f KB' % (os.path.getsize(r) / 1024))


def E_hex(k):
    import importlib
    HEX = {E.MURO: '#efe7d8', E.MOLDURA: '#f4ede0', E.PIZARRA: '#75806f', E.HIERRO: '#2c332c', E.MADERA: '#9c7a58', E.CALLE: '#80867a', E.VEREDA: '#d9d1c1',
           E.VECINO: '#cbb596', E.PUERTA: '#475043', E.MARCO: '#f2ebdd', E.INTERIOR: '#e9dcc4', E.CORTINA: '#f5eee0', E.HOJA: '#7f8a74', E.TRONCO: '#67594a',
           E.GENTE: '#f6f1e7', E.FONDO: '#475445', E.LATON: '#b1894c', E.CORDON: '#c4bcab', E.AZOTEA: '#d3c8b3', E.POSTIGO: '#727e6c', E.ZOCALO: '#d6ccba', E.LAMPARA: '#fff1d6'}
    return HEX[k]


if __name__ == '__main__':
    main()
