"""
Las medidas que usa assets/js/dibujo-vivo.js: por dónde pasan las ramas de cada árbol y dónde está cada persiana,
en metros del alzado (u desde el eje de la cúpula, z desde la vereda), con la misma cámara de plano.py.

uso:  python vivo.py        (imprime ARBOLES y PERSIANAS, para pegar en el módulo)
"""
import json
import math

import numpy as np

import edificio as E
import geo
from plano import BLANCO_Z, DIST


def ver(p):
    d = (p[0] + p[1] - 8) / math.sqrt(2)
    k = DIST / (DIST + d)
    return round((p[0] - p[1]) / math.sqrt(2) * k, 2), round(BLANCO_Z + (p[2] - BLANCO_Z) * k, 2)


# ---- árboles: tronco, cuatro ramas y las doce que siguen, con su grosor; cada una de las doce lleva una mata en la punta
ramas, tubo = [], geo.Geo.tubo
geo.Geo.tubo = lambda self, pts, r, mat, *a, **k: (ramas[-1].append((pts, r)) if mat == E.TRONCO else None, tubo(self, pts, r, mat, *a, **k))[1]
for semilla in (3, 11):
    ramas.append([]); E.arbol_modelo(semilla)
arboles = []
for x, y, s, giro, m in E.ARBOLES:
    c, n = math.cos(giro), math.sin(giro)
    lleva = lambda p: ver((x + s * (p[0] * c - p[1] * n), y + s * (p[0] * n + p[1] * c), s * p[2]))
    # tronco (tres puntos) y, por cada una de las cuatro ramas: el medio, la punta y sus tres hijas (punta y centro de su mata)
    r = ramas[m]; fila = [v for p in np.asarray(r[0][0])[[0, 2, 4]] for v in lleva(p)]; i = 1
    for _ in range(4):
        fila += [v for p in np.asarray(r[i][0])[[2, 4]] for v in lleva(p)]; i += 1
        for _ in range(3):
            fila += [*lleva(r[i][0][-1]), *lleva(np.mean([t[0][-1] for t in r[i + 1:i + 4]], 0))]; i += 4
    assert i == len(r)
    arboles.append(fila)

# ---- persianas de los dos primeros pisos: x izquierda y derecha, dónde arranca, alto del vano y cuánto están bajas en la maqueta
persianas, ventana = [], E.ventana


def anotar(g, fr, ac, z0, w, h, bay, *a, **k):
    if fr in (E.FA, E.FB) and w in (1.42, 1.36):
        dv = -.30 + .17
        p = [ver(fr.P(ac + q, z0 + h, dv))[0] for q in (-w / 2 + .02, w / 2 - .02)]
        q = [ver(fr.P(ac + q, z0 + h, 0))[0] for q in (-w / 2, w / 2)]
        i, j = sorted(p); c, d = sorted(q)
        persianas.append([max(i, c), min(j, d), ver(fr.P(ac, z0 + h, dv))[1], h, round(k.get('persiana', 0), 2)])
    return ventana(g, fr, ac, z0, w, h, bay, *a, **k)


E.ventana = anotar
E.construir(linderos=False, gente=False)
if __name__ == '__main__':
    print('ARBOLES =', json.dumps(arboles, separators=(',', ':')))
    print('PERSIANAS =', json.dumps(persianas, separators=(',', ':')))
