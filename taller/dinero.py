"""
La foto de «Requisitos simples y transparentes»: la maqueta al atardecer y, a sus pies, unos fajos de billetes.
Los billetes son los de billete.py, a la misma escala de la maqueta (1:100), con la faja mostaza de los fajos de cien.

    python dinero.py <billete.png>                          la foto final: dinero* en assets/img, unos 10 minutos
    python dinero.py <billete.png> /tmp/prueba.png 400 40   una prueba: archivo, ancho en píxeles y muestras (y «ancha» para la del teléfono)
"""
import math
import os
import sys

import bpy
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import edificio as E
import escena as S

IMG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'img')
MESA = -1.55
LARGO, ANCHO, ALTO = 15.6, 6.6, 1.25
# x, y del centro sobre la mesa, piso y giro: a los dos lados de la esquina, paralelos a las veredas
FAJA = -.198                                             # entre la cifra y el retrato: no tapa el edificio
FAJOS = [(-13.6, 2.6, 0, -90), (-13.7, 2.75, 1, -88), (-13.5, 2.5, 2, -91.5), (4.4, -13.4, 0, 2), (4.2, -13.5, 1, -1.5)]


def nodo(m, tipo, **ent):
    n = m.node_tree.nodes.new('ShaderNode' + tipo)
    for k, v in ent.items():
        n.inputs[k].default_value = v
    return n


def papel(nombre, imagen=None, color=(.72, .70, .60), rayas=0, carga=1.35):
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = .82; b.inputs['Base Color'].default_value = (*color, 1)
    if imagen:
        t = nodo(m, 'TexImage'); t.image = imagen; t.interpolation = 'Cubic'
        a = nodo(m, 'Gamma'); a.inputs[1].default_value = carga                # el sol lo lava: la tinta va un poco más cargada
        nt.links.new(t.outputs[0], a.inputs[0]); nt.links.new(a.outputs[0], b.inputs['Base Color'])
    if rayas:                                              # el canto: cien hojas apretadas, ninguna igual a la otra, con algo de tinta en los bordes
        def ruido(escala, fino, detalle=2.):
            mp = nodo(m, 'Mapping'); mp.inputs['Scale'].default_value = escala; r = nodo(m, 'TexNoise', Scale=fino, Detail=detalle)
            nt.links.new(co.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], r.inputs['Vector']); return r.outputs[0]

        def rampa(entra, *paradas):
            c = nodo(m, 'ValToRGB'); e = c.color_ramp.elements
            for i, (p, q) in enumerate(paradas):
                e[i].position, e[i].color = p, (*q, 1)
            nt.links.new(entra, c.inputs[0]); return c.outputs[0]

        co = nodo(m, 'TexCoord'); hojas, grupos = ruido((.07, .07, 58.), 2., 4.), ruido((.05, .05, 8.), 1.6, 3.)
        x = nodo(m, 'MixRGB', Fac=1.); x.blend_type = 'MULTIPLY'
        nt.links.new(rampa(hojas, (.38, (.15, .19, .14)), (.60, color)), x.inputs[1]); nt.links.new(rampa(grupos, (.36, (.66, .80, .66)), (.58, (1, 1, 1))), x.inputs[2])
        h = nodo(m, 'Bump', Strength=.5, Distance=.04)
        nt.links.new(x.outputs[0], b.inputs['Base Color']); nt.links.new(hojas, h.inputs['Height']); nt.links.new(h.outputs[0], b.inputs['Normal'])
    return m


def faja():
    """El papel de la faja: mostaza, con sus dos rayas y lo que suma el fajo. Sin nombre de ningún banco."""
    from billete import letra
    im = Image.new('RGB', (200, 1840), (196, 156, 74)); d = ImageDraw.Draw(im); tinta = (52, 36, 16)
    for x in (22, 178):
        d.line([(x, 0), (x, 1840)], fill=tinta, width=7)
    t = Image.new('L', (900, 200), 0); ImageDraw.Draw(t).text((450, 100), 'USD 10.000', font=letra(66), fill=255, anchor='mm', stroke_width=2)
    im.paste(Image.new('RGB', (200, 900), tinta), (0, 470), t.rotate(90, expand=True))
    b = bpy.data.images.new('faja', 200, 1840); b.pixels.foreach_set(np.concatenate([np.asarray(im, np.float32)[::-1] / 255, np.ones((1840, 200, 1), np.float32)], -1).ravel()); b.pack()
    return b


def fajo(nombre, x, y, z, giro, mats, semilla):
    """Cien billetes con su faja: la cara apenas combada y los cantos vivos."""
    r = np.random.default_rng(semilla); n, k = 48, 20
    u, v = np.meshgrid(np.linspace(-.5, .5, n + 1), np.linspace(-.5, .5, k + 1), indexing='ij')
    aprieta = 1 - .10 * np.exp(-((u - FAJA) / .11) ** 2)      # la faja lo ciñe
    alto = ALTO * aprieta * (1 + .012 * np.sin(u * 9 + r.uniform(0, 6)) + .01 * np.sin(v * 7 + r.uniform(0, 6)))
    P = np.stack([u * LARGO, v * ANCHO, alto], -1).reshape(-1, 3); B = P * [1, 1, 0]
    V = np.r_[P, B]; I = np.arange((n + 1) * (k + 1)).reshape(n + 1, k + 1); D = len(P)
    cara = [(I[i, j], I[i + 1, j], I[i + 1, j + 1], I[i, j + 1]) for i in range(n) for j in range(k)]
    borde = list(I[:-1, 0]) + list(I[-1, :-1]) + list(I[:0:-1, -1]) + list(I[0, :0:-1])
    canto = [(a + D, b + D, b, a) for a, b in zip(borde, borde[1:] + borde[:1])]
    me = bpy.data.meshes.new(nombre); me.from_pydata([tuple(p) for p in V], [], [tuple(int(q) for q in f) for f in cara + canto])
    for m in mats[:2]:
        me.materials.append(m)
    me.polygons.foreach_set('material_index', [0] * len(cara) + [1] * len(canto))
    uv = me.uv_layers.new(name='uv'); Q = np.stack([u + .5, v + .5], -1).reshape(-1, 2); Q = np.r_[Q, Q]
    for l in me.loops:
        uv.data[l.index].uv = Q[l.vertex_index]
    o = bpy.data.objects.new(nombre, me)
    # la faja de papel; el dibujo la recorre entera, de un costado al otro
    h, a, e = ALTO * .90 + .035, 1.0, .04
    s = np.linspace(-.5, .5, k + 1)
    perfil = [(-ANCHO / 2 - e, 0)] + [(q * (ANCHO + 2 * e), h * (1 + .01 * math.sin(q * 7))) for q in s] + [(ANCHO / 2 + e, 0)]
    fv = [(X, yy, zz) for yy, zz in perfil for X in (FAJA * LARGO + q for q in (-a / 2, -a / 2 + .16, a / 2 - .16, a / 2))]
    ff = [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(len(perfil) - 1) for j in range(3)]
    fm = bpy.data.meshes.new(nombre + '-faja'); fm.from_pydata(fv, [], ff)
    fm.materials.append(mats[2]); fu = fm.uv_layers.new(name='uv')
    largo = np.r_[0, np.cumsum([math.dist(p, q) for p, q in zip(perfil, perfil[1:])])]; largo /= largo[-1]
    for l in fm.loops:
        fu.data[l.index].uv = ((0, .16, .84, 1)[l.vertex_index % 4], largo[l.vertex_index // 4])
    f = bpy.data.objects.new(nombre + '-faja', fm)
    for ob in (o, f):
        ob.location = (x, y, z); ob.rotation_euler = (0, 0, math.radians(giro))
        bpy.context.scene.collection.objects.link(ob)


def armar(billete):
    S.limpiar(); ms = S.materiales(); g = E.construir(linderos=False)
    S.armar(g, ms)
    prendidas = [v['id'] for i, v in enumerate(g.vanos) if v['tipo'] not in ('farol_calle',) and i % 3 != 1]
    S.focos(g, ms, fuerza=30, encendidos=set(prendidas))
    im = bpy.data.images.load(os.path.abspath(billete))
    mats = [papel('billete', im, carga=1.5), papel('canto', rayas=1), papel('faja', faja(), carga=1.25)]
    for i, (x, y, piso, giro) in enumerate(FAJOS):
        fajo('fajo%d' % i, x, y, MESA + piso * (ALTO + .02), giro, mats, i)


def tomar(salida, ancho, muestras, forma='alta'):
    """alta: 4:5, para la columna de la computadora · ancha: 4:3, para el teléfono."""
    alto, z, cuanto = (round(ancho * 1.25), 8.3, 49.5) if forma == 'alta' else (round(ancho * .75), 9.4, 45.5)
    S.camara(az=226, elev=24, dist=118, blanco=(1.2, 1.2, z), alto=cuanto, ancho_px=ancho, alto_px=alto, fstop=.06, foco=112)
    S.calidad(muestras, rebotes=4); S.vista(exp=.35)
    S.render(salida)


def guardar(png, nombre, chica):
    f = Image.open(png).convert('RGB')
    f.save(os.path.join(IMG, nombre + '.webp'), quality=80, method=6)
    f.save(os.path.join(IMG, nombre + '.avif'), quality=60, speed=3)
    f.resize((chica, round(chica * f.height / f.width)), Image.LANCZOS).save(os.path.join(IMG, '%s-%d.avif' % (nombre, chica)), quality=60, speed=3)


if __name__ == '__main__':
    a = sys.argv[1:]
    armar(a[0])
    S.sol(168, 24, 3.4, (1., .62, .34), 3.); S.cielo((.50, .68, .86), .42)
    if len(a) > 1:
        tomar(os.path.abspath(a[1]), int(a[2]), int(a[3]), *a[4:])
    else:
        tomar('/tmp/dinero.png', 1600, 112); guardar('/tmp/dinero.png', 'dinero', 900)
        tomar('/tmp/dinero-ancha.png', 1500, 112, 'ancha'); guardar('/tmp/dinero-ancha.png', 'dinero-ancha', 860)
