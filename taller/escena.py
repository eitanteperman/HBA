"""
Pasa la geometría a Blender: materiales, luces y cámara.
"""
import math
import sys
import os
import numpy as np
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import edificio as E

HEX = {
    E.MURO: '#efe7d8', E.MOLDURA: '#f4ede0', E.PIZARRA: '#75806f', E.HIERRO: '#2c332c', E.MADERA: '#9c7a58', E.CALLE: '#80867a', E.VEREDA: '#d9d1c1',
    E.VECINO: '#cbb596', E.PUERTA: '#475043', E.MARCO: '#f2ebdd', E.INTERIOR: '#e9dcc4', E.CORTINA: '#f5eee0', E.HOJA: '#7f8a74', E.TRONCO: '#67594a',
    E.GENTE: '#f6f1e7', E.FONDO: '#475445', E.LATON: '#b1894c', E.CORDON: '#c4bcab', E.AZOTEA: '#d3c8b3', E.POSTIGO: '#727e6c', E.ZOCALO: '#d6ccba', E.LAMPARA: '#fff1d6',
}


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]


COL = {k: lin(v) for k, v in HEX.items()}


def limpiar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.render.threads_mode = 'FIXED'
    s.render.threads = int(os.environ.get('HILOS', 4))
    return s


def material(nombre, color, tipo='mate'):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    if tipo == 'luz':
        e = nt.nodes.new('ShaderNodeEmission')
        e.inputs[0].default_value = (*color, 1)
        e.inputs[1].default_value = 1
        nt.links.new(e.outputs[0], out.inputs[0])
        return m
    if tipo == 'vidrio':
        t = nt.nodes.new('ShaderNodeBsdfTransparent')
        t.inputs[0].default_value = (.93, .95, .93, 1)
        gl = nt.nodes.new('ShaderNodeBsdfGlossy')
        gl.inputs['Roughness'].default_value = .06
        fr = nt.nodes.new('ShaderNodeFresnel')
        fr.inputs[0].default_value = 1.45
        mx = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(fr.outputs[0], mx.inputs[0])
        nt.links.new(t.outputs[0], mx.inputs[1])
        nt.links.new(gl.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], out.inputs[0])
        return m
    at = nt.nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'tono'
    mu = nt.nodes.new('ShaderNodeVectorMath')
    mu.operation = 'SCALE'
    mu.inputs[0].default_value = color
    ad = nt.nodes.new('ShaderNodeMath')
    ad.operation = 'ADD'
    ad.inputs[1].default_value = 1.0
    nt.links.new(at.outputs['Fac'], ad.inputs[0])
    nt.links.new(ad.outputs[0], mu.inputs['Scale'])
    d = nt.nodes.new('ShaderNodeBsdfDiffuse')
    nt.links.new(mu.outputs[0], d.inputs[0])
    if tipo == 'tela':
        t = nt.nodes.new('ShaderNodeBsdfTranslucent')
        nt.links.new(mu.outputs[0], t.inputs[0])
        mx = nt.nodes.new('ShaderNodeMixShader')
        mx.inputs[0].default_value = .55
        nt.links.new(d.outputs[0], mx.inputs[1])
        nt.links.new(t.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], out.inputs[0])
    else:
        nt.links.new(d.outputs[0], out.inputs[0])
    return m


def materiales():
    ms = {}
    for k, c in COL.items():
        ms[k] = material('m%02d' % k, c, 'tela' if k == E.CORTINA else 'mate')
    ms['vidrio'] = material('vidrio', (1, 1, 1), 'vidrio')
    ms['foco'] = material('foco', (1, 1, 1), 'luz')
    return ms


def malla(nombre, verts, caras, mats, tonos, suave, ms):
    """caras: lista de tuplas; mats/tonos/suave por cara."""
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([tuple(v) for v in verts], [], caras)
    usados = sorted(set(mats))
    slot = {}
    for i, k in enumerate(usados):
        me.materials.append(ms[k])
        slot[k] = i
    me.polygons.foreach_set('material_index', [slot[k] for k in mats])
    me.polygons.foreach_set('use_smooth', [bool(x) for x in suave])
    at = me.attributes.new('tono', 'FLOAT', 'FACE')
    at.data.foreach_set('value', [float(t) for t in tonos])
    me.update()
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def juntar_L(piezas):
    V, F, M, T, S = [], [], [], [], []
    for p in piezas:
        P = p['P']
        m, n = P.shape[:2]
        b = len(V)
        V.extend(P.reshape(-1, 3))
        for i in range(m - 1):
            for j in range(n - 1):
                F.append((b + i * n + j, b + (i + 1) * n + j, b + (i + 1) * n + j + 1, b + i * n + j + 1))
                M.append(p['mat']); T.append(p['tono']); S.append(p['suave'])
    return V, F, M, T, S


def juntar_V(piezas):
    V, F, M, T, S = [], [], [], [], []
    for p in piezas:
        b = len(V)
        V.extend(p['v'])
        for f in p['f']:
            F.append(tuple(b + i for i in f))
            M.append(p['mat']); T.append(p['tono']); S.append(p['suave'])
    return V, F, M, T, S


def armar(g, ms, vidrio=True, arboles=True, mesa=True):
    obs = {}
    obs['L'] = malla('L', *juntar_L(g.L), ms) if False else malla('L', *[x for x in juntar_L(g.L)], ms)
    obs['V'] = malla('V', *juntar_V(g.V), ms)
    # tapas invisibles para que la luz no se escape de los cuartos
    if getattr(g, 'tapas', None):
        V, F = [], []
        for q in g.tapas:
            b = len(V); V.extend(q); F.append((b, b + 1, b + 2, b + 3))
        obs['tapas'] = malla('tapas', V, F, [E.INTERIOR] * len(F), [0] * len(F), [0] * len(F), ms)
    if vidrio:
        V, F = [], []
        for q in g.vidrios:
            b = len(V); V.extend(q['pts']); F.append(tuple(range(b, b + len(q['pts']))))
        obs['vidrio'] = malla('vidrio', V, F, ['vidrio'] * len(F), [0] * len(F), [0] * len(F), ms)
    if arboles:
        me = []
        for i, a in enumerate(g.arboles):
            o = malla('arbol%d' % i, *juntar_V(a.V), ms)
            o.location = (0, 0, -500)
            me.append(o.data)
            bpy.data.objects.remove(o)
        obs['arboles'] = []
        for k, (x, y, s, giro, m) in enumerate(E.ARBOLES):
            o = bpy.data.objects.new('arb%d' % k, me[m])
            o.location = (x, y, 0); o.scale = (s, s, s); o.rotation_euler = (0, 0, giro)
            bpy.context.scene.collection.objects.link(o)
            obs['arboles'].append(o)
    if mesa:
        z = -1.55
        R = 260
        me = bpy.data.meshes.new('mesa')
        # mesa + telón infinito (cyclorama) curvo detrás
        me.from_pydata([(-R, -R, z), (R, -R, z), (R, R, z), (-R, R, z)], [], [(0, 1, 2, 3)])
        me.materials.append(ms[E.FONDO])
        o = bpy.data.objects.new('mesa', me)
        bpy.context.scene.collection.objects.link(o)
        obs['mesa'] = o
    return obs


def focos(g, ms, color=(1.0, .60, .27), fuerza=26.0, encendidos=None):
    """Plafones de los ambientes."""
    obs = []
    for q in g.focos:
        if encendidos is not None and q['bay'] not in encendidos:
            continue
        me = bpy.data.meshes.new('foco%d' % q['bay'])
        me.from_pydata([tuple(p) for p in q['pts']][::-1], [], [(0, 1, 2, 3)])
        m = bpy.data.materials.new('luz%d' % q['bay'])
        m.use_nodes = True
        nt = m.node_tree; nt.nodes.clear()
        e = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial')
        e.inputs[0].default_value = (*color, 1); e.inputs[1].default_value = fuerza * q['fuerza']
        nt.links.new(e.outputs[0], o.inputs[0])
        me.materials.append(m)
        ob = bpy.data.objects.new('foco%d' % q['bay'], me)
        bpy.context.scene.collection.objects.link(ob)
        obs.append(ob)
    return obs


def sol(az, elev, energia, color, angulo=2.2):
    """az, elev: dirección desde la que llega la luz (grados)."""
    l = bpy.data.lights.new('sol', 'SUN')
    l.energy = energia; l.color = color; l.angle = math.radians(angulo)
    o = bpy.data.objects.new('sol', l)
    a, e = math.radians(az), math.radians(elev)
    d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    bpy.context.scene.collection.objects.link(o)
    return o


def cielo(color, fuerza, telon=(.030, .042, .031)):
    """Luz de relleno pareja; la cámara no la ve: ve el telón."""
    w = bpy.data.worlds.new('cielo')
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    b = nt.nodes['Background']
    b.inputs[0].default_value = (*color, 1)
    b.inputs[1].default_value = fuerza
    b2 = nt.nodes.new('ShaderNodeBackground'); b2.inputs[0].default_value = (*telon, 1)
    lp = nt.nodes.new('ShaderNodeLightPath'); mx = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0])
    nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(b2.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], nt.nodes['World Output'].inputs[0])
    return w


def camara(az=225, elev=17, dist=100, blanco=(6.0, 6.0, 11.5), alto=36, ancho_px=1000, alto_px=1100, fstop=None, foco=None, despl=(0, 0), rect=True):
    """Fotografía de arquitectura: cámara horizontal y lente descentrada, verticales a plomo."""
    s = bpy.context.scene
    c = bpy.data.cameras.new('cam')
    o = bpy.data.objects.new('cam', c)
    s.collection.objects.link(o)
    s.camera = o
    a, e = math.radians(az), math.radians(elev)
    T = Vector(blanco)
    dh = dist * math.cos(e)
    pos = T + Vector((math.cos(a) * dh, math.sin(a) * dh, dist * math.sin(e)))
    c.sensor_fit = 'VERTICAL'
    c.sensor_height = 24
    if rect:
        mira = Vector((-math.cos(a), -math.sin(a), 0))
        c.lens = 24 * dh / alto
        c.shift_y = (T.z - pos.z) / alto + despl[1]
        c.shift_x = despl[0]
    else:
        mira = (T - pos).normalized()
        c.lens = 24 * dist / alto
        c.shift_x, c.shift_y = despl
    o.location = pos
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = mira.to_track_quat('-Z', 'Y')
    c.clip_end = 2000
    if fstop:
        c.dof.use_dof = True
        c.dof.focus_distance = foco if foco else dh - 6
        c.dof.aperture_fstop = fstop
        c.dof.aperture_blades = 7
    s.render.resolution_x, s.render.resolution_y = ancho_px, alto_px
    return o


def calidad(spp=48, denoise=True, rebotes=5):
    s = bpy.context.scene
    s.cycles.samples = spp
    s.cycles.use_adaptive_sampling = False
    s.cycles.use_denoising = denoise
    if denoise:
        s.cycles.denoiser = 'OPENIMAGEDENOISE'
        s.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    s.cycles.max_bounces = rebotes
    s.cycles.diffuse_bounces = rebotes
    s.cycles.glossy_bounces = 2
    s.cycles.transmission_bounces = 3
    s.cycles.transparent_max_bounces = 8
    s.cycles.sample_clamp_indirect = 6
    s.cycles.caustics_reflective = False
    s.cycles.caustics_refractive = False


def vista(nombre='AgX', look='AgX - Medium High Contrast', exp=0.0):
    s = bpy.context.scene
    s.view_settings.view_transform = nombre
    try:
        s.view_settings.look = look
    except TypeError:
        pass
    s.view_settings.exposure = exp


def render(ruta, formato='PNG'):
    s = bpy.context.scene
    s.render.image_settings.file_format = formato
    if formato == 'OPEN_EXR':
        s.render.image_settings.color_depth = '16'
    s.render.filepath = ruta
    bpy.ops.render.render(write_still=True)
