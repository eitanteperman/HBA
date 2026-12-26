"""
Las capas que le dan vida a las fotos (assets/js/foto-viva.js): el mismo encuadre sin copas ni gente, cuánto tapa
cada hoja, y las ventanas con la luz o la persiana al revés. De acá salen assets/img/viva-<foto>.webp y .json.

    python viva.py capas dinero <billete.png> /tmp/viva     las de «Requisitos», con Blender (y otra vez con dinero-ancha, sin «gente»: CAPAS=limpia,copas,ventanas)
    node viva.js http://localhost:8000/ /tmp/viva           las de la guía, con el visor de la página
    python viva.py armar dinero /tmp/viva                   empaqueta una: dinero, dinero-ancha, guia-esquina, guia-esquina-telefono, guia-noche
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import edificio as E
from geo import orejas

IMG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'img')
BLENDER = {'dinero': dict(forma='alta', ancho=1600, alto=2000, z=8.3, cuanto=49.5), 'dinero-ancha': dict(forma='ancha', ancho=1500, alto=1125, z=9.4, cuanto=45.5)}
AZ, ELEV, DIST = 226, 24, 118                            # la cámara de dinero.py
SOL = (168, 24)                                          # y su sol
PASO = 5                                                 # máscaras suaves: un punto cada 5 píxeles de la foto
TABLA = 9                                                # luz de los que caminan: a lo largo de su recorrido, cada dos metros para que no se hagan sombra


# ------------------------------------------------ cámara: la misma cuenta en Blender y en el visor
def lente(az, el, d, blanco, px, cx, cy):
    a, e = math.radians(az), math.radians(el); dh = d * math.cos(e)
    ojo = [blanco[0] + math.cos(a) * dh, blanco[1] + math.sin(a) * dh, blanco[2] + d * math.sin(e)]
    return dict(ojo=ojo, eje=[-math.cos(a), -math.sin(a)], f=px * dh, cx=cx, cy=cy + px * (blanco[2] - ojo[2]))


def ver(c, P):
    d = np.asarray(P, float) - c['ojo']; ex, ey = c['eje']
    h = d[..., 0] * ex + d[..., 1] * ey
    return np.stack([c['cx'] + c['f'] * (d[..., 0] * ey - d[..., 1] * ex) / h, c['cy'] - c['f'] * d[..., 2] / h], -1)


def lente_blender(foto):
    b = BLENDER[foto]
    return lente(AZ, ELEV, DIST, (1.2, 1.2, b['z']), b['alto'] / b['cuanto'], b['ancho'] / 2, b['alto'] / 2)


def gente(g):
    """Los que caminan, con el grupo de cada uno; el que espera para cruzar queda en la foto."""
    r = []
    for i, q in enumerate(g.grupos):
        if q and q['t'] == 'gente' and sum(q['ruta']):
            r.append((i, {**q, 'ruta': [q['ruta'][0] - (.8 if q['x'] < 0 else 0), q['ruta'][1]]}))       # sin llegar a pasar por detrás del farol
    return r


NOMBRES = ['caminando', 'vestido', 'caminando', 'perro', 'vestido']
ESCALA = [1, .97, 1, 1, 1]


# ------------------------------------------------ Blender
def capas(foto, billete, carpeta):
    import bpy
    import dinero as D
    import escena as S
    b, c = BLENDER[foto], lente_blender(foto)
    muestras = int(os.environ.get('MUESTRAS', 96))
    ruta = lambda n: os.path.join(carpeta, '%s-%s.png' % (foto, n))

    construir, al_reves = E.construir, []

    def sin_gente(**k):
        g = construir(gente=False, **k)
        E.persona(g, 'parado', 2.2, -4.9, math.radians(80), 1.0)
        return g

    def elegidas(g):
        """Vanos que cambian de luz: altos, de frente a la cámara, sin copas adelante."""
        ids = sorted({q['bay'] for q in g.focos})
        quienes = [v['id'] for i, v in enumerate(g.vanos) if v['id'] in ids and v['tipo'] not in ('farol_calle',) and v['c'][2] > 7.2]
        return quienes[2::5]

    def armar(modo):
        E.construir = sin_gente
        focos = S.focos

        def con_otras(g, ms, encendidos=None, **k):
            if modo == 'ventanas':
                otras = set(elegidas(g)); al_reves.extend(sorted(otras)); encendidos = set(encendidos) ^ otras
            return focos(g, ms, encendidos=encendidos, **k)
        S.focos = con_otras
        juntar_L, juntar_V = S.juntar_L, S.juntar_V

        def alzar(q, campo):
            d = G[0].grupos[q['grupo']] if q.get('grupo') else None
            return {**q, campo: q[campo] + [0, 0, .8 * d['alto']]} if d and d['t'] == 'persiana' and modo == 'ventanas' else q
        G = []
        def con_persianas(**k):
            g = sin_gente(**k); G.append(g); return g
        E.construir = con_persianas
        S.juntar_L = lambda ps: juntar_L([alzar(q, 'P') for q in ps]); S.juntar_V = lambda ps: juntar_V([alzar(q, 'v') for q in ps])
        D.armar(billete)
        S.focos, S.juntar_L, S.juntar_V, E.construir = focos, juntar_L, juntar_V, construir
        S.sol(*SOL, 3.4, (1., .62, .34), 3.); S.cielo((.50, .68, .86), .42)
        S.camara(az=AZ, elev=ELEV, dist=DIST, blanco=(1.2, 1.2, b['z']), alto=b['cuanto'], ancho_px=b['ancho'], alto_px=b['alto'], fstop=.06, foco=112)
        S.calidad(muestras, rebotes=4); S.vista(exp=.35)
        for o in bpy.data.objects:
            if o.name.startswith('arb'):
                o.visible_camera = False
        return G[0]

    def franja(u0, v0, u1, v1):
        r = bpy.context.scene.render; r.use_border = True; r.use_crop_to_border = False
        r.border_min_x, r.border_max_x = max(0, u0 / b['ancho']), min(1, u1 / b['ancho'])
        r.border_min_y, r.border_max_y = max(0, 1 - v1 / b['alto']), min(1, 1 - v0 / b['alto'])

    def negro(blanco):
        """Todo negro salvo lo que se quiere medir."""
        m = {}
        for k, v in (('n', 0), ('b', 1)):
            x = m[k] = bpy.data.materials.new('mascara' + k); x.use_nodes = True; nt = x.node_tree; nt.nodes.clear()
            e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (v, v, v, 1); nt.links.new(e.outputs[0], nt.nodes.new('ShaderNodeOutputMaterial').inputs[0])
        for o in bpy.data.objects:
            if o.type == 'MESH':
                for i in range(len(o.data.materials)):
                    o.data.materials[i] = m['b' if blanco(o) else 'n']
        S.cielo((0, 0, 0), 0, telon=(0, 0, 0)); S.calidad(160, denoise=False, rebotes=0); S.vista('Raw', 'None')

    suelo = [(x, y, z) for x, y, s, *_ in E.ARBOLES for z in (0, 7.9 * s) for x, y in ((x - 2.9, y - 2.9), (x + 2.9, y + 2.9), (x - 2.9, y + 2.9), (x + 2.9, y - 2.9))]
    q = ver(c, suelo); u0, v0 = q.min(0) - 14; u1, v1 = q.max(0) + 14
    v1 = max(v1, ver(c, (3.6, -1.6, 0))[1] + 20)
    g = armar('limpia'); franja(u0, v0, u1, v1)
    if 'limpia' in CUALES: S.render(ruta('limpia'))
    # la luz de los que caminan: una fila de figuras a lo largo de cada recorrido, y después su silueta
    if 'gente' in CUALES:
        for r_, (i, p) in enumerate(gente(construir())):
            otros = [o for o in bpy.data.objects if o.name.startswith('fila')]
            for o in otros:
                bpy.data.objects.remove(o)
            gg = E.Geo(7); ad, at = p['ruta']; ms = {E.GENTE: bpy.data.materials['m%02d' % E.GENTE]}
            for k in range(TABLA):
                s = (-at + (ad + at) * k / (TABLA - 1)) * p['mira']
                E.persona(gg, NOMBRES[r_], p['x'] + s * math.cos(p['a']), p['y'] + s * math.sin(p['a']), p['a'], ESCALA[r_], p['mira'] < 0)
            S.malla('fila', *S.juntar_V(gg.V), ms); S.calidad(10, rebotes=4); S.render(ruta('fila%d' % r_))
        for o in [o for o in bpy.data.objects if o.name.startswith('fila')]:
            bpy.data.objects.remove(o)
    if 'copas' in CUALES:
        for o in bpy.data.objects:
            if o.name.startswith('arb'):
                o.visible_camera = True
        negro(lambda o: o.name.startswith('arb')); S.render(ruta('copas'))
    if 'ventanas' in CUALES:
        g = armar('ventanas')
        q = np.concatenate([ver(c, np.array(v['pts'])) for v in g.vidrios if v['pts'][0][2] > 5]); (u0, v0), (u1, v1) = q.min(0) - 20, q.max(0) + 20
        franja(u0, v0, u1, v1); S.render(ruta('ventanas'))
        json.dump(al_reves, open(os.path.join(carpeta, foto + '-luces.json'), 'w'))


CUALES = os.environ.get('CAPAS', 'limpia,gente,copas,ventanas').split(',')


# ------------------------------------------------ empaquetar
def abrir(ruta, gris=False):
    return np.asarray(Image.open(ruta).convert('L' if gris else 'RGB'), float) / 255


def armar(foto, carpeta):
    g = E.construir(); esc = BLENDER.get(foto)
    if esc:
        c = lente_blender(foto); W, H = esc['ancho'], esc['alto']
        original = abrir(os.path.join(IMG, foto + '.webp')); a, e = map(math.radians, SOL)
        luces = json.load(open(os.path.join(carpeta, foto + '-luces.json'))); alt_luz = alt_per = abrir(os.path.join(carpeta, foto + '-ventanas.png'))
        noche = 0
    else:
        d = json.load(open(os.path.join(carpeta, foto + '.json'))); k = d['cam']; W, H = d['w'], d['h']
        c = lente(k['az'], k['el'], k['d'], (k['x'], k['y'], k['z']), k['px'], k['cx'], k['cy'])
        original = abrir(os.path.join(carpeta, foto + '-foto.png')); a, e = math.atan2(d['sol'][1], d['sol'][0]), math.asin(d['sol'][2])
        luces = None; alt_luz, alt_per = (abrir(os.path.join(carpeta, foto + '-%s.png' % n)) for n in ('luces', 'persianas'))
        noche = 1
    sol = [math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)]
    limpia, copas = abrir(os.path.join(carpeta, foto + '-limpia.png')), abrir(os.path.join(carpeta, foto + '-copas.png'), True)
    m = c['f'] / (ver_prof(c, (0, 0)))                    # píxeles por metro en la esquina

    # peso y fase del viento: se siembran las hojas de cada árbol en la foto y se esfuman para afuera
    w, h = W // PASO, H // PASO; suma = np.zeros((h, w)); peso = suma.copy(); fase = suma.copy(); tronco = suma.copy()
    for i, (x, y, s, giro, mod) in enumerate(E.ARBOLES):
        P = g.arboles[mod].centros * s; ca, sa = math.cos(giro), math.sin(giro)
        P = np.stack([P[:, 0] * ca - P[:, 1] * sa + x, P[:, 0] * sa + P[:, 1] * ca + y, P[:, 2]], -1)
        T = np.concatenate([np.asarray(q['v']) for q in g.arboles[mod].V if q['mat'] == E.TRONCO]) * s
        T = np.stack([T[:, 0] * ca - T[:, 1] * sa + x, T[:, 0] * sa + T[:, 1] * ca + y, T[:, 2]], -1)
        n = np.zeros((h, w))
        for Q in (P, T):
            u = (ver(c, Q) / PASO).astype(int); ok = (u[:, 0] >= 0) & (u[:, 0] < w) & (u[:, 1] >= 0) & (u[:, 1] < h); np.add.at(n, (u[ok, 1], u[ok, 0]), 1)
        n = sum(nd.gaussian_filter(np.minimum(n, 3), .35 * m / PASO * k) * k ** -4 for k in (1, 2, 4))
        # altura de cada renglón sobre la vereda de ese árbol
        prof = ver_prof(c, (x, y)); filas = (c['cy'] - (np.arange(h) + .5) * PASO) * prof / c['f'] + c['ojo'][2]
        t = np.clip((filas / s - 1.9) / 5.2, 0, 1)[:, None]
        suma += n; peso += n * t * (1.4 - .4 * t); fase += n * ((x * .31 + y * .23 + i * 1.3) % 8)
    peso /= suma + 1e-9; fase /= suma + 1e-9
    zona = nd.grey_dilation(reducir(copas, w, h) > .012, size=(3, 3)).astype(float)
    zona = np.clip(nd.gaussian_filter(nd.binary_dilation(zona > 0, iterations=max(2, round(.42 * m / PASO))).astype(float), 1.6) * 1.5 - .25, 0, 1)

    # dónde estaban parados en la foto: ahí manda el fondo limpio
    parados = np.zeros((h, w)); gx, gy = np.meshgrid((np.arange(w) + .5) * PASO, (np.arange(h) + .5) * PASO); quienes = []
    dif = reducir(np.abs(original - limpia).max(-1) * (limpia.sum(-1) > 0) * (copas < .02), w, h)
    for r_, (i, p) in enumerate(gente(g)):
        cuerpo = ver(c, [(p['x'] + u * math.cos(p['a']), p['y'] + u * math.sin(p['a']), z) for u in (-.4, .4) for z in (-.06, p['alto'] + .05)])
        largo = 1.2 if noche else 4.4
        sombra = ver(c, [(p['x'] - sol[0] / math.hypot(*sol[:2]) * t, p['y'] - sol[1] / math.hypot(*sol[:2]) * t, 0) for t in (0, largo)] + [(0 if p['x'] < 0 else p['x'], p['y'] - .3, p['alto'])])
        q = np.concatenate([cuerpo, sombra]); (x0, y0), (x1, y1) = q.min(0) - 8, q.max(0) + 8
        caja = (gx > x0) & (gx < x1) & (gy > y0) & (gy < y1)
        cerca = caja & (nd.gaussian_filter(dif, .6) > (.030 if noche else .035))
        n_, k_ = nd.label(cerca); cerca = np.isin(n_, [j for j in range(1, k_ + 1) if (n_ == j).sum() > 14])       # las motas son ruido, no sombra
        (x0, y0), (x1, y1) = cuerpo.min(0) - 3, cuerpo.max(0) + 3
        parados = np.maximum(parados, cerca | ((gx > x0) & (gx < x1) & (gy > y0) & (gy < y1)))
        if x1 > 0 and x0 < W or not noche:
            quienes.append((r_, i, p))
    parados = np.clip(nd.gaussian_filter(nd.binary_dilation(parados > 0, iterations=1).astype(float), .9) * 1.6 - .1, 0, 1)
    zona = np.maximum(zona, parados)
    hay = limpia.sum(-1) > 0; ys, xs = np.nonzero(hay.any(1))[0], np.nonzero(hay.any(0))[0]                              # nada donde no hay fondo limpio
    zona *= ((gx > xs[0] + 12) | (xs[0] == 0)) & ((gx < xs[-1] - 12) | (xs[-1] == W - 1)) & ((gy > ys[0] + 12) | (ys[0] == 0)) & ((gy < ys[-1] - 6) | (ys[-1] == H - 1))

    # la franja que hace falta, en píxeles de la foto
    ys, xs = np.nonzero(zona > .004); x0, x1, y0, y1 = xs.min() * PASO, min(W, (xs.max() + 1) * PASO), ys.min() * PASO, min(H, (ys.max() + 1) * PASO)
    corte = [int(v) for v in (x0, y0, x1, y1)]; zg = nd.zoom(zona, PASO, order=1)[:H, :W]; zg = np.pad(zg, ((0, H - zg.shape[0]), (0, W - zg.shape[1])), 'edge')
    fondo = limpia.copy(); fuera = nd.binary_dilation(zg > .004, iterations=9) == 0
    liso = nd.gaussian_filter(np.where(fuera[..., None], 0, limpia), (40, 40, 0)) / (nd.gaussian_filter((~fuera).astype(float), 40)[..., None] + 1e-3)
    fondo[fuera] = liso[fuera]                            # lo que no se usa, liso: no pesa

    # ventanas
    de = {}
    for q in g.vidrios:
        de.setdefault(q['bay'], []).append(ver(c, np.array(q['pts'])))
    pers = {}
    for q in [*g.L, *g.V]:
        d_ = g.grupos[q['grupo']] if q.get('grupo') else None
        if d_ and d_['t'] == 'persiana':
            pers.setdefault(q['bay'], [d_, []])[1].append(np.asarray(q['P'] if 'P' in q else q['v']).reshape(-1, 3))
    tapa = copas > .05
    vent = []; usadas = []

    def libre(q, borde):
        (a0, b0), (a1, b1) = q.min(0) - borde, q.max(0) + borde; r = [int(math.floor(a0)), int(math.floor(b0)), int(math.ceil(a1)), int(math.ceil(b1))]
        if r[0] < 0 or r[1] < 0 or r[2] > W or r[3] > H or (r[2] - r[0]) < .5 * m or tapa[r[1]:r[3], r[0]:r[2]].mean() > .004:
            return None
        return None if zg[r[1]:r[3], r[0]:r[2]].max() > .5 else r
    vanos = {v['id']: v for v in g.vanos}; azar = np.random.default_rng(5)
    bays = [b for b in de if b in vanos]
    esquina = lambda b: max(vanos[b]['c'][0], vanos[b]['c'][1]) < 4.6                       # la ochava no se apaga: es el centro de la foto
    if luces is None:                                     # de noche todas están prendidas: algunas, no todas, se van a dormir
        posibles = [b for b in bays if b not in pers and not esquina(b) and libre(np.concatenate(de[b]), .25 * m)]
        luces = [b for b in azar.permutation(posibles)[:7]]
    for b in [*luces, *azar.permutation([b for b in pers if b not in luces and b in de])]:
        es_luz = b in luces
        if es_luz and esquina(b):
            continue
        if not es_luz and sum(v[0] == 1 for v in vent) >= 6:
            break
        if es_luz:
            q = np.concatenate(de[b]); r = libre(q, .30 * m); fila = [0]
        else:
            d_, ps = pers[b]; ps = np.concatenate(ps); abajo = ps[ps[:, 2] < ps[:, 2].min() + .02]; pq = ver(c, abajo); i0, i1 = pq[:, 0].argmin(), pq[:, 0].argmax()
            if d_['alto'] < .5 or b not in bays:
                continue
            q = ver(c, ps); r = libre(q, .03 * m)
            suba = ver(c, abajo[i0] + [0, 0, .8 * d_['alto']])[1] - pq[i0][1]
            # el borde de abajo, y cuánto sube
            fila = [1, *[round(float(v), 1) for v in (pq[i0][0], pq[i0][1] + 1.5, pq[i1][0], pq[i1][1] + 1.5, suba)]]
        if r is None:
            continue
        cambio = np.abs((alt_luz if es_luz else alt_per)[r[1]:r[3], r[0]:r[2]] - original[r[1]:r[3], r[0]:r[2]]).max(-1)
        if cambio.mean() < .012:
            continue
        vent.append(fila); usadas.append((r, alt_luz if es_luz else alt_per))
    # se acomodan en tiras, debajo del fondo
    ancho = corte[2] - corte[0]; X = Y = alto = 0; lugar = []
    for r, _ in usadas:
        aw, ah = r[2] - r[0], r[3] - r[1]
        if X + aw + 4 > ancho:
            X, Y, alto = 0, Y + alto + 4, 0
        lugar.append((X, Y)); X += aw + 4; alto = max(alto, ah)
    tira = Y + alto
    bw, bh = corte[2] - corte[0], corte[3] - corte[1]
    ma = MASCARA; mw, mh = bw // ma, bh // ma; pw, ph = bw // PASO, bh // PASO
    lamina = np.zeros((bh + tira + 4 + mh + 4 + ph, max(bw, 4 * pw + 12), 3)); lamina[:, :bw] = np.median(fondo[corte[1]:corte[3], corte[0]:corte[2]], (0, 1))
    lamina[:bh, :bw] = fondo[corte[1]:corte[3], corte[0]:corte[2]]
    for v, (r, de_), (X, Y) in zip(vent, usadas, lugar):
        lamina[bh + Y + 2:bh + Y + 2 + r[3] - r[1], X:X + r[2] - r[0]] = de_[r[1]:r[3], r[0]:r[2]]
        v[1:1] = [r, [X, bh + Y + 2]]
    ym = bh + tira + 4; lamina[ym:] = 0
    lamina[ym:ym + mh, :mw] = reducir(copas[corte[1]:corte[3], corte[0]:corte[2]], mw, mh)[..., None]
    yp = ym + mh + 4 if mw + 4 * (pw + 4) > lamina.shape[1] else ym; xp = 0 if yp > ym else mw + 4
    if yp == ym:
        lamina = lamina[:ym + max(mh, ph)]
    suaves = []
    for k, cap in enumerate((zona, peso, fase / 8, parados)):
        x = xp + k * (pw + 4); lamina[yp:yp + ph, x:x + pw] = cap[corte[1] // PASO:corte[1] // PASO + ph, corte[0] // PASO:corte[0] // PASO + pw][..., None]; suaves.append([x, yp])

    # los que caminan: color de la cartulina a lo largo del recorrido, abajo y arriba
    figuras, sil, bases = [], {}, {}
    otra = os.path.join(IMG, 'viva-dinero.json')
    if foto == 'dinero-ancha':                            # misma escena, misma luz: las figuras ya están medidas
        k = json.load(open(otra)); figuras, sil, quienes = k['gente'], k['siluetas'], []
    for r_, i, p in quienes:
        n = NOMBRES[r_]; pts = [[round(a_ * ESCALA[r_], 4), round(z_ * ESCALA[r_] + .012, 4)] for a_, z_ in E.SIL[n]]
        sil.setdefault(n, dict(v=pts, t=[int(v) for t in orejas([np.array([a_, z_, 0.]) for a_, z_ in pts]) for v in t]))
        ad, at = p['ruta']; tabla = []
        def tono(fuente, x, y, z0, z1):
            q = ver(c, [(x, y, z0), (x, y, z1)]); u = int(q[0, 0]); v1, v0 = int(q[0, 1]), int(q[1, 1])
            if not (0 <= u < W and 0 <= v0 and v1 < H and v1 > v0):
                return None
            z = fuente[v0:v1 + 1, max(0, u - 1):u + 2].reshape(-1, 3)
            return np.median(z, 0) if z.max() > .02 else None
        if noche:                                         # el visor no cambia la luz de la figura: la aclara o la oscurece la vereda que pisa
            al = p['alto']; base = [tono(original, p['x'], p['y'], al * .55, al * .62), tono(original, p['x'], p['y'], al * .66, al * .8)]
            base = bases.setdefault(p['a'], [b_ if b_ is not None else np.array([.62, .55, .49]) for b_ in base])   # la cartulina que mira para el mismo lado recibe la misma luz
            piso0 = tono(nd.gaussian_filter(limpia, (3, 3, 0)), p['x'], p['y'], -.1, .1)
        else:
            fila_ = abrir(os.path.join(carpeta, '%s-fila%d.png' % (foto, r_)))
        for k in range(TABLA):
            s = (-at + (ad + at) * k / (TABLA - 1)) * p['mira']; x, y = p['x'] + s * math.cos(p['a']), p['y'] + s * math.sin(p['a'])
            if noche:
                piso = tono(limpia, x, y, -.1, .1); f = 1 if piso is None or piso0 is None else float(np.clip((piso.mean() / piso0.mean()) ** .5, .72, 1.2)); tabla.append([b_ * f for b_ in base])
            else:
                al = p['alto']; tabla.append([tono(fila_, x, y, al * .5, al * .62), tono(fila_, x, y, al * .66, al * .82)])
        llena = [t for t in tabla if t[0] is not None and t[1] is not None]
        tabla = [t if t[0] is not None and t[1] is not None else llena[min(range(len(llena)), key=lambda j: abs(j - k * len(llena) / TABLA))] for k, t in enumerate(tabla)]
        T = nd.gaussian_filter1d(np.array(tabla), .5, axis=0, mode='nearest')
        figuras.append(dict(s=n, x=p['x'], y=p['y'], a=p['a'], mira=p['mira'], paso=p['paso'], alto=p['alto'], ruta=p['ruta'], luz=[[int(round(v * 255)) for v in t.reshape(-1)] for t in T]))

    dato = dict(w=W, h=H, corte=corte, lamina=[lamina.shape[1], lamina.shape[0]], copas=[0, ym, mw, mh], suaves=suaves, suave=[pw, ph], metro=round(m, 3), noche=noche,
                cam=[round(v, 4) for v in (*c['ojo'], *c['eje'], c['f'], c['cx'], c['cy'])], sol=[round(v, 4) for v in sol], ventanas=vent, siluetas=sil, gente=figuras)
    json.dump(dato, open(os.path.join(IMG, 'viva-%s.json' % foto), 'w'), separators=(',', ':'))
    im = Image.fromarray((np.clip(lamina, 0, 1) * 255 + .5).astype(np.uint8)); ruta = os.path.join(IMG, 'viva-%s.webp' % foto)
    im.save(ruta, quality=CALIDAD, method=6); im.save(os.path.join(carpeta, foto + '-lamina.png'))
    print(foto, im.size, 'corte', corte, 'ventanas', len(vent), 'gente', len(figuras), '%d KB' % (os.path.getsize(ruta) / 1024))


MASCARA, CALIDAD = 1, 82


def ver_prof(c, p):
    return (p[0] - c['ojo'][0]) * c['eje'][0] + (p[1] - c['ojo'][1]) * c['eje'][1]


def reducir(a, w, h):
    return np.asarray(Image.fromarray(a.astype(np.float32)).resize((w, h), Image.BOX))


if __name__ == '__main__':
    if sys.argv[1] == 'capas':
        capas(sys.argv[2], sys.argv[3], os.path.abspath(sys.argv[4]))
    else:
        armar(sys.argv[2], os.path.abspath(sys.argv[3]))
