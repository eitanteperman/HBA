"""
La foto de «Requisitos simples y transparentes»: la maqueta al atardecer y, a sus pies, unos fajos de billetes.
Los billetes son los de billete.py, a la misma escala de la maqueta (1:100).

    python dinero.py <billete.png>                          la foto final: dinero* en assets/img, unos 10 minutos
    python dinero.py <billete.png> /tmp/prueba.png 400 40   una prueba: archivo, ancho en píxeles y muestras (y «ancha» para la del teléfono)
"""
import math
import os
import sys

import bpy
import numpy as np
from PIL import Image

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


def papel(nombre, imagen=None, color=(.72, .70, .56), rayas=0):
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = .82; b.inputs['Base Color'].default_value = (*color, 1)
    if imagen:
        t = nodo(m, 'TexImage'); t.image = imagen; t.interpolation = 'Cubic'
        a = nodo(m, 'Gamma'); a.inputs[1].default_value = 1.35                 # el sol lo lava: la tinta va un poco más cargada
        nt.links.new(t.outputs[0], a.inputs[0]); nt.links.new(a.outputs[0], b.inputs['Base Color'])
    if rayas:                                              # el canto: cien hojas, ninguna igual a la otra
        co = nodo(m, 'TexCoord'); mp = nodo(m, 'Mapping'); mp.inputs['Scale'].default_value = (.35, .35, 26.)
        r = nodo(m, 'TexNoise', Scale=3., Detail=3.); c = nodo(m, 'ValToRGB')
        c.color_ramp.elements[0].position, c.color_ramp.elements[1].position = .36, .62
        c.color_ramp.elements[0].color = (.20, .23, .15, 1); c.color_ramp.elements[1].color = (*color, 1)
        h = nodo(m, 'Bump', Strength=.6, Distance=.05)
        nt.links.new(co.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], r.inputs['Vector']); nt.links.new(r.outputs[0], c.inputs[0])
        nt.links.new(c.outputs[0], b.inputs['Base Color']); nt.links.new(r.outputs[0], h.inputs['Height']); nt.links.new(h.outputs[0], b.inputs['Normal'])
    return m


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
    # la faja de papel, con su filete
    h, a, e = ALTO * .90 + .035, 1.0, .04
    s = np.linspace(-.5, .5, k + 1)
    perfil = [(-ANCHO / 2 - e, 0)] + [(q * (ANCHO + 2 * e), h * (1 + .01 * math.sin(q * 7))) for q in s] + [(ANCHO / 2 + e, 0)]
    fv = [(X, yy, zz) for yy, zz in perfil for X in (FAJA * LARGO + q for q in (-a / 2, -a / 2 + .16, a / 2 - .16, a / 2))]
    ff = [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(len(perfil) - 1) for j in range(3)]
    fm = bpy.data.meshes.new(nombre + '-faja'); fm.from_pydata(fv, [], ff)
    fm.materials.append(mats[2]); fm.materials.append(mats[3])
    fm.polygons.foreach_set('material_index', [1 if i % 3 != 1 else 0 for i in range(len(ff))])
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
    mats = [papel('billete', im), papel('canto', rayas=1), papel('faja', color=(.78, .74, .62)), papel('filete', color=(.10, .17, .11))]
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
