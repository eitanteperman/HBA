"""
Calcula la luz de la maqueta con Cycles y la guarda en tres capas sueltas:

  S  sol bajo del atardecer        A  cielo (relleno parejo)        W  luz de las ventanas

El navegador sólo hace  color = material * (S*sol + A*cielo + W*ventana[i])  y por eso
puede anochecer, prender una ventana o subir la luz sin volver a calcular nada.

uso:  python hornear.py <salida> <lado_atlas> <muestras_L> <muestras_V> [capas] [LV]

Para un retoque chico no hace falta rehacer los mapas enteros: con R en lugar de L se recalculan sólo los paños
que tocan las zonas dadas (cilindros "x,y,radio,z0,z1;…") encima de los L_*.npy que ya estén en la carpeta:
      python hornear.py /tmp/luz 2048 128 384 SAW RV "4.36,4.36,3.3,18.5,22.3"
"""
import json
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import edificio as E
from limpiar import rect

SOL = dict(az=165, elev=21, angulo=2.6)


# ---------------------------------------------------------------- aplanado
def normal_quad(a, b, c, d):
    n = np.cross(c - a, d - b)
    l = np.linalg.norm(n)
    return n / l if l > 1e-12 else np.array([0, 0, 1.0])


def realce(P):
    """La puerta de la ochava se mira de cerca: ahí la luz va con más definición."""
    x, y, z = P.reshape(-1, 3).mean(0)
    if -.05 < z < 6.0 and x + y < 7.2 and x > -.8 and y > -.8:
        return 2.1 if z > .05 else 1.5
    return 1.0


def cartas(g, D):
    """Un rectángulo de atlas por grilla. Los filetes finos reciben al menos ~1 téxel."""
    out = []
    for p in g.L:
        P = p['P']
        du = np.linalg.norm(np.diff(P, axis=0), axis=2).max(1)
        dv = np.linalg.norm(np.diff(P, axis=1), axis=2).max(0)
        d = D * p['dens'] * realce(P)
        su = np.maximum(du * d, np.where(du > .006, 1.15, .4))
        sv = np.maximum(dv * d, np.where(dv > .006, 1.15, .4))
        w = int(max(2, math.ceil(su.sum()) + 1))
        h = int(max(2, math.ceil(sv.sum()) + 1))
        cu = np.concatenate([[0], np.cumsum(su)]) / su.sum()
        cv = np.concatenate([[0], np.cumsum(sv)]) / sv.sum()
        qu = np.concatenate([[0], np.cumsum(du)])
        qv = np.concatenate([[0], np.cumsum(dv)])
        out.append(dict(w=w, h=h, cu=cu, cv=cv, qu=qu, qv=qv, rot=h > w))
    return out


def empacar(cs, N, pad=2):
    """Empaque por silueta (skyline). Devuelve False si no entra."""
    orden = sorted(range(len(cs)), key=lambda i: (-min(cs[i]['w'], cs[i]['h']), -max(cs[i]['w'], cs[i]['h'])))
    sky = [(0, 0, N)]  # x, y, ancho
    alto = 0
    for i in orden:
        c = cs[i]
        w, h = (c['h'], c['w']) if c['rot'] else (c['w'], c['h'])
        w += 2 * pad; h += 2 * pad
        if w > N:
            return False
        mejor = None
        for k in range(len(sky)):
            x = sky[k][0]
            if x + w > N:
                break
            y, falta, j = 0, w, k
            while falta > 0:
                y = max(y, sky[j][1])
                falta -= sky[j][2]
                j += 1
                if falta > 0 and j >= len(sky):
                    break
            if falta > 0:
                continue
            if mejor is None or (y + h, x) < mejor[:2]:
                mejor = (y + h, x, y, k)
        if mejor is None:
            return False
        top, x, y, k = mejor
        if top > N:
            return False
        c['x'], c['y'] = x + pad, y + pad
        nuevo = [(x, top, w)]
        res = []
        for (sx, sy, sw) in sky:
            if sx + sw <= x or sx >= x + w:
                res.append((sx, sy, sw))
            else:
                if sx < x:
                    res.append((sx, sy, x - sx))
                if sx + sw > x + w:
                    res.append((x + w, sy, sx + sw - x - w))
        res += nuevo
        res.sort()
        sky = [res[0]]
        for s in res[1:]:
            if s[1] == sky[-1][1]:
                sky[-1] = (sky[-1][0], s[1], sky[-1][2] + s[2])
            else:
                sky.append(s)
        alto = max(alto, top)
    return alto


def aplanar_L(g, N, D=None):
    if D is None:
        lo, hi = 8.0, 400.0
        for _ in range(12):
            m = (lo + hi) / 2
            cs = cartas(g, m)
            if empacar(cs, N):
                lo = m
            else:
                hi = m
        D = lo
    cs = cartas(g, D)
    alto = empacar(cs, N)
    assert alto, 'no entra'
    pos, uv, uvb, q, mat, bay, tono, idx, suave = [], [], [], [], [], [], [], [], []
    b = 0
    for p, c in zip(g.L, cs):
        P = p['P']
        m, n = P.shape[:2]
        U = .5 + c['cu'] * (c['w'] - 1)
        V = .5 + c['cv'] * (c['h'] - 1)
        UU, VV = np.meshgrid(U, V, indexing='ij')
        k_ = .07                                     # el borde cae justo en el centro del téxel: se estira apenas
        UB = UU + (c['cu'][:, None] * 2 - 1) * k_
        VB = VV + (c['cv'][None, :] * 2 - 1) * k_
        if c['rot']:
            X, Y, XB, YB = c['x'] + VV, c['y'] + UU, c['x'] + VB, c['y'] + UB
        else:
            X, Y, XB, YB = c['x'] + UU, c['y'] + VV, c['x'] + UB, c['y'] + VB
        uvb.append(np.stack([XB, YB], -1).reshape(-1, 2) / N)
        QU, QV = np.meshgrid(c['qu'], c['qv'], indexing='ij')
        if p['mat'] in (E.VEREDA, E.CALLE, E.AZOTEA, E.FONDO):
            QU, QV = P[..., 0], P[..., 1]
        pos.append(P.reshape(-1, 3))
        uv.append(np.stack([X, Y], -1).reshape(-1, 2) / N)
        q.append(np.stack([QU, QV], -1).reshape(-1, 2))
        k = m * n
        mat += [p['mat']] * k; bay += [p['bay']] * k; tono += [p['tono']] * k
        for i in range(m - 1):
            for j in range(n - 1):
                a_, b_, c_, d_ = b + i * n + j, b + (i + 1) * n + j, b + (i + 1) * n + j + 1, b + i * n + j + 1
                # diagonal más corta: mejor interpolación en superficies curvas
                if np.sum((P[i, j] - P[i + 1, j + 1]) ** 2) <= np.sum((P[i + 1, j] - P[i, j + 1]) ** 2):
                    idx += [(a_, b_, c_), (a_, c_, d_)]
                else:
                    idx += [(a_, b_, d_), (b_, c_, d_)]
                suave += [p['suave']] * 2
        b += k
    return dict(pos=np.concatenate(pos), uv=np.concatenate(uv), uvb=np.concatenate(uvb), q=np.concatenate(q), mat=np.array(mat, np.uint8), bay=np.array(bay, np.uint8),
                tono=np.array(tono, np.float32), idx=np.array(idx, np.int64), suave=np.array(suave, bool), D=D, alto=alto, cartas=cs, N=N)


def recortar(g, L):
    """Saca lo que no se ve sin mover el atlas: los paños marcados como ocultos y la pizarra que cae adentro de la torre.
    Los triángulos se van o se cortan; la luz y las coordenadas de lo que queda son las de siempre."""
    ini = np.cumsum([0] + [p['P'].shape[0] * p['P'].shape[1] for p in g.L])
    for k, p in enumerate(g.L):
        if 'real' in p:
            L['pos'][ini[k]:ini[k + 1]] = p['real'].reshape(-1, 3)
    carta = np.repeat(np.arange(len(g.L)), np.diff(ini))
    L['carta'] = carta
    fuera = np.array([bool(p.get('oculto') or 'cala' in p) for p in g.L])
    idx = [L['idx'][~fuera[carta[L['idx'][:, 0]]]]]
    sua = [L['suave'][~fuera[carta[L['idx'][:, 0]]]]]
    for k, p in enumerate(g.L):
        if 'cala' not in p or p.get('oculto'):
            continue
        cx, cy, r = p['cala']
        n = p['P'].shape[1]
        a, b = np.arange(ini[k], ini[k] + n), np.arange(ini[k] + n, ini[k] + 2 * n)    # las dos puntas de cada hilada
        A, B = L['pos'][a], L['pos'][b]
        d, o = (B - A)[:, :2], A[:, :2] - np.array([cx, cy])
        dd = (d * d).sum(1)
        medio = -(d * o).sum(1) / dd                                                   # donde la hilada pasa más cerca del eje
        media = np.sqrt(np.maximum(r * r - ((o + d * medio[:, None]) ** 2).sum(1), 0) / dd)
        T = np.clip(np.stack([medio - media, medio + media]), 0, 1)
        base = len(L['pos'])
        for c in ('pos', 'uv', 'uvb', 'q'):
            L[c] = np.concatenate([L[c]] + [L[c][a] + (L[c][b] - L[c][a]) * t[:, None] for t in T])
        for c in ('mat', 'bay', 'tono', 'carta'):
            L[c] = np.concatenate([L[c], L[c][a], L[c][a]])
        c0, c1 = base + np.arange(n), base + n + np.arange(n)
        for i, j, sobra in ((a, c0, T[0] < 1e-6), (c1, b, T[1] > 1 - 1e-6)):
            for q in range(n - 1):
                if not (sobra[q] and sobra[q + 1]):
                    idx.append(np.array([(i[q], j[q], j[q + 1]), (i[q], j[q + 1], i[q + 1])]))
                    sua.append(np.array([p['suave']] * 2))
    L['idx'], L['suave'] = np.concatenate(idx), np.concatenate(sua)
    return L


def tocados(g, zonas):
    """Paños que pasan por alguna zona: (x, y, radio, z0, z1)."""
    out = []
    for k, p in enumerate(g.L):
        P = p['P']
        if p.get('oculto'):
            continue
        t = np.linspace(0, 1, 41)
        u = np.clip(np.linspace(0, P.shape[0] - 1, max(41, P.shape[0] * 4)), 0, P.shape[0] - 1)
        i = np.minimum(u.astype(int), P.shape[0] - 2); fu = (u - i)[:, None, None]
        Q = P[i] * (1 - fu) + P[i + 1] * fu
        Q = np.concatenate([Q[:, :-1, None] * (1 - t[:, None]) + Q[:, 1:, None] * t[:, None]]).reshape(-1, 3)
        for x, y, r, z0, z1 in zonas:
            if ((np.hypot(Q[:, 0] - x, Q[:, 1] - y) < r) & (Q[:, 2] > z0) & (Q[:, 2] < z1)).any():
                out.append(k)
                break
    return out


TIRON = (.14, .42, .85)        # cuánto se corre el punto de medición hacia el centro de la cara


def aplanar_V(piezas):
    """Vértices listos para el navegador + el punto y la normal donde se mide la luz de cada uno."""
    pos, cen_, nor, mat, bay, tono, idx, pid = [], [], [], [], [], [], [], []
    b = 0
    for ip, p in enumerate(piezas):
        v = p['v']; caras = p['f']
        # las barras finas se tratan como suaves: miden menos de un píxel
        ext = v.max(0) - v.min(0)
        suave = p['suave'] or (p['mat'] == E.HIERRO)
        if suave:
            n = np.zeros_like(v); cen = np.zeros_like(v); cnt = np.zeros(len(v))
            for f in caras:
                P = v[list(f)]
                nn = normal_quad(P[0], P[1], P[2], P[3]) if len(f) == 4 else np.cross(P[1] - P[0], P[2] - P[0])
                l = np.linalg.norm(nn)
                nn = nn / l if l > 1e-12 else nn
                ar = l if len(f) != 4 else 1.0
                c = P.mean(0)
                for i in f:
                    n[i] += nn; cen[i] += c; cnt[i] += 1
            cnt = np.maximum(cnt, 1)
            cen /= cnt[:, None]
            l = np.linalg.norm(n, axis=1, keepdims=True)
            n = np.where(l > 1e-9, n / np.maximum(l, 1e-9), np.array([0, 0, 1.0]))
            pos.append(v); cen_.append(cen); nor.append(n)
            k = len(v)
            for f in caras:
                for t in range(1, len(f) - 1):
                    idx.append((b + f[0], b + f[t], b + f[t + 1]))
        else:
            PP, CC, NN = [], [], []
            for f in caras:
                P = v[list(f)]
                nn = np.zeros(3)
                for i in range(len(P)):
                    nn += np.cross(P[i], P[(i + 1) % len(P)])
                l = np.linalg.norm(nn)
                nn = nn / l if l > 1e-12 else np.array([0, 0, 1.0])
                c = P.mean(0)
                o = b + len(PP)
                for x in P:
                    PP.append(x); CC.append(c); NN.append(nn)
                for t in range(1, len(f) - 1):
                    idx.append((o, o + t, o + t + 1))
            pos.append(np.array(PP)); cen_.append(np.array(CC)); nor.append(np.array(NN))
            k = len(PP)
        mat += [p['mat']] * k; bay += [p['bay']] * k; tono += [p['tono']] * k; pid += [ip] * k
        b += k
    return dict(pos=np.concatenate(pos), cen=np.concatenate(cen_), nor=np.concatenate(nor), mat=np.array(mat, np.uint8), bay=np.array(bay, np.uint8),
                tono=np.array(tono, np.float32), idx=np.array(idx, np.int64), pid=np.array(pid))


def hojas_arbol(a):
    """Centro y normal de cada escama de espuma."""
    p = [q for q in a.V if q['mat'] == E.HOJA][0]
    F = np.array(p['f'])
    P = p['v'][F]
    c = P.mean(1)
    n = np.cross(P[:, 2] - P[:, 0], P[:, 3] - P[:, 1])
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    return P, c, n


# ---------------------------------------------------------------- Blender
def preparar(g, L, rehacer=None):
    """Arma la escena. Devuelve el objeto con los paños a calcular: todos, o sólo los de la lista 'rehacer'."""
    import bpy
    import escena as S
    s = S.limpiar()
    ms = S.materiales()

    def panos(nombre, cual):
        idx = L['idx'][cual]
        me = bpy.data.meshes.new(nombre)
        me.from_pydata(L['pos'].tolist(), [], idx.tolist())
        fm = L['mat'][idx[:, 0]]
        usados = sorted(set(fm.tolist()))
        slot = {k: i for i, k in enumerate(usados)}
        for k in usados:
            me.materials.append(ms[k])
        me.polygons.foreach_set('material_index', [slot[int(k)] for k in fm])
        me.polygons.foreach_set('use_smooth', L['suave'][cual])
        at = me.attributes.new('tono', 'FLOAT', 'FACE')
        at.data.foreach_set('value', L['tono'][idx[:, 0]].astype(np.float32))
        ul = me.uv_layers.new(name='luz')
        ul.data.foreach_set('uv', L['uvb'][idx.reshape(-1)].astype(np.float32).reshape(-1))
        me.update()
        o = bpy.data.objects.new(nombre, me)
        bpy.context.scene.collection.objects.link(o)
        return o

    cual = np.ones(len(L['idx']), bool) if rehacer is None else np.isin(L['carta'][L['idx'][:, 0]], rehacer)
    oL = panos('L', cual)
    if not cual.all():
        panos('L_resto', ~cual)
    gg = type('G', (), {})()
    gg.L = []; gg.V = g.V; gg.tapas = g.tapas; gg.vidrios = []; gg.arboles = g.arboles
    S.malla('V', *S.juntar_V(g.V), ms)
    V, F = [], []
    for q in g.tapas:
        b = len(V); V.extend(q); F.append((b, b + 1, b + 2, b + 3))
    S.malla('tapas', V, F, [E.INTERIOR] * len(F), [0] * len(F), [0] * len(F), ms)
    mall = []
    for i, a in enumerate(g.arboles):
        o = S.malla('arbol%d' % i, *S.juntar_V(a.V), ms)
        mall.append(o.data); bpy.data.objects.remove(o)
    for k, (x, y, sc, giro, m) in enumerate(E.ARBOLES):
        o = bpy.data.objects.new('arb%d' % k, mall[m])
        o.location = (x, y, 0); o.scale = (sc,) * 3; o.rotation_euler = (0, 0, giro)
        s.collection.objects.link(o)
    return S, ms, oL


def malla_muestras(P, N, ancho, nombre='muestras'):
    """Un cuadradito por muestra; cada uno cubre exactamente un téxel."""
    import bpy
    n = len(P)
    alto = int(math.ceil(n / ancho))
    ref = np.where(np.abs(N[:, 2:3]) > .9, np.array([[1.0, 0, 0]]), np.array([[0, 0, 1.0]]))
    a = np.cross(ref, N); a /= np.linalg.norm(a, axis=1, keepdims=True)
    b = np.cross(N, a)
    e = .002
    V = np.stack([P - a * e - b * e, P + a * e - b * e, P + a * e + b * e, P - a * e + b * e], 1).reshape(-1, 3)
    me = bpy.data.meshes.new(nombre)
    me.vertices.add(n * 4); me.vertices.foreach_set('co', V.astype(np.float32).reshape(-1))
    me.loops.add(n * 4); me.loops.foreach_set('vertex_index', np.arange(n * 4, dtype=np.int32))
    me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 4, 4, dtype=np.int32))
    x = np.arange(n) % ancho; y = np.arange(n) // ancho
    uv = np.stack([np.stack([x, y], -1), np.stack([x + 1, y], -1), np.stack([x + 1, y + 1], -1), np.stack([x, y + 1], -1)], 1).astype(np.float32)
    uv[..., 0] /= ancho; uv[..., 1] /= alto
    ul = me.uv_layers.new(name='luz'); ul.data.foreach_set('uv', uv.reshape(-1))
    me.update(); me.validate()
    o = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    d = nt.nodes.new('ShaderNodeBsdfDiffuse'); out = nt.nodes.new('ShaderNodeOutputMaterial')
    d.inputs[0].default_value = (.8, .8, .8, 1)
    nt.links.new(d.outputs[0], out.inputs[0])
    me.materials.append(m)
    # se deja sólo la visibilidad de volumen (no hay ninguno): si se apaga todo, Cycles descarta el objeto
    for k in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow'):
        setattr(o, k, False)
    return o, alto


def hornear(ob, w, h, spp, tope=8):
    import bpy
    s = bpy.context.scene
    im = bpy.data.images.new('h', w, h, alpha=False, float_buffer=True, is_data=True)
    nodos = []
    for m in ob.data.materials:
        nt = m.node_tree
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = im
        for n in nt.nodes:
            n.select = False
        t.select = True; nt.nodes.active = t
        nodos.append((nt, t))
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    s.cycles.samples = spp
    s.cycles.use_adaptive_sampling = False
    s.cycles.use_denoising = False
    s.cycles.max_bounces = 6; s.cycles.diffuse_bounces = 6; s.cycles.transmission_bounces = 4
    s.cycles.sample_clamp_indirect = tope
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.render.bake.margin = 0
    s.render.bake.use_clear = True
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=True)
    px = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(px)
    for nt, t in nodos:
        nt.nodes.remove(t)
    bpy.data.images.remove(im)
    return px.reshape(h, w, 4)[..., :3].copy()


def poner_luces(S, g, ms, capa):
    import bpy
    for o in list(bpy.data.objects):
        if o.name.startswith('foco') or o.name.startswith('sol') or o.name.startswith('lampara'):
            bpy.data.objects.remove(o)
    S.cielo((0, 0, 0), 0)
    if capa == 'S':
        S.sol(SOL['az'], SOL['elev'], math.pi, (1, 1, 1), SOL['angulo'])
    elif capa == 'A':
        # softbox cenital + un poco de relleno desde el frente derecho
        w = bpy.data.worlds.new('cieloA'); bpy.context.scene.world = w; w.use_nodes = True
        nt = w.node_tree; b = nt.nodes['Background']
        tc = nt.nodes.new('ShaderNodeTexCoord')
        dot = nt.nodes.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'; dot.inputs[1].default_value = (0, 0, 1)
        dot2 = nt.nodes.new('ShaderNodeVectorMath'); dot2.operation = 'DOT_PRODUCT'; dot2.inputs[1].default_value = (-.25, -.95, .2)
        nt.links.new(tc.outputs['Generated'], dot.inputs[0]); nt.links.new(tc.outputs['Generated'], dot2.inputs[0])
        mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -.05; mr.inputs[2].default_value = 1.0; mr.inputs[3].default_value = .45; mr.inputs[4].default_value = 1.25
        nt.links.new(dot.outputs['Value'], mr.inputs[0])
        mr2 = nt.nodes.new('ShaderNodeMapRange'); mr2.inputs[1].default_value = .2; mr2.inputs[2].default_value = 1.0; mr2.inputs[3].default_value = 0; mr2.inputs[4].default_value = .7
        nt.links.new(dot2.outputs['Value'], mr2.inputs[0])
        ad = nt.nodes.new('ShaderNodeMath'); ad.operation = 'ADD'
        nt.links.new(mr.outputs[0], ad.inputs[0]); nt.links.new(mr2.outputs[0], ad.inputs[1])
        nt.links.new(ad.outputs[0], b.inputs[1])
        b.inputs[0].default_value = (1, 1, 1, 1)
    else:
        S.focos(g, ms, color=(1, 1, 1), fuerza=30.0)
        # faroles de la calle, apliques, linterna de la cúpula
        for v in g.vanos:
            if v['tipo'] == 'farol_calle':
                punto(S, v['c'], 18, .12)
        c = E.FO
        for sg in (-1, 1):
            p = c.P(E.LO / 2 + sg * (1.01 + 1.32), 2.55, .12 + .26)
            punto(S, p + np.array([-.12, -.12, 0]), 5, .07)
        for k in range(8):
            t = math.radians(225) + 2 * math.pi * k / 8
            punto(S, (E.CT[0] + .47 * math.cos(t), E.CT[1] + .47 * math.sin(t), 26.85), 3.2, .05)


def punto(S, p, pot, r):
    import bpy
    l = bpy.data.lights.new('lampara', 'POINT'); l.energy = pot * 4; l.shadow_soft_size = r
    o = bpy.data.objects.new('lampara', l); o.location = tuple(float(x) for x in p)
    bpy.context.scene.collection.objects.link(o)


def main():
    out, N, sL, sV = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
    capas = sys.argv[5] if len(sys.argv) > 5 else 'SAW'
    que = sys.argv[6] if len(sys.argv) > 6 else 'LV'
    os.makedirs(out, exist_ok=True)
    zonas = [[float(x) for x in z.split(',')] for z in sys.argv[7].split(';')] if 'R' in que else []
    g = E.construir(gente=not os.environ.get('SIN_GENTE'))
    agregar_mesa(g)
    t = time.time()
    L = recortar(g, aplanar_L(g, N))
    print('atlas %d  densidad %.1f px/m  alto %d  cartas %d  (%.1fs)' % (N, L['D'], L['alto'], len(L['cartas']), time.time() - t), flush=True)
    V = aplanar_V(g.V)
    print('L', len(L['pos']), len(L['idx']), ' V', len(V['pos']), len(V['idx']), flush=True)
    import pickle
    pickle.dump(dict(L=L, V=V, vanos=g.vanos, puerta=g.puerta_id, farol=g.farol_id, vidrios=g.vidrios), open(out + '/geo.pkl', 'wb'))
    rehacer = tocados(g, zonas) if zonas else None
    if rehacer:
        print('paños a rehacer: %d de %d, %.1f %% del mapa' % (len(rehacer), len(g.L), 100 * sum(L['cartas'][k]['w'] * L['cartas'][k]['h'] for k in rehacer) / N / N), flush=True)
    S, ms, oL = preparar(g, L, rehacer)
    # muestras de V + reverso de cortinas + hojas y ramas de cada árbol
    P = [V['pos']]; Ce = [V['cen']]; Nn = [V['nor']]
    cort = np.where(V['mat'] == E.CORTINA)[0]
    P.append(V['pos'][cort]); Ce.append(V['cen'][cort]); Nn.append(-V['nor'][cort])
    arb = []
    for (x, y, sc, giro, m) in E.ARBOLES:
        c_, s_ = math.cos(giro), math.sin(giro)
        R = np.array([[c_, -s_, 0], [s_, c_, 0], [0, 0, 1]])
        T = np.array([x, y, 0.0])
        _, c, n = hojas_arbol(g.arboles[m])
        c = (c * sc) @ R.T + T; n = n @ R.T
        for sg in (1, -1):
            P.append(c); Ce.append(c); Nn.append(n * sg)
        tr = aplanar_V([q for q in g.arboles[m].V if q['mat'] == E.TRONCO])
        P.append((tr['pos'] * sc) @ R.T + T); Ce.append((tr['cen'] * sc) @ R.T + T); Nn.append(tr['nor'] @ R.T)
        arb.append((len(c), len(tr['pos'])))
    P, Ce, Nn = np.concatenate(P), np.concatenate(Ce), np.concatenate(Nn)
    print('muestras V', len(P), arb, flush=True)
    import bpy
    # pasada rápida: qué punto de cada vértice queda realmente al aire
    t = time.time()
    poner_luces(S, g, ms, 'A')
    cand = [P + (Ce - P) * k + Nn * .006 for k in TIRON]
    oT, alT = malla_muestras(np.concatenate(cand), np.concatenate([Nn] * len(cand)), 1024, 'prueba')
    a = hornear(oT, 1024, alT, 24).mean(-1).reshape(-1)[:len(P) * len(cand)].reshape(len(cand), -1)
    bpy.data.objects.remove(oT)
    mejor = a.max(0)
    elegido = np.full(len(P), len(cand) - 1)
    for k in range(len(cand) - 1, -1, -1):
        elegido[a[k] > .45 * mejor] = k
    P = np.stack(cand)[elegido, np.arange(len(P))]
    print('puntos corridos', np.bincount(elegido).tolist(), 'tapados del todo', int((mejor < .012).sum()), '%.0fs' % (time.time() - t), flush=True)
    oV, altoV = malla_muestras(P, Nn, 512)
    for c in capas:
        poner_luces(S, g, ms, c)
        if 'V' in que:
            t = time.time()
            a = hornear(oV, 512, altoV, sV, 2.5 if c == 'W' else 8)
            np.save('%s/V_%s.npy' % (out, c), a.mean(-1).reshape(-1)[:len(P)])
            print('capa', c, 'V %.0fs' % (time.time() - t), 'max', float(a.max()), flush=True)
        if 'L' in que or rehacer:
            t = time.time()
            a = hornear(oL, N, N, sL, 2.5 if c == 'W' else 8).mean(-1)
            if rehacer:
                todo = np.load('%s/L_%s.npy' % (out, c))
                for k in rehacer:
                    y0, y1, x0, x1 = rect(L['cartas'][k])
                    todo[y0:y1, x0:x1] = a[y0:y1, x0:x1]
                a = todo
            np.save('%s/L_%s.npy' % (out, c), a)
            print('capa', c, 'L %.0fs' % (time.time() - t), 'max', float(a.max()), flush=True)
    json.dump(dict(cort=cort.tolist(), arb=arb), open(out + '/muestras.json', 'w'))


def agregar_mesa(g):
    """La mesa del estudio: un anillo de cuatro paños alrededor de la base."""
    z = -1.55
    a0, ax, ay = E.BASE0 - .35, E.BASEX + .35, E.BASEY + .35
    R0, R1x, R1y = a0 - 34, ax + 40, ay + 40
    q = lambda x0, y0, x1, y1, d: g.cuad4(np.array([x0, y0, z]), np.array([x1, y0, z]), np.array([x1, y1, z]), np.array([x0, y1, z]), E.FONDO, 0, d)
    q(R0, R0, R1x, a0, .16)
    q(R0, a0, a0, ay, .16)
    q(ax, a0, R1x, ay, .16)
    q(R0, ay, R1x, R1y, .10)
    for p in g.L[-4:]:
        p['tono'] = 0.0                              # es una sola superficie: sin saltos de tono entre los paños


if __name__ == '__main__':
    main()
