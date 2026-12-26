"""
El portal de «Preguntas»: la misma cámara y la misma pluma del alzado, más cerca y sin los árboles.
La gente que pasa la dibuja la página (assets/js/dibujo-vivo.js), así que acá no está.

uso:  python portal.py <carpeta_de_pasadas> <salida.png>
      (si la carpeta ya tiene las pasadas, sólo vuelve a entintar)
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import entintar as T
import plano as P

PPM, RECORTE = 176, (110, 370, 1880, 1825)     # píxeles por metro y lo que se ve en la página

if __name__ == '__main__':
    carpeta, salida = sys.argv[1:3]
    P.QUIETO = True
    P.ANCHO, P.Z0, P.Z1 = 13.4, -0.4, 10.4
    if not os.path.exists(f'{carpeta}/arboles.npy'):
        os.makedirs(carpeta, exist_ok=True)
        P.pasadas(carpeta, PPM)
    T.Z0, T.Z1 = P.Z0, P.Z1
    # al doble de detalle, la pluma y las aguadas también van al doble
    k, disco, borroso = PPM / 88, T.disco, T.borroso
    T.disco = lambda m, r: disco(m, r * k)
    T.borroso = lambda a, r: borroso(a, r * k)
    T.entintar(carpeta, salida, PPM, np.load(f'{carpeta}/arboles.npy').shape[0])
    Image.open(salida).convert('RGB').crop(RECORTE).save(salida)
