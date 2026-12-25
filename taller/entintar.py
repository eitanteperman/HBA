"""Convierte las pasadas de plano.py en un dibujo de estudio: tinta, aguada de sombra y árboles transparentes."""
import numpy as np
from PIL import Image, ImageFilter

import edificio as E

Z0, Z1 = -1.2, 32.8
TINTA = np.array([29, 36, 29], np.float32)


def disco(m, r):
    """Engrosa una marca con pluma redonda de radio r (en píxeles)."""
    n = int(np.ceil(r))
    o = np.zeros_like(m)
    for dy in range(-n, n + 1):
        for dx in range(-n, n + 1):
            d = np.hypot(dx, dy)
            if d > r + .5:
                continue
            o = np.maximum(o, min(1.0, r + .5 - d) * np.roll(m, (dy, dx), (0, 1)))
    return o


def borroso(a, r):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255


def entintar(carpeta, salida, ppm, alto_final=1800):
    N = np.load(f'{carpeta}/normal.npy') * 2 - 1
    H = np.load(f'{carpeta}/hondo.npy')
    So = np.load(f'{carpeta}/sombra.npy')[..., 0]
    Ar = np.load(f'{carpeta}/arboles.npy')[..., 0]
    claves = [str(k) for k in np.load(f'{carpeta}/claves.npy')]
    hay = H[..., 2] > .5
    d = np.where(hay, (H[..., 0] - .5) * 100, 60.0)
    ids = np.where(hay, np.rint(H[..., 1] * 64).astype(int), 0)
    h, w = d.shape
    id_de = lambda k: claves.index(str(k)) + 1
    vidrio = ids == id_de('vidrio')

    # ---- trazos: cuanto más salta una arista hacia adelante, más gruesa la pluma
    salto = np.zeros((h, w), np.float32); quiebre = np.zeros_like(salto); cambio = np.zeros_like(salto)
    for ax in (0, 1):
        a, b, c = np.roll(d, 1, ax), d, np.roll(d, -1, ax)
        salto = np.maximum(salto, np.abs(a - 2 * b + c))
        quiebre = np.maximum(quiebre, 1 - (N * np.roll(N, -1, ax)).sum(-1))
        cambio = np.maximum(cambio, (ids != np.roll(ids, -1, ax)).astype(np.float32))
    e = np.zeros((h, w), np.float32)
    for m, r, a in ((quiebre > .12, .55, .50), (cambio > 0, .55, .55), (salto > .045, .7, .72), (salto > .30, 1.15, .9), (salto > 2.2, 2.0, 1.0)):
        e = np.maximum(e, disco(m.astype(np.float32), r) * a)
    lejos = borroso((ids == id_de(E.VECINO)).astype(np.float32), 3) > .5
    e = np.where(lejos, e * .5, e)                       # las medianeras, con pluma más liviana
    hierro = borroso((ids == id_de(E.HIERRO)).astype(np.float32), 2.0)
    e = e * (1 - .42 * np.clip(hierro * 1.6, 0, 1))      # y el hierro fino, para que los balcones no se empasten
    e[:6] = e[-6:] = 0; e[:, :6] = e[:, -6:] = 0

    # ---- aguada de sombra a 45°
    sombra = borroso(np.where(hay, 1 - np.clip(So / .32, 0, 1), 0), 1.0)
    base = np.zeros((h, w), np.float32)
    for k, v in ((E.PIZARRA, .16), (E.PUERTA, .30), (E.POSTIGO, .20), (E.HIERRO, .16), (E.VECINO, .05), (E.LATON, .12)):
        base = np.where(ids == id_de(k), v, base)
    ag = 1 - (1 - base) * (1 - .30 * sombra)
    ag = np.where(vidrio, .30 + .16 * sombra, ag)
    ag = np.where(ids == id_de(E.GENTE), 0, ag)
    rng = np.random.default_rng(3)                       # la aguada nunca seca pareja
    nube = sum(np.asarray(Image.fromarray(rng.random((max(2, h // s), max(2, w // s))).astype(np.float32)).resize((w, h), Image.BICUBIC)) * p for s, p in ((420, .5), (150, .3), (40, .2)))
    ag = ag * (.80 + .40 * nube)

    # ---- árboles: mancha transparente con borde
    copa = borroso(Ar, 3.0)
    lleno = np.clip((copa - .30) / .25, 0, 1)
    borde = np.clip(1 - np.abs(copa - .42) / .10, 0, 1)
    arbol = .17 * lleno * (.75 + .5 * nube) + .30 * borde + .20 * Ar * (1 - borroso(Ar, 9))

    # ---- línea de tierra
    zz = Z1 - (np.arange(h)[:, None] + .5) / ppm
    uu = ((np.arange(w)[None, :] + .5) / ppm) - w / ppm / 2
    arriba = zz > .015
    e, ag, arbol = (np.where(arriba, x, 0) for x in (e, ag, arbol))
    tierra = np.abs(zz + .02) < .045
    raya = (np.abs(((uu + zz) / .42) % 1 - .5) < .035) & (zz < -.06) & (zz > -.50 - .12 * np.sin(uu * 2.1) * np.sin(uu * .7))
    a = 1 - (1 - np.clip(e * .92, 0, 1)) * (1 - np.clip(ag, 0, 1) * .72) * (1 - np.clip(arbol, 0, 1) * .8)
    a = np.maximum(np.where(tierra, 1.0, a), raya * .5 * np.clip((18.6 - np.abs(uu)) / 3, 0, 1))
    a = np.clip(a, 0, 1)

    # se guarda sobre blanco y la página lo multiplica sobre el papel
    im = Image.fromarray((255 - (255 - TINTA) * a[..., None]).astype(np.uint8))
    im = im.resize((round(w * alto_final / h), alto_final), Image.LANCZOS)
    im.save(salida)
    print(salida, im.size)
