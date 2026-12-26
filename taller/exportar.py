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
import hornear as H
from afinar import HOJAS, PIEZAS, fino

ESC = 500.0            # 2 mm
KS, KA, KW = 1.5, 1.5, 12.0
_a, _e = (math.radians(H.SOL[k]) for k in ('az', 'elev'))
SOL = [round(v, 4) for v in (math.cos(_a) * math.cos(_e), math.sin(_a) * math.cos(_e), math.sin(_e))]      # hacia dónde está el sol: la página calcula con él la sombra de los que caminan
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


def grupos_de(pos, piezas, mat=None):
    """A qué grupo móvil pertenece cada vértice: se lo reconoce por su lugar."""
    clave = lambda p: tuple(np.round(p * 1000).astype(int))
    de = {clave(p): q['grupo'] for q in piezas if q['grupo'] and q['mat'] == E.POSTIGO for p in np.asarray(q['v'])}
    return np.array([de.get(clave(p), 0) if mat is None or mat[i] == E.POSTIGO else 0 for i, p in enumerate(pos)], np.uint8)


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
    ga = [grupos_de(V['pos'][usados], g.V)]
    arboles = []
    for t, (x, y, sc, giro, m) in enumerate(E.ARBOLES):
        nh, ntr = ms['arb'][t]
        fr = np.stack([lv[c][o:o + nh] for c in 'SAW'], -1); o += nh
        bk = np.stack([lv[c][o:o + nh] for c in 'SAW'], -1); o += nh
        tr = np.stack([lv[c][o:o + ntr] for c in 'SAW'], -1); o += ntr
        # la espuma deja pasar un poco de luz
        f2, b2 = fr * .8 + bk * .2, bk * .8 + fr * .2
        P.agregar('h%d' % t, fino(np.concatenate([np.stack([cod(f2[:, i], c) for i, c in enumerate('SAW')], -1), np.stack([cod(b2[:, i], c) for i, c in enumerate('SAW')], -1)], 1), HOJAS), delta=False)
        arboles.append([x, y, sc, giro, m, nh])
        T = H.aplanar_V([q for q in g.arboles[m].V if q['mat'] == E.TRONCO])
        c_, s_ = math.cos(giro), math.sin(giro)
        R = np.array([[c_, -s_, 0], [s_, c_, 0], [0, 0, 1]])
        tr = rellenar_ocultos(T['idx'], tr, tr[:, 1].copy())
        pos.append((T['pos'] * sc) @ R.T + np.array([x, y, 0.])); lz.append(tr); mat.append(T['mat']); ga.append(np.zeros(ntr, np.uint8)); bay.append(T['bay']); ton.append(T['tono']); idx.append(T['idx'] + base)
        base += ntr
    # la gente camina: su luz no puede depender de dónde está parada. Del lado del sol, de espaldas, y arriba
    G_ = [q for q in g.V if q['mat'] == E.GENTE]; T = H.aplanar_V(G_)
    s = np.maximum(0, T['nor'] @ np.array(SOL)); ar = np.abs(T['nor'][:, 2])
    pos.append(T['pos']); lz.append(np.stack([s * 1.15 + .04, .46 + .30 * ar, np.full(len(s), .12)], -1)); mat.append(T['mat']); bay.append(T['bay']); ton.append(T['tono']); idx.append(T['idx'] + base)
    ga.append(np.concatenate([np.full(n_, q['grupo'], np.uint8) for q, n_ in zip(G_, (len(H.aplanar_V([q])['pos']) for q in G_))]))
    for m, a in enumerate(g.arboles):
        P.agregar('c%d' % m, np.round(a.centros * ESC).astype(np.int16), delta=False)
    pos, lz, mat, bay, ton, idx = map(np.concatenate, (pos, lz, mat, bay, ton, idx))
    P.agregar('Vp', np.round(pos * ESC).astype(np.int16))
    P.agregar('Vl', fino(np.stack([cod(lz[:, i], c) for i, c in enumerate('SAW')], -1), PIEZAS))
    P.agregar('Vg', np.concatenate(ga)); P.agregar('Lg', grupos_de(L['pos'], [dict(v=q['P'].reshape(-1, 3), grupo=q['grupo'], mat=q['mat']) for q in g.L], L['mat']))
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
    extra = dict(sol=SOL, grupos=g.grupos, esc=ESC, k=[KS, KA, KW], arboles=arboles, vanos=[[v['id'], v['tipo']] + [round(c, 2) for c in v['c']] for v in G['vanos']],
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
