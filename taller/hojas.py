"""Dónde hay hojas de verdad en cada foto viva: el navegador recorre sólo esos rectángulos y no la franja entera, que en su mayor parte es fachada y cielo.

    python3 hojas.py            (después de viva.py; agrega «hojas» a cada assets/img/viva-<foto>.json, en píxeles de la foto)
"""
import glob
import json
import os

import numpy as np
from PIL import Image

IMG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'img')
FILAS, COLUMNAS, BRIO = 32, 56, 2.3                      # BRIO: lo más que foto-viva.js exagera el viento


def celdas(d, lam):
    corte, (pw, ph), m = d['corte'], d['suave'], d['metro']
    W, H = corte[2] - corte[0], corte[3] - corte[1]

    def suave(i):
        x, y = d['suaves'][i]
        return np.asarray(Image.fromarray(lam[y:y + ph, x:x + pw]).resize((W, H), Image.BILINEAR)).astype(float) / 255

    z, w, parado = suave(0), suave(1), suave(3)
    x, y, a, b = d['copas']
    copa = lam[y:y + b, x:x + a].astype(float) / 255 * 1.07 - 0.035
    # lo más que puede correrse cada punto (ver mece() en foto-viva.js), más el borde que se ablanda al achicar la foto
    k = m * BRIO
    dx, dy = k * (0.27 * w + 0.081 * (w > 0)) + 4, k * (0.045 * w + 0.071 * (w > 0)) + 4
    ys, xs = np.linspace(0, H, FILAS + 1).round().astype(int), np.linspace(0, W, COLUMNAS + 1).round().astype(int)
    si = np.zeros((FILAS, COLUMNAS), bool)
    for i in range(FILAS):
        for j in range(COLUMNAS):
            q = np.s_[max(0, ys[i] - 6):ys[i + 1] + 6, max(0, xs[j] - 6):xs[j + 1] + 6]
            if z[q].max() < 0.004:
                continue
            ex, ey = int(np.ceil(dx[q].max())), int(np.ceil(dy[q].max()))
            alla = copa[max(0, ys[i] - ey):ys[i + 1] + ey, max(0, xs[j] - ex):xs[j + 1] + ex]
            si[i, j] = alla.max() > 0.001 or parado[q].max() > 0.001
    return si, xs + corte[0], ys + corte[1]


def juntar(si, xs, ys):
    libre, r = si.copy(), []
    for i in range(FILAS):
        j = 0
        while j < COLUMNAS:
            if not libre[i, j]:
                j += 1
                continue
            b = j
            while b < COLUMNAS and libre[i, b]:
                b += 1
            a = i + 1
            while a < FILAS and libre[a, j:b].all():
                a += 1
            libre[i:a, j:b] = False
            r.append([int(xs[j]), int(ys[i]), int(xs[b]), int(ys[a])])
            j = b
    return r


for ruta in sorted(glob.glob(os.path.join(IMG, 'viva-*.json'))):
    d = json.load(open(ruta))
    lam = np.asarray(Image.open(ruta[:-5] + '.webp').convert('RGB'))[:, :, 1]
    si, xs, ys = celdas(d, lam)
    d['hojas'] = juntar(si, xs, ys)
    json.dump(d, open(ruta, 'w'), separators=(',', ':'))
    print(os.path.basename(ruta), '%d rectángulos, %.0f %% de la franja' % (len(d['hojas']), 100 * si.mean()))
