"""
Los dibujos de plano.py y portal.py, listos para la página: pura tinta sobre transparente, así no hay que mezclarlos con el papel en vivo
(las mezclas y los filtros del navegador obligan al teléfono a rearmar la pantalla en cada cuadro).

uso:  python tinta.py /tmp/plano.png /tmp/guia.png /tmp/portal.png
      el plano y el portal, como salen de sus programas; «guia» es el plano grande, a 88 px por metro (entintar.entintar(…, 88, 2992))
"""
import os
import sys

import numpy as np
from PIL import Image

IMG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'img')
TINTA, PAPEL, NOCHE = (np.array(c, float) for c in ((29, 36, 29), (245, 242, 237), (28, 37, 30)))
DIA = np.round(TINTA * PAPEL / 255)                      # la tinta multiplicada sobre el papel de la página
CLARA = np.array([228, 218, 205])                        # la del dibujo de noche: el negativo, apenas sepia, sobre --noche


def alfa(png, ancho=None, esfumado=False):
    """Cuánta tinta hay en cada punto. El portal se esfuma hacia arriba y hacia la derecha, como una lámina a medio entintar."""
    a = Image.fromarray((255 - np.asarray(Image.open(png).convert('RGB'), np.float32)[..., 0]) / (255 - TINTA[0]).astype(np.float32), mode='F')
    if ancho and ancho != a.width:
        a = a.resize((ancho, round(a.height * ancho / a.width)), Image.LANCZOS)
    a = np.clip(np.asarray(a), 0, 1)
    if esfumado:
        h, w = a.shape
        a = a * np.clip((1 - (np.arange(w) + .5) / w) / .26, 0, 1)[None] * np.clip((np.arange(h) + .5) / h / .24, 0, 1)[:, None]
    return a


def guardar(a, color, nombre, avif, webp=None):
    o = np.zeros(a.shape + (4,), np.uint8); o[..., :3] = color; o[..., 3] = np.round(a * 255); im = Image.fromarray(o)
    im.save(os.path.join(IMG, nombre + '.avif'), quality=avif, speed=3)
    if webp:
        im.save(os.path.join(IMG, nombre + '.webp'), quality=70, alpha_quality=webp, method=6, exact=True)
    print(nombre, im.size, *(os.path.getsize(os.path.join(IMG, nombre + e)) for e in ('.avif', '.webp') if e == '.avif' or webp))


if __name__ == '__main__':
    plano, guia, portal = sys.argv[1:4]
    a = alfa(plano, 1100); guardar(a, DIA, 'plano-1100', 38, 44); guardar(a, CLARA, 'plano-noche', 36, 44)
    guardar(alfa(plano, 1880), DIA, 'plano-1880', 34, 36); guardar(alfa(guia), DIA, 'guia-plano', 22)
    guardar(alfa(portal, esfumado=True), DIA, 'portal', 40, 44); guardar(alfa(portal, 900, True), DIA, 'portal-900', 46)
    # la hoja derecha de la puerta, sola, para que dibujo-vivo.js la haga girar: 176 px por metro desde la punta del portal (-6.075, 8.298)
    guardar(alfa(portal)[969:1419, 1071:1243], DIA, 'puerta-viva', 46, 50)
