"""
El plano de la esquina: la misma geometría de la maqueta, dibujada en tinta con sombras a 45°.
Se mira con la misma cámara que usa el sitio en el último tramo, así que cada línea cae
exactamente donde está la foto.

uso:  [QUIETO=1] python plano.py <carpeta_de_pasadas> <salida.webp> [px_por_metro]
      (si la carpeta ya tiene las pasadas, sólo vuelve a entintar)
      QUIETO=1 deja afuera lo que en la página se mueve y dibuja assets/js/dibujo-vivo.js: gente, árboles y persianas
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

ANCHO, Z0, Z1 = 38.0, -1.2, 32.8          # encuadre en metros, medidos en el plano del blanco (4, 4)
DIST, BLANCO_Z = 420.0, 11.4
QUIETO = bool(os.environ.get('QUIETO'))


def pasadas(carpeta, ppm):
    import bpy
    import edificio as E
    import escena as S
    g = E.construir(linderos=False, gente=not QUIETO)    # solo el edificio: las casas de al lado, vacías, no se entienden en un dibujo
    if QUIETO:
        for piezas in (g.L, g.V):
            piezas[:] = [p for p in piezas if (g.grupos[p['grupo']] or {}).get('t') != 'persiana']
    s = S.limpiar()
    ms = S.materiales()
    ms['vidrio'] = S.material('vidrio', (1, 1, 1))
    obs = S.armar(g, ms, vidrio=True, arboles=True, mesa=False)
    s.view_settings.view_transform = 'Raw'
    s.cycles.use_denoising = False
    s.cycles.use_adaptive_sampling = False
    s.cycles.max_bounces = 0
    alto = Z1 - Z0
    S.camara(az=225, elev=0, dist=DIST, blanco=(4, 4, BLANCO_Z), alto=alto, ancho_px=round(ANCHO * ppm), alto_px=round(alto * ppm), despl=(0, ((Z0 + Z1) / 2 - BLANCO_Z) / alto))
    s.camera.data.clip_end = 2000
    f = (math.sqrt(.5), math.sqrt(.5), 0)
    claves = list(ms)

    def emitir(como):
        for i, k in enumerate(claves):
            nt = ms[k].node_tree
            nt.nodes.clear()
            out = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission')
            nt.links.new(e.outputs[0], out.inputs[0])
            geo = nt.nodes.new('ShaderNodeNewGeometry')
            if como == 'normal':
                nt.links.new(geo.outputs['Normal'], e.inputs[0])
                m = nt.nodes.new('ShaderNodeVectorMath'); m.operation = 'MULTIPLY_ADD'
                m.inputs[1].default_value = (.5, .5, .5); m.inputs[2].default_value = (.5, .5, .5)
                nt.links.new(geo.outputs['Normal'], m.inputs[0]); nt.links.new(m.outputs[0], e.inputs[0])
            elif como == 'hondo':
                d = nt.nodes.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; d.inputs[1].default_value = f
                nt.links.new(geo.outputs['Position'], d.inputs[0])
                c = nt.nodes.new('ShaderNodeCombineColor')
                a = nt.nodes.new('ShaderNodeMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = .01; a.inputs[2].default_value = .5
                nt.links.new(d.outputs['Value'], a.inputs[0]); nt.links.new(a.outputs[0], c.inputs[0])
                c.inputs[1].default_value = (i + 1) / 64
                c.inputs[2].default_value = 1
                nt.links.new(c.outputs[0], e.inputs[0])
            else:
                e.inputs[0].default_value = (1, 1, 1, 1)

    def tomar(nombre, spp, filtro):
        s.cycles.samples = spp
        s.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
        s.cycles.filter_width = filtro
        s.render.image_settings.file_format = 'OPEN_EXR'
        s.render.image_settings.color_depth = '32'
        s.render.filepath = f'{carpeta}/{nombre}.exr'
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(s.render.filepath)
        im.colorspace_settings.name = 'Non-Color'
        w, h = im.size
        a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a)
        a = a.reshape(h, w, 4)[::-1]
        np.save(f'{carpeta}/{nombre}.npy', a[..., :3].astype(np.float32))
        bpy.data.images.remove(im); os.remove(s.render.filepath)

    arb = obs['arboles']
    for o in arb: o.hide_render = True
    emitir('normal'); tomar('normal', 1, .01)
    emitir('hondo'); tomar('hondo', 1, .01)
    # sombras a 45°, como se hacían a mano
    for k in claves:
        nt = ms[k].node_tree; nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial'); d = nt.nodes.new('ShaderNodeBsdfDiffuse')
        d.inputs[0].default_value = (1, 1, 1, 1); nt.links.new(d.outputs[0], out.inputs[0])
    S.sol(180, math.degrees(math.asin(1 / math.sqrt(3))), math.pi, (1, 1, 1), .4)
    tomar('sombra', 12, 1.5)
    # los árboles aparte: van como mancha transparente
    for k, o in obs.items():
        if k != 'arboles' and hasattr(o, 'hide_render'): o.hide_render = True
    for o in arb: o.hide_render = False
    emitir('blanco'); tomar('arboles', 8, 1.5)
    if QUIETO: np.save(f'{carpeta}/arboles.npy', np.load(f'{carpeta}/arboles.npy') * 0)
    np.save(f'{carpeta}/claves.npy', np.array([str(k) for k in claves]))


if __name__ == '__main__':
    carpeta, salida = sys.argv[1], sys.argv[2]
    ppm = float(sys.argv[3]) if len(sys.argv) > 3 else 88
    os.makedirs(carpeta, exist_ok=True)
    if not os.path.exists(f'{carpeta}/arboles.npy'):
        pasadas(carpeta, ppm)
    import entintar
    entintar.entintar(carpeta, salida, ppm)
