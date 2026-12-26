"""
El billete del sitio: un grabado propio, con el edificio como retrato. No copia ninguna moneda.

uso:  python billete.py <plano.png> <salida.png>      (plano.png: el alzado que deja plano.py)
      python billete.py vacio <salida.png>            el de la calculadora: sin retrato ni cifra, porque el monto lo escribe la página
"""
import io
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

FUENTES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'fuentes')
W, H, K = 2400, 1016, 2                      # 156 × 66 mm; se dibuja al doble y se reduce
TINTA, PAPEL, TIBIO = (47, 70, 50), (233, 230, 212), (151, 122, 66)


def letra(nombre, cuerpo):
    from fontTools.ttLib import TTFont
    f = TTFont(os.path.join(FUENTES, nombre)); f.flavor = None
    b = io.BytesIO(); f.save(b); b.seek(0)
    return ImageFont.truetype(b, round(cuerpo * K))


class Plancha:
    """Una capa de tinta: se graba en grises y se estampa del color que haga falta."""

    def __init__(s):
        s.im = Image.new('L', (W * K, H * K), 0); s.d = ImageDraw.Draw(s.im)

    def linea(s, P, g=1.6, v=255):
        s.d.line([(x * K, y * K) for x, y in P], fill=v, width=max(1, round(g * K)), joint='curve')

    def texto(s, x, y, t, f, v=255, aire=0):
        if aire:
            w = sum(f.getlength(c) + aire * K for c in t) - aire * K; X = x * K - w / 2
            for c in t:
                s.d.text((X, y * K), c, font=f, fill=v, anchor='lm'); X += f.getlength(c) + aire * K
        else:
            s.d.text((x * K, y * K), t, font=f, fill=v, anchor='mm')

    def borrar(s, forma, caja):
        getattr(s.d, forma)([c * K for c in caja], fill=0)


def roseta(p, cx, cy, r0, r1, n, vueltas, g=1.3, sx=1., capas=9, fase=0.):
    """Guilloque: una familia de ondas que se cruzan entre dos radios."""
    t = np.linspace(0, 2 * math.pi, 1600)
    for k in range(capas):
        f = fase + 2 * math.pi * k / capas
        r = (r0 + r1) / 2 + (r1 - r0) / 2 * np.sin(n * t + f) * (.86 + .14 * np.cos(vueltas * t))
        p.linea(list(zip(cx + r * np.cos(t) * sx, cy + r * np.sin(t))), g)


def banda(p, x0, x1, y, alto, ondas, capas=8, g=1.2, vertical=False):
    t = np.linspace(0, 1, 1800)
    for k in range(capas):
        for s in (1, -1):
            a = alto / 2 * np.sin(2 * math.pi * ondas * t + 2 * math.pi * k / capas) * (.55 + .45 * np.cos(2 * math.pi * ondas / 5 * t)) * s
            P = list(zip(x0 + (x1 - x0) * t, y + a))
            p.linea([(q, r) for r, q in P] if vertical else P, g)


def retrato(p, plano, cx, cy, rx, ry):
    e = 255 - np.asarray(plano.convert('L').resize((round(790 * K * plano.width / plano.width), round(790 * K * plano.height / plano.width)), Image.LANCZOS), np.float32)
    e = np.clip(e * 1.35, 0, 255).astype(np.uint8)
    capa = Image.new('L', p.im.size, 0); capa.paste(Image.fromarray(e), (round((cx - 395) * K), round((cy + 268) * K - e.shape[0])))
    yy, xx = np.mgrid[0:H * K, 0:W * K]
    adentro = ((xx / K - cx) / rx) ** 2 + ((yy / K - cy) / ry) ** 2 < 1
    raya = np.abs((yy / K / 5.2) % 1 - .5) < .17                   # el cielo, a buril
    cielo = np.where(adentro & (np.asarray(capa) < 14), raya * np.clip(150 - (yy / K - cy + ry) * .33, 0, 150), 0)
    p.im = Image.fromarray(np.maximum(np.asarray(p.im), np.where(adentro, np.maximum(np.asarray(capa), cielo), 0)).astype(np.uint8)); p.d = ImageDraw.Draw(p.im)


def grabar(plano=None):
    fondo, p, v = Plancha(), Plancha(), Plancha()
    # fondo de seguridad: líneas finas que ondulan alrededor del retrato
    x = np.linspace(70, W - 70, 700)
    for y in np.arange(84, H - 80, 9.):
        d = np.exp(-((x - W / 2) / 520) ** 2)
        fondo.linea(list(zip(x, y + 12 * np.sin(x / 92 + y / 47) + 20 * d * np.sin((y - H / 2) / 70))), 1.5)
    # marco
    for m, g in ((36, 7), (50, 1.8), (108, 1.8), (116, 4)):
        c = [m, m, W - m, H - m]; p.linea([(c[0], c[1]), (c[2], c[1]), (c[2], c[3]), (c[0], c[3]), (c[0], c[1])], g)
    for y in (79, H - 79):
        banda(p, 52, W - 52, y, 46, 58)
    for X in (79, W - 79):
        banda(p, 52, H - 52, X, 46, 24, vertical=True)
    # retrato: el edificio, en un óvalo
    cx, cy, rx, ry = (W / 2, H / 2 - 4, 402, 352) if plano else (W / 2, H / 2, 640, 318)
    for capa in (fondo, p):
        capa.borrar('ellipse', (cx - rx - 26, cy - ry - 26, cx + rx + 26, cy + ry + 26))
    if plano:
        retrato(p, plano, cx, cy, rx, ry)
    t = np.linspace(0, 2 * math.pi, 900)
    for d, g in ((0, 6), (14, 1.6), (24, 3)):
        p.linea(list(zip(cx + (rx + d) * np.cos(t), cy + (ry + d) * np.sin(t))), g)
    if not plano:
        for X in (312, W - 312):
            fondo.borrar('ellipse', (X - 172, cy - 172, X + 172, cy + 172))
            roseta(p, X, cy, 104, 170, 12, 4); roseta(p, X, cy, 40, 118, 9, 3, fase=.4); roseta(v, X, cy, 126, 152, 24, 6, 1.6); 
            for capa in (p, v):
                capa.borrar('ellipse', (X - 74, cy - 74, X + 74, cy + 74))
            q = np.linspace(0, 2 * math.pi, 300); p.linea(list(zip(X + 74 * np.cos(q), cy + 74 * np.sin(q))), 3)
            p.texto(X, cy - 2, 'HBA', letra('caslon-condensada.woff2', 62))
        return estampar(fondo, v, p)
    # rosetas con la cifra
    for X in (396, W - 396):
        for capa in (fondo,):
            capa.borrar('ellipse', (X - 238, cy - 238, X + 238, cy + 238))
        roseta(p, X, cy, 150, 236, 12, 4); roseta(p, X, cy, 96, 168, 9, 3, fase=.4); roseta(v, X, cy, 176, 214, 24, 6, 1.6)
        p.borrar('ellipse', (X - 132, cy - 104, X + 132, cy + 104)); v.borrar('ellipse', (X - 132, cy - 104, X + 132, cy + 104))
        p.linea(list(zip(X + 132 * np.cos(t), cy + 104 * np.sin(t))), 3)
        p.texto(X, cy - 6, '100', letra('caslon-condensada.woff2', 150))
    f = letra('caslon-condensada.woff2', 60); claros = []
    for X in (396, W - 396):
        for Y in (196, H - 204):
            claros.append((X, Y))
    p.texto(396, 196, 'HIPOTECAS', f, aire=7); p.texto(W - 396, 196, 'BUENOS AIRES', letra('caslon-condensada.woff2', 56), aire=4)
    p.texto(396, H - 204, 'CIEN', f, aire=16); p.texto(W - 396, H - 204, 'CIEN', f, aire=16)
    for X, Y in claros:                                    # el fondo se esfuma detrás de las letras
        yy, xx = np.mgrid[0:H * K, 0:W * K]
        vela = np.clip((((xx / K - X) / 250) ** 4 + ((yy / K - Y) / 52) ** 4 - .35) / 1.1, 0, 1)
        fondo.im = Image.fromarray((np.asarray(fondo.im) * vela).astype(np.uint8))
    return estampar(fondo, v, p)


def estampar(fondo, v, p):
    o = np.full((H * K, W * K, 3), PAPEL, np.float32)
    for capa, color, a in ((fondo, TINTA, .30), (v, TIBIO, .75), (p, TINTA, .94)):
        m = (np.asarray(capa.im, np.float32) / 255 * a)[..., None]; o = o * (1 - m) + np.array(color, np.float32) * m
    return Image.fromarray(o.astype(np.uint8)).resize((W, H), Image.LANCZOS)


if __name__ == '__main__':
    grabar(None if sys.argv[1] == 'vacio' else Image.open(sys.argv[1])).save(sys.argv[2])
