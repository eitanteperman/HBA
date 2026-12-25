"""
La foto de «Requisitos simples y transparentes»: la escritura de una propiedad y las llaves de la casa, sobre la mesa
de la maqueta y con el mismo sol bajo de la tarde. Todo se modela con código y se ilumina con Cycles.

    python escritura.py                          la foto final: escritura.webp, escritura.avif y escritura-900.avif en assets/img
    python escritura.py /tmp/prueba.png 400 40   una prueba: archivo, ancho en píxeles y muestras (menos de un minuto)

La final tarda unos 20 minutos con 4 núcleos; con HILOS=2 adelante usa solo dos. Necesita bpy, numpy, scipy y pillow (con avif).

Las medidas están en centímetros: X a la derecha, Y hacia el fondo, Z hacia arriba.
La letra es una cadena de ganchos, arcos y lazos: no dice nada, y tiene que seguir así. Tampoco lleva firmas, membretes ni sellos.
"""
import math
import os
import sys
import tempfile
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree

IMG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'img')

W, H = 21.6, 34.0                   # hoja oficio
GROSOR = .026                       # papel grueso
GIRO, LUGAR = 9., (-.6, -.2)        # cómo quedó la escritura sobre la mesa
PPC = 150                           # píxeles por centímetro del dibujo de la página

CREMA, FOLIO, FOLIO_VIEJO = '#efe4cb', '#eadfc6', '#e2d4b6'
CARTULINA, TINTA, MARGEN, RENGLON, HILO, MESA = '#74866f', '#151a14', '#6f8169', '#8d9a86', '#c9b48c', '#182822'
SOL = dict(az=160, elev=25, energia=12.5, color=(1.12, .65, .345), angulo=1.8)
RELLENO = tuple(1.35 * x for x in (.1, .15, .198))        # el cielo de la maqueta


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def por(color, k):
    return tuple(min(1., x * k) for x in color)


def direccion(az, elev):
    a, e = math.radians(az), math.radians(elev)
    return Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))


# ================================================================== formas: campos de distancia
# Cada llave es una función que da la distancia a su superficie. Así los cantos salen matados y las uniones, fundidas.
def union(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def comun(a, b, k):
    return -union(-a, -b, k)


def canto_romo(u, v, r):
    return np.minimum(np.maximum(u + r, v + r), 0) + np.hypot(np.maximum(u + r, 0), np.maximum(v + r, 0)) - r


def rect(X, Y, x0, x1, y0, y1, r):
    return canto_romo(np.abs(X - (x0 + x1) / 2) - (x1 - x0) / 2, np.abs(Y - (y0 + y1) / 2) - (y1 - y0) / 2, r)


def poligono(P, X, Y):
    d, s = np.full(X.shape, 1e9), np.ones(X.shape)
    for i in range(len(P)):
        a, b = P[i], P[i - 1]
        ex, ey, wx, wy = b[0] - a[0], b[1] - a[1], X - a[0], Y - a[1]
        t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1)
        d = np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
        c1, c2, c3 = Y >= a[1], Y < b[1], ex * wy > ey * wx
        s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
    return s * np.sqrt(d)


def grilla(x0, x1, y0, y1, z0, z1, h):
    x, y, z = (np.arange(a, b + h, h, dtype=np.float32) for a, b in ((x0, x1), (y0, y1), (z0, z1)))
    X, Y = np.meshgrid(x, y, indexing='ij')
    return X, Y, z, np.empty((len(x), len(y), len(z)), np.float32), np.array([x[0], y[0], z[0]])


def llave_vieja(h=.0125):
    """De paletón, para una puerta cancel. El ojo queda en el origen y la caña corre hacia +X."""
    X, Y, z, F, o = grilla(-2.05, 10.9, -2.45, 2.25, -.56, .56, h)
    t = np.linspace(0, 2 * math.pi, 1440, endpoint=False)              # ojo: aro ovalado, más grueso donde nace la caña
    c = np.c_[-.12 + 1.42 * np.cos(t) + .10 * np.cos(2 * t), 1.70 * np.sin(t) * (1 - .05 * np.cos(t))]
    d, i = cKDTree(c).query(np.c_[X.ravel(), Y.ravel()])
    d, k = d.reshape(X.shape), np.cos(t)[i].reshape(X.shape)
    a, b = .215 + .045 * k, .165 + .035 * k
    P = rect(X, Y, 8.05, 9.72, -2.12, .1, .04)                         # paletón, con sus guardas
    for g in ((8.50, 8.66, -2.3, -1.50), (9.10, 9.26, -2.3, -1.30), (9.42, 9.9, -.98, -.83), (7.9, 8.42, -1.10, -.95), (8.80, 8.95, -1.18, -.62)):
        P = np.maximum(P, -rect(X, Y, *g, .02))
    for q, zz in enumerate(z):
        r = np.hypot(Y, zz)
        ojo = (np.sqrt((d / a) ** 2 + (zz / b) ** 2) - 1) * np.minimum(a, b)
        cana = comun(r - (.29 - .0035 * X), np.maximum(1.25 - X, X - 10.32), .10)
        for x0, R, g in ((1.60, .20, .20), (1.93, .24, .115), (2.24, .22, .165), (2.52, .20, .10), (7.62, .20, .115), (7.84, .20, .08)):
            cana = union(cana, np.hypot(r - R, X - x0) - g, .035)       # molduras torneadas
        paleton = canto_romo(P, np.abs(zz) - .135 + .012 * np.clip(-Y, 0, 2), .035)
        F[:, :, q] = union(union(cana, ojo, .10), paleton, .07)
    return F, o, h


def llave_nueva(h=.0105):
    """La de todos los días: cabeza chata con agujero, hoja con canales y dientes."""
    X, Y, z, F, o = grilla(-1.75, 5.05, -1.42, 1.42, -.19, .19, h)
    cabeza = (((np.abs(X + .18) / 1.24) ** 2.5 + (np.abs(Y) / 1.24) ** 2.5) ** (1 / 2.5) - 1) * 1.24
    cabeza = union(cabeza, rect(X, Y, .5, 1.52, -.60, .60, .05), .22)
    P = [(1.2, .43), (4.32, .43), (4.74, .09), (4.74, -.05), (4.50, -.30)]
    for k, hondo in reversed(list(enumerate((.17, .31, .10, .27, .36, .14)))):
        c = 1.98 + .42 * k
        corte = [(c + .05 + hondo * .95, -.43), (c + .055, -.43 + hondo), (c - .055, -.43 + hondo), (c - .05 - hondo * .95, -.43)]
        if len(P) > 5 and corte[0][0] > P[-1][0]:                      # dos cortes que se pisan se juntan en una cresta
            ancho = corte[0][0] - P[-1][0]
            P[-1] = ((corte[0][0] + P[-1][0]) / 2, -.43 + ancho / 2 / .95)
            corte = corte[1:]
        P += corte
    d = union(cabeza, poligono(P + [(1.2, -.43)], X, Y), .03)
    d = comun(d, .35 - np.hypot(X + .88, Y), .02)
    for q, zz in enumerate(z):
        f = canto_romo(d, np.abs(zz) - .118, .036)
        for y0, ancho, lado in ((.13, .085, 1), (-.10, .055, 1), (.02, .10, -1)):
            canal = np.maximum(np.maximum(np.abs(Y - y0) - ancho - .35 * np.abs(lado * zz - .118), .055 - lado * zz), 1.42 - X)
            f = comun(f, -canal, .015)
        rebaje = np.maximum(np.hypot(X + .02, Y) - .80, .098 - np.abs(zz))
        F[:, :, q] = comun(f, -np.maximum(rebaje, .52 - np.hypot(X + .88, Y)), .02)
    return F, o, h


def aro(R=1.72, ancho=.105, alto=.062, n=560, m=20):
    """Aro de llavero: alambre chato que da dos vueltas."""
    t = np.linspace(0, 4 * math.pi - .10, n)
    z = (1 / (1 + np.exp(-(t - 2 * math.pi + .05) / .11)) - .5) * 2 * (alto + .003)
    a = np.linspace(0, 2 * math.pi, m, endpoint=False)
    su, sv = (np.sign(f) * np.abs(f) ** (2 / 3.2) for f in (np.cos(a), np.sin(a)))
    i = np.minimum(np.arange(n), n - 1 - np.arange(n))
    punta = np.maximum(np.where(i < 5, np.sqrt(np.maximum(0, 1 - (1 - i / 5) ** 2)), 1), .05)[:, None]
    r = R + su * ancho * punta
    V = np.stack([r * np.cos(t)[:, None], r * np.sin(t)[:, None], z[:, None] + sv * alto * punta], -1).reshape(-1, 3)
    I = np.arange(n * m).reshape(n, m); J = np.roll(I, -1, 1)
    s = np.where(np.arange(n)[:, None] < n // 2, np.sin(a), -np.sin(a)).ravel()       # > 0: del lado de la otra vuelta
    return V, np.stack([I[:-1], I[1:], J[1:], J[:-1]], -1).reshape(-1, 4), dict(canto=.10 * np.clip(-s - .2, 0, 1), hondo=.20 * np.clip(s - .45, 0, 1))


def superficie(F, o, h):
    """Malla de la superficie de nivel cero (surface nets), con cuánto sobresale o se hunde cada punto."""
    S = F < 0
    n = sum(S[i:S.shape[0] - 1 + i, j:S.shape[1] - 1 + j, k:S.shape[2] - 1 + k].astype(np.int8) for i in (0, 1) for j in (0, 1) for k in (0, 1))
    corte = (n > 0) & (n < 8)
    I = np.argwhere(corte); idx = np.full(corte.shape, -1); idx[corte] = np.arange(len(I))
    P, peso = np.zeros((len(I), 3)), np.zeros(len(I))
    for a in np.ndindex(2, 2, 2):                                      # un vértice por celda, en el promedio de los cruces
        for e in range(3):
            if a[e]:
                continue
            A, B = I + a, I + a; B[:, e] += 1
            fa, fb = F[tuple(A.T)], F[tuple(B.T)]
            m = (fa < 0) != (fb < 0)
            q = np.tile(np.array(a, float), (m.sum(), 1)); q[:, e] = fa[m] / (fa[m] - fb[m])
            P[m] += q; peso[m] += 1
    P = (P / peso[:, None] + I) * h + o
    C = []
    for e in range(3):
        u, v = (e + 1) % 3, (e + 2) % 3
        A, B = np.take(S, range(S.shape[e] - 1), e), np.take(S, range(1, S.shape[e]), e)
        c = np.argwhere(A != B)
        c = c[(c[:, u] > 0) & (c[:, v] > 0) & (c[:, u] < F.shape[u] - 1) & (c[:, v] < F.shape[v] - 1)]
        q = []
        for du, dv in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
            t = c.copy(); t[:, u] += du; t[:, v] += dv
            q.append(idx[tuple(t.T)])
        q = np.stack(q, 1); fuera = ~A[tuple(c.T)]
        q[fuera] = q[fuera][:, ::-1]
        C.append(q)
    C = np.concatenate(C)
    a, b = np.r_[C.ravel(), np.roll(C, -1, 1).ravel()], np.r_[np.roll(C, -1, 1).ravel(), C.ravel()]
    for _ in range(2):                                                 # alisado apenas
        P = .5 * P + .5 * np.stack([np.bincount(a, P[b, i], len(P)) for i in range(3)], 1) / np.bincount(a, minlength=len(P))[:, None]
    lleno = np.clip(.5 - F / h, 0, 1)
    D = np.stack([.5 - ndi.map_coordinates(ndi.gaussian_filter(lleno, r / h, truncate=3), ((P - o) / h).T, order=1) for r in (.035, .09)], 1)
    return P, C, dict(canto=np.maximum(D, 0).max(1), hondo=np.maximum(-D, 0).max(1))


# Giro y lugar de cada pieza: salió de soltarlas enganchadas sobre el papel en una simulación de contactos.
POSTURA = {
    'vieja': ((-.88363, .4663, -.04195), (-.46803, -.88207, .0538), (-.01191, .06717, .99767), (.3356, -.408, .7211)),
    'nueva': ((.64312, .71638, .27054), (-.76394, .62457, .16219), (-.05278, -.31098, .94895), (3.7973, -.6727, .8064)),
    'aro': ((.98065, -.1524, -.12284), (.10486, .93892, -.32776), (.16529, .30854, .93674), (1.9266, 1.0437, 1.0464)),
}


# ================================================================== la letra
def tramo(p, q, n=16):
    """Curva entre dos nudos (x, y, tangente x, tangente y, ¿quiebra?)."""
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    P, Q = np.array(p[:2]), np.array(q[:2])
    a, b = (2.1 * ((Q - P) * .5 if k[4] else np.array(k[2:4])) for k in (p, q))
    return (2 * t**3 - 3 * t**2 + 1) * P + (t**3 - 2 * t**2 + t) * a + (-2 * t**3 + 3 * t**2) * Q + (t**3 - t**2) * b


def garabato(rng, n):
    """n golpes de pluma ligados, como la letra encadenada de los escribanos: ganchos, arcos y lazos, ninguna letra.
    El renglón está en 0 y el ojo de la letra mide 1. Devuelve el trazo y su largo."""
    nudos = [(-.28, .04, .3, .14, 0)]
    alto, ant, x = rng.normal(1.05, .07), '', 0
    for i in range(n):
        h = alto * rng.normal(1, .10) * (1 - .38 * (i / max(n, 5)) ** 1.3)      # la mano se apura y se achata
        k = 'inewLTJP'[rng.choice(8, p=[.25, .21, .14, .17, .09, .05, .06, .03] if i else [.24, .20, .0, .0, .24, .14, .11, .07])]
        # lo que podría leerse como una sílaba se cambia por un gancho o un arco: ojos solo bien adentro de una cadena
        # larga, lazos y palos nunca al final de una corta
        if (k == ant and k in 'LTJPwe') or (ant in 'JP' and k in 'JP') or (k == 'e' and (n < 8 or i > n - 3 or ant in 'LTJP')) \
                or (ant == 'e' and k in 'LTJP') or (n < 7 and i == n - 1 and k in 'LTJPw') or (n < 4 and k in 'LT' and i):
            k = 'in'[rng.integers(2)]
        ant = k; w = rng.normal(1, .10)
        if k == 'i':
            g, largo = [(.24, h, .1, .5, 1), (.44, .02, .24, -.06)], .44
        elif k == 'n':
            g, largo = [(.10, .10, .02, .5), (.32, h * .96, .22, .02), (.40, .3 * h, .0, -.6), (.56, .01, .22, .02)], .54
        elif k == 'e':
            g, largo = [(.36, .52 * h, .22, .42), (.32, h, -.26, .02), (.18, .42 * h, 0, -.6), (.46, .0, .3, .02)], .44
        elif k == 'w':
            g, largo = [(.24, .42 * h, .2, .02), (.44, .10, .2, -.04), (.66, .34 * h, .2, .02), (.86, .06, .24, -.02)], .84
        elif k == 'L':
            a = rng.normal(2.15, .16)
            g, largo = [(.34, 1.1, .24, 1.0), (.42, a, -.2, .06), (.21, 1.3, -.03, -1.), (.20, .35, .02, -.7), (.40, .0, .26, .02)], .38
        elif k == 'T':
            a = rng.normal(1.75, .14)
            g, largo = [(.36, a, .1, .8, 1), (.31, .45, -.01, -.9), (.50, .0, .26, .02)], .48
        elif k == 'J':
            a = rng.normal(1.2, .12)
            g, largo = [(.26, .95 * h, .1, .5, 1), (.25, -.4, -.03, -1.), (.0, -a, -.28, -.02), (-.10, -.75 * a, .04, .35), (.36, -.08, .4, .36), (.58, .2, .24, .26)], .56
        else:
            a = rng.normal(1.15, .12)
            g, largo = [(.26, h, .06, .5, 1), (.18, -a, -.05, -.9, 1), (.28, .3, .08, .9), (.48, .72 * h, .2, .02), (.70, .03, .24, -.05)], .68
        nudos += [(x + q[0] * w, q[1], q[2] * w, q[3], q[4] if len(q) > 4 else 0) for q in g]
        x += largo * w; x += rng.normal(0, .025)
    if rng.random() < .35:
        nudos.append((x + .30, .16, .3, .1, 0))
    return np.concatenate([tramo(a, b) for a, b in zip(nudos, nudos[1:])] + [np.array([nudos[-1][:2]])]), x


def pagina(semilla=5):
    """El dibujo de la hoja en tres canales: tinta, doble línea de margen (la del formulario del sitio) y renglones."""
    rng = np.random.default_rng(semilla)
    S, ojo, paso, inclina = PPC * 2, .205, .82, math.tan(math.radians(29))
    im = Image.new('L', (int(W * S), int(H * S))); lapiz = ImageDraw.Draw(im)

    def trazar(P, x, y, peso):
        Q = np.c_[x + (P[:, 0] + P[:, 1] * inclina) * ojo, y - P[:, 1] * ojo]
        d = np.gradient(Q, axis=0)                                     # pluma cortada: finos al subir, gruesos al bajar
        baja = np.convolve(np.pad(np.where(d[:, 1] > 0, 1., .35), 3, mode='edge'), np.ones(7) / 7, 'valid')
        r = (.0070 + .0118 * np.abs(np.sin(np.arctan2(-d[:, 1], d[:, 0]) - math.radians(32))) * baja) * peso
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
        s = np.linspace(0, L[-1], max(2, int(L[-1] * S / 1.2)))
        for a, b, c in zip(*(np.interp(s, L, v) * S for v in (Q[:, 0], Q[:, 1], r))):
            lapiz.ellipse((a - c, b - c, a + c, b + c), fill=255)

    x0, x1, y, fila = 4.35, W - 1.35, 3.5, 0
    while y < 23.9:
        x = x0 + (1.1 if fila == 0 else 0) + rng.normal(0, .03)
        fin = x1 - rng.uniform(0, .35)
        ultimo = y > 23.0
        if ultimo:
            fin = x0 + 7.4
        pendiente, peso = rng.normal(0, .0016), 1.
        while True:
            P, largo = garabato(rng, int(rng.choice([2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14], p=[.09, .13, .10, .08, .10, .12, .11, .10, .08, .06, .03])))
            largo *= ojo
            if x + largo > fin:
                break
            peso = np.clip(peso + rng.normal(0, .05), .82, 1.18)
            trazar(P, x, y + (x - x0) * pendiente + rng.normal(0, .008), peso)
            if rng.random() < .10:
                trazar(np.array([(0, .08), (.05, -.05), (-.03, -.28)]), x + largo + .02, y, 1.1)
            x += largo + rng.normal(.235, .035)
        if ultimo:                                                     # el blanco que sobra se cierra con una raya
            lapiz.line([((x + .1) * S, (y - .07) * S), ((x1 - .1) * S, (y - .055) * S)], fill=255, width=int(.018 * S))
        y += paso; fila += 1
    T = np.asarray(im.resize((int(W * PPC), int(H * PPC)), Image.BOX), np.float32) / 255
    T = np.clip(ndi.gaussian_filter(T, .5) * 1.25, 0, 1) ** .8
    x, y = (np.arange(T.shape[1]) + .5) / PPC, (np.arange(T.shape[0]) + .5) / PPC
    raya = lambda v, c, g: np.clip((g / 2 - np.abs(v - c)) * PPC + .5, 0, 1)
    M = np.broadcast_to(raya(x, 3.34, .034) + raya(x, 3.60, .034), T.shape)
    R = sum(raya(y, c, .016) for c in np.arange(3.575, 31, paso))[:, None] * (x > 3.6)
    return np.stack([T, M, R], -1)


# ================================================================== papeles, cartón e hilo
class Pila:
    """La altura de lo que ya está sobre la mesa. Cada hoja nueva se apoya encima y copia, suavizado, lo de abajo."""
    X0, Y0, D = -22., -26., .1

    def __init__(self):
        self.z = np.zeros((441, 521))

    def altura(self, x, y):
        return ndi.map_coordinates(self.z, [(x - self.X0) / self.D, (y - self.Y0) / self.D], order=1, mode='nearest')

    def apoyar(self, x, y, paso):
        piso = self.altura(x, y) + .006
        z = np.zeros_like(piso)
        for s in (2.2, 2.2, 1.6, 1.6, 1.2, 1.2, .8, .5, .3):
            z = np.maximum(ndi.gaussian_filter(np.maximum(z, piso), s / paso, mode='nearest'), piso)
        return z, piso

    def sumar(self, P):
        P = np.stack([ndi.zoom(P[..., i], 4, order=1) for i in range(3)], -1).reshape(-1, 3)
        i, j = np.rint((P[:, 0] - self.X0) / self.D).astype(int), np.rint((P[:, 1] - self.Y0) / self.D).astype(int)
        n = np.zeros_like(self.z); np.maximum.at(n, (i, j), P[:, 2])
        self.z = np.maximum(self.z, ndi.grey_closing(n, 3))


def sobre_la_hoja(u, v):
    """De las coordenadas de la escritura (desde su centro) a las de la mesa."""
    c, s = math.cos(math.radians(GIRO)), math.sin(math.radians(GIRO))
    return LUGAR[0] + u * c - v * s, LUGAR[1] + u * s + v * c


def hoja(nombre, mats, pila, giro, donde, w=W, h=H, g=GROSOR, punta=None, onda=0., redondeo=0., paso=.2):
    """Una hoja con su grosor. punta: (distancia de la esquina al pliegue, curvatura, ángulo máximo), abajo a la derecha."""
    nx, ny = int(w / paso) + 1, int(h / paso) + 1
    u, v = np.meshgrid(np.linspace(-w / 2, w / 2, nx), np.linspace(-h / 2, h / 2, ny), indexing='ij')
    uv = np.stack([(u + w / 2) / w, (v + h / 2) / h], -1).reshape(-1, 2)
    if redondeo:
        a, b = (np.clip((np.abs(q) - l / 2 + redondeo) / redondeo, 0, 1) for q, l in ((u, w), (v, h)))
        esquina = (a > 0) & (b > 0)
        u = np.where(esquina, np.sign(u) * (w / 2 - redondeo + redondeo * a * np.sqrt(1 - b * b / 2)), u)
        v = np.where(esquina, np.sign(v) * (h / 2 - redondeo + redondeo * b * np.sqrt(1 - a * a / 2)), v)
    borde = np.minimum(w / 2 - np.abs(u), h / 2 - np.abs(v))           # los bordes nunca quedan del todo planos
    alza = onda * np.exp(-(borde / 2.6) ** 2) * (1 + np.sin(u * .55 + 1.) * np.cos(v * .41 + .4)) / 2
    if punta:                                                          # el papel se dobla sin estirarse: el ángulo crece con el recorrido
        lejos, k, tope = punta
        n = (math.cos(math.radians(-50)), math.sin(math.radians(-50)))
        s = np.maximum((u - w / 2) * n[0] + (v + h / 2) * n[1] + lejos, 0)
        t = np.linspace(0, 14, 1401); a = tope * np.tanh(k * t ** 1.7 / tope)
        avance, sube = (np.r_[0, np.cumsum((f[1:] + f[:-1]) / 2 * np.diff(t))] for f in (np.cos(a), np.sin(a)))
        q = np.interp(s, t, avance) - s
        u, v, alza = u + n[0] * q, v + n[1] * q, alza + np.interp(s, t, sube)
    c, s = math.cos(math.radians(giro)), math.sin(math.radians(giro))
    X, Y = u * c - v * s + donde[0], u * s + v * c + donde[1]
    z, piso = pila.apoyar(X, Y, paso)
    P = np.stack([X, Y, np.maximum(z + alza, piso) + g], -1)
    N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)); N /= np.linalg.norm(N, axis=-1, keepdims=True)
    Q = (P - N * g).reshape(-1, 3)
    pila.sumar(P); P = P.reshape(-1, 3)
    n = nx * ny; I = np.arange(n).reshape(nx, ny)
    cara = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4)
    b = np.r_[I[:-1, 0], I[-1, :-1], I[:0:-1, -1], I[0, :0:-1]]        # el canto lleva vértices propios: la arista queda viva
    m = len(b); j = np.arange(m) + 2 * n; k = np.roll(j, -1)
    C = np.r_[cara, cara[:, ::-1] + n, np.stack([m + j, m + k, k, j], -1)]
    return objeto(nombre, np.r_[P, Q, P[b], Q[b]], C, mats, uv=np.r_[uv, uv, uv[b], uv[b]], ranura=np.arange(len(C)) >= len(cara))


def tubo(P, r, m=9):
    """Sección redonda a lo largo de una línea, sin retorcerse."""
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    n = np.cross(T[0], (0, 0, 1.)); N = [n / np.linalg.norm(n) if np.linalg.norm(n) > 1e-6 else np.array([1., 0, 0])]
    for t in T[1:]:
        v = N[-1] - t * np.dot(N[-1], t); N.append(v / np.linalg.norm(v))
    N = np.array(N); B = np.cross(T, N)
    a = np.linspace(0, 2 * math.pi, m, endpoint=False)[None, :, None]
    V = P[:, None] + r * (np.cos(a) * N[:, None] + np.sin(a) * B[:, None])
    I = np.arange(len(P) * m).reshape(len(P), m); J = np.roll(I, -1, 1)
    return V.reshape(-1, 3), np.stack([I[:-1], J[:-1], J[1:], I[1:]], -1).reshape(-1, 4), N, B


def costura(pila, mat, r=.074, v0=1.2):
    """Tres agujeros, una puntada larga al costado del margen y el nudo sobre el agujero del medio. Hilo de dos cabos."""
    V, C = [], []

    def hilo(u, v, alto):
        x, y = sobre_la_hoja(u, v)
        P = np.stack([x, y, ndi.gaussian_filter1d(pila.altura(x, y), 3) + alto], -1)
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        s = np.linspace(0, L[-1], int(L[-1] / .025))
        P = ndi.gaussian_filter1d(np.stack([np.interp(s, L, P[:, i]) for i in range(3)], 1), 2., axis=0, mode='nearest')
        _, _, N, B = tubo(P, r)
        for fase in (0, math.pi):
            a = (2 * math.pi * s / .42 + fase)[:, None]
            v, c, _, _ = tubo(P + (N * np.cos(a) + B * np.sin(a)) * r * .5, r * .6)
            C.append(c + sum(map(len, V))); V.append(v)

    u0 = -W / 2 + 1.45
    t = np.linspace(0, 1, 240)
    entra = np.sin(np.minimum(np.minimum(t, 1 - t) / .009, 1) * math.pi / 2)
    hilo(u0 + .035 * np.sin(t * 7.) + .02 * np.sin(t * 17 + 1), v0 - 11.2 + 22.4 * t, -.14 + .20 * entra + .012 * np.sin(t * 23) ** 2)
    lazo = [(-.30, .10, .13), (-.16, .075, .13), (0, .085, .19), (.15, .07, .265), (.215, 0, .275), (.15, -.07, .265), (0, -.085, .19),
            (-.16, -.075, .13), (-.30, -.05, .10), (-.40, .0, -.06)]
    colas = ([(-1.05, 1.95, .073), (-1.13, 1.50, .073), (-1.00, .98, .075), (-.76, .56, .085), (-.48, .23, .118)],
             [(-1.60, .95, .073), (-1.42, .74, .073), (-1.12, .55, .077), (-.80, .36, .090), (-.50, .18, .118)])
    for lado, cola in zip((1, -1), colas):                             # dos lazos espejados y trabados: un nudo llano
        K = np.array(cola + lazo); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(K, axis=0), axis=1))]
        q = CubicSpline(L, K)(np.linspace(0, L[-1], 160)); q[:142, 2] = np.maximum(q[:142, 2], .073)
        hilo(u0 + lado * q[:, 0], v0 + lado * q[:, 1], q[:, 2])
    objeto('costura', np.concatenate(V), np.concatenate(C), mat)


# ================================================================== materiales
class Nodos:
    """Atajo para escribir materiales de nodos como cuentas."""

    def __init__(s, nombre):
        s.m = bpy.data.materials.new(nombre); s.m.use_nodes = True
        s.nt = s.m.node_tree; s.nt.nodes.clear()
        s.sale = s.nt.nodes.new('ShaderNodeOutputMaterial')
        s.co = s('TexCoord').outputs['Object']

    def enchufar(s, e, v):
        if isinstance(v, bpy.types.NodeSocket):
            s.nt.links.new(v, e)
        else:
            e.default_value = (*v, 1) if e.type == 'RGBA' else v

    def __call__(s, tipo, ent=None, **props):
        n = s.nt.nodes.new('ShaderNode' + tipo)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (ent or {}).items():
            s.enchufar(n.inputs[k], v)
        return n

    def ruido(s, esc, det=3., rug=.55, vec=None):
        return s('TexNoise', {'Vector': vec or s.co, 'Scale': esc, 'Detail': det, 'Roughness': rug}).outputs[0]

    def rango(s, v, a, b, c=0., d=1., suave=False):
        return s('MapRange', {'Value': v, 'From Min': a, 'From Max': b, 'To Min': c, 'To Max': d}, interpolation_type='SMOOTHSTEP' if suave else 'LINEAR').outputs[0]

    def cuenta(s, op, a, b):
        return s('Math', {0: a, 1: b}, operation=op).outputs[0]

    def mas(s, a, b):
        return s.cuenta('ADD', a, b)

    def veces(s, a, b):
        return s.cuenta('MULTIPLY', a, b)

    def mezcla(s, f, a, b, modo='MIX'):
        n = s('Mix', data_type='RGBA', blend_type=modo)
        for i, v in ((0, f), (6, a), (7, b)):
            s.enchufar(n.inputs[i], v)
        return n.outputs[2]

    def relieve(s, alto):
        return s('Bump', {'Height': alto, 'Distance': 1., 'Strength': 1.}).outputs[0]

    def fin(s, bsdf):
        s.nt.links.new(bsdf.outputs[0], s.sale.inputs[0])
        return s.m


def m_papel(nombre, color, dibujo=None):
    """Papel de trapo: tono apenas nublado y un fieltro que aparece con la luz rasante."""
    n = Nodos(nombre)
    c = n.mezcla(n.rango(n.ruido(.16, 3.), .35, .7), color, tuple(a * b for a, b in zip(color, (.955, .925, .87))))
    c = n.mezcla(n.rango(n.ruido(9., 4., .7), .3, .75, 0, .10), c, (.45, .36, .24), 'MULTIPLY')
    if dibujo:
        t = n('TexImage', {'Vector': n('UVMap', uv_map='uv').outputs[0]}, image=dibujo, interpolation='Cubic', extension='CLIP')
        tinta, margen, renglon = n('SeparateColor', {'Color': t.outputs[0]}).outputs[:3]
        c = n.mezcla(n.veces(renglon, .30), c, lin(RENGLON))
        c = n.mezcla(n.veces(margen, .72), c, lin(MARGEN))
        c = n.mezcla(n.veces(tinta, n.rango(n.ruido(2.6, 3.), .3, .7, .90, 1.)), c, lin(TINTA))
    fieltro = n.mas(n.veces(n.ruido(9., 3., .62), .0165), n.veces(n.ruido(2.7, 2., .5), .028))
    fibra = n.ruido(5., 2., .6, n('Mapping', {'Vector': n.co, 'Scale': (1., 5., 1.)}).outputs[0])
    d = n('BsdfDiffuse', {'Color': c, 'Roughness': .6, 'Normal': n.relieve(n.mas(fieltro, n.veces(fibra, .004)))})
    pasa = n('BsdfTranslucent', {'Color': n.mezcla(1., c, (1., .86, .66), 'MULTIPLY')})
    return n.fin(n('MixShader', {0: .12, 1: d.outputs[0], 2: pasa.outputs[0]}))


def m_cartulina(color):
    n = Nodos('cartulina'); f = n.ruido(7., 4., .7)
    c = n.mezcla(n.rango(f, .3, .75, 0, .30), color, por(color, .72))
    c = n.mezcla(n.rango(n.ruido(.2, 2.), .3, .7, 0, .22), c, por(color, 1.25))
    b = n.relieve(n.mas(n.veces(n.ruido(16., 3., .6), .006), n.veces(f, .006)))
    return n.fin(n('BsdfPrincipled', {'Base Color': c, 'Roughness': .82, 'Specular IOR Level': .18, 'Normal': b}))


def m_mesa(color):
    n = Nodos('mesa'); f = n.ruido(11., 4., .7); m = n.ruido(.9, 4., .6)
    c = n.mezcla(n.rango(n.ruido(.05, 3.), .3, .7), color, por(color, .84))
    c = n.mezcla(n.rango(m, .3, .7, 0, .16), c, por(color, 1.35))
    c = n.mezcla(n.rango(f, .55, .8, 0, .22), c, por(color, 2.))
    b = n.relieve(n.mas(n.veces(f, .013), n.veces(n.ruido(2.4, 3., .6), .020)))
    return n.fin(n('BsdfPrincipled', {'Base Color': c, 'Roughness': n.rango(m, .3, .7, .62, .74), 'Specular IOR Level': .16, 'Normal': b}))


def m_hilo(color):
    n = Nodos('hilo')
    c = n.mezcla(n.rango(n.ruido(22., 3., .7), .3, .7), color, por(color, .62))
    return n.fin(n('BsdfPrincipled', {'Base Color': c, 'Roughness': .9, 'Specular IOR Level': .1, 'Sheen Weight': .3}))


def m_bronce(nombre, claro, oscuro, patina, rug, vejez):
    """Metal con años: los cantos se pulen, los rincones juntan pátina y las caras se rayan en el bolsillo."""
    n = Nodos(nombre)
    canto, hondo = (n('Attribute', attribute_name=k).outputs['Fac'] for k in ('canto', 'hondo'))
    b = n.ruido(6., 4., .65)
    pulido = n.veces(n.rango(canto, .02, .20, suave=True), n.rango(b, .25, .6, .35, 1.))
    c = n.mezcla(n.rango(n.ruido(1.3, 5., .62), .32, .68), claro, oscuro)
    c = n.mezcla(pulido, c, por(claro, 1.32))
    rayas = 0.
    for i, (giro, fino) in enumerate(((.35, 21.), (1.5, 27.), (2.55, 17.))):
        v = n('Mapping', {'Vector': n.co, 'Rotation': (0., 0., giro), 'Scale': (.55, fino, fino), 'Location': (i * 7.1, i * 3.3, 0.)}).outputs[0]
        zona = n.rango(n.ruido(1.7 + i * .5, 2.), .46, .62, suave=True)
        rayas = n.cuenta('MAXIMUM', rayas, n.veces(n.rango(n.ruido(1., 1., .5, v), .585, .67, suave=True), zona))
    c = n.mezcla(n.veces(rayas, .6), c, por(claro, 1.6))
    r = n.mas(n.mas(n.rango(b, .3, .7, *rug), n.veces(pulido, -.07)), n.veces(rayas, -.06))
    picado = n.rango(n.ruido(9., 2., .5), .62, .74, suave=True)
    alto = n.mas(n.veces(n.ruido(38., 3., .6), .0012), n.veces(b, .0045))
    normal = n.relieve(n.cuenta('SUBTRACT', alto, n.mas(n.veces(rayas, .0009), n.veces(picado, .0035 * vejez))))
    sucio = n.veces(n.rango(hondo, .015, .17, suave=True), n.rango(b, .2, .7, .7, 1.))
    mancha = n.veces(n.rango(n.ruido(2.3, 6., .7), .54, .70, suave=True), .42 * vejez)
    metal = n('BsdfPrincipled', {'Base Color': c, 'Metallic': 1., 'Roughness': r, 'Normal': normal})
    mugre = n('BsdfPrincipled', {'Base Color': patina, 'Metallic': .25, 'Roughness': .78, 'Specular IOR Level': .25, 'Normal': normal})
    return n.fin(n('MixShader', {0: n.cuenta('MINIMUM', n.mas(sucio, mancha), .92), 1: metal.outputs[0], 2: mugre.outputs[0]}))


# ================================================================== escena
def poner(datos, nombre):
    o = bpy.data.objects.new(nombre, datos)
    bpy.context.scene.collection.objects.link(o)
    return o


def objeto(nombre, P, C, mats, uv=None, ranura=None, datos=None, suave=True):
    me = bpy.data.meshes.new(nombre)
    P, C = np.asarray(P, np.float32), np.asarray(C, np.int32)
    me.vertices.add(len(P)); me.vertices.foreach_set('co', P.ravel())
    me.loops.add(C.size); me.loops.foreach_set('vertex_index', C.ravel())
    me.polygons.add(len(C)); me.polygons.foreach_set('loop_start', np.arange(len(C), dtype=np.int32) * 4)
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.full(len(C), suave))
    if ranura is not None:
        me.polygons.foreach_set('material_index', ranura.astype(np.int32))
    if uv is not None:
        me.uv_layers.new(name='uv').data.foreach_set('uv', uv.astype(np.float32)[C.ravel()].ravel())
    for k, v in (datos or {}).items():
        me.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', v.astype(np.float32))
    for m in mats if isinstance(mats, tuple) else (mats,):
        me.materials.append(m)
    return poner(me, nombre)


def imagen(nombre, A):
    im = bpy.data.images.new(nombre, A.shape[1], A.shape[0])
    im.colorspace_settings.name = 'Non-Color'
    B = np.ones((*A.shape[:2], 4), np.float32); B[..., :3] = A[::-1]
    im.pixels.foreach_set(B.ravel()); im.update()
    return im


def armar():
    """La carpeta con sus folios, la escritura cosida, las llaves y la mesa."""
    limpio = m_papel('folio', lin(FOLIO)); viejo = m_papel('folio viejo', lin(FOLIO_VIEJO))
    escritura = m_papel('escritura', lin(CREMA), imagen('pagina', pagina())); tapa = m_cartulina(lin(CARTULINA))
    pila = Pila(); en = sobre_la_hoja
    # de abajo hacia arriba: carpeta, dos folios sueltos y tres cosidos; el de arriba es la escritura
    x, y = en(-.25, -.1)
    carton = dict(w=24.2, h=36.2, g=.055, redondeo=.7, paso=.25)
    hoja('contratapa', tapa, pila, GIRO - 3.6, (x + .12, y - .06), **carton)
    hoja('tapa', tapa, pila, GIRO - 4.0, (x, y), onda=.03, **carton)
    hoja('suelto 1', viejo, pila, GIRO + 1.6, en(.2, .5), onda=.03)
    hoja('suelto 2', limpio, pila, GIRO - 1.6, en(.1, -.25), onda=.02)
    hoja('cosido 1', limpio, pila, GIRO, en(.16, -.064), punta=(9.5, .0035, .16), onda=.015)
    hoja('cosido 2', limpio, pila, GIRO, en(.08, -.032), punta=(9.5, .0095, .40), onda=.015)
    hoja('escritura', (escritura, limpio), pila, GIRO, en(0., 0.), punta=(9.5, .019, .80), onda=.04)
    costura(pila, m_hilo(lin(HILO)))

    bronce = m_bronce('bronce', lin('#a9793f'), lin('#7d5830'), lin('#2f2a1e'), (.34, .52), 1.)
    laton = m_bronce('laton', lin('#c39a5c'), lin('#a47c44'), lin('#4a3d28'), (.30, .46), .55)
    llaves, aire = [], []
    for nombre, forma, mat in (('vieja', superficie(*llave_vieja()), bronce), ('nueva', superficie(*llave_nueva()), laton), ('aro', aro(), laton)):
        o = objeto(nombre, forma[0], forma[1], mat, datos=forma[2])
        *giro, lugar = POSTURA[nombre]
        o.matrix_world = Matrix.LocRotScale(Vector(lugar), Matrix(giro), None)
        P = forma[0] @ np.array(giro).T + lugar
        llaves.append(o); aire.append((P[:, 2] - pila.altura(P[:, 0], P[:, 1])).min())
    for o in llaves:                                                   # el papel cede una décima de milímetro bajo el peso
        o.location.z -= min(aire) + .012
    R = 220
    objeto('mesa', [(-R, -R, 0), (R, -R, 0), (R, R, 0), (-R, R, 0)], [(0, 1, 2, 3)], m_mesa(lin(MESA)), suave=False)


def sol(az, elev, energia, color, angulo):
    l = bpy.data.lights.new('sol', 'SUN'); l.energy, l.color, l.angle = energia, color, math.radians(angulo)
    o = poner(l, 'sol'); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = direccion(az, elev).to_track_quat('Z', 'Y')


def ventana(az, elev, lejos=70., vidrio=(-24, 34, -21, 14), barras=((-40, 40, -5.4, -3.8), (8.6, 11.2, -22, 14))):
    """El sol entra por una ventana: todo tapado menos el vidrio, cruzado por sus barras. Solo se ve la sombra.
    Los rectángulos se dan por dónde caen sobre la mesa: (a lo largo de la luz, a través), en centímetros."""
    d = direccion(az, elev); largo = Vector((d.x, d.y, 0)).normalized(); lado = Vector((-largo.y, largo.x, 0))
    arriba = d.cross(lado).normalized(); arriba *= math.copysign(1, arriba.z)
    a0, a1, b0, b1 = vidrio; G = 260
    V = []
    for p0, p1, q0, q1 in ((-G, a0, -G, G), (a1, G, -G, G), (a0, a1, -G, b0), (a0, a1, b1, G)) + barras:
        V += [d * lejos + lado * q - arriba * p * math.sin(math.radians(elev)) for p, q in ((p0, q0), (p1, q0), (p1, q1), (p0, q1))]
    n = Nodos('negro')
    o = objeto('ventana', [tuple(v) for v in V], np.arange(len(V)).reshape(-1, 4), n.fin(n('BsdfDiffuse', {'Color': (0., 0., 0.)})), suave=False)
    o.visible_camera = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False


def ambiente(relleno, reflejos):
    """Relleno frío y parejo. El metal, además, refleja la caja de luz del estudio y el cielo raso: (dirección, ancho, color)."""
    w = bpy.data.worlds.new('ambiente'); bpy.context.scene.world = w; w.use_nodes = True
    nt = w.node_tree; nt.nodes.clear(); N = lambda t: nt.nodes.new('ShaderNode' + t); une = nt.links.new
    co, rayo, mezcla, sale = N('TexCoord'), N('LightPath'), N('MixShader'), N('OutputWorld')
    difuso, brillo = N('Background'), N('Background')
    difuso.inputs[0].default_value = (*relleno, 1)
    suma = None
    for dire, ancho, color in reflejos + [((0, 0, 1), None, relleno)]:
        v = N('VectorMath'); v.operation = 'SCALE'; v.inputs[0].default_value = color
        if ancho:
            p = N('VectorMath'); p.operation = 'DOT_PRODUCT'; une(co.outputs['Generated'], p.inputs[0]); p.inputs[1].default_value = dire
            r = N('MapRange'); r.interpolation_type = 'SMOOTHERSTEP'; une(p.outputs['Value'], r.inputs[0])
            r.inputs[1].default_value, r.inputs[2].default_value = math.cos(math.radians(ancho)), math.cos(math.radians(ancho * .35))
            une(r.outputs[0], v.inputs['Scale'])
        else:
            v.inputs['Scale'].default_value = 1
        if suma:
            a = N('VectorMath'); a.operation = 'ADD'; une(suma, a.inputs[0]); une(v.outputs[0], a.inputs[1]); suma = a.outputs[0]
        else:
            suma = v.outputs[0]
    une(suma, brillo.inputs[0])
    une(rayo.outputs['Is Glossy Ray'], mezcla.inputs[0]); une(difuso.outputs[0], mezcla.inputs[1]); une(brillo.outputs[0], mezcla.inputs[2])
    une(mezcla.outputs[0], sale.inputs[0])


def camara(ancho, elev=57, lejos=95, alto=36.5, blanco=(.4, -.5, .3), foco=(1, 0, .6), f=9.):
    """Desde arriba, en leve picado, con un teleobjetivo corto. El alto del cuadro se mide en centímetros, a la altura del blanco."""
    s = bpy.context.scene
    c = bpy.data.cameras.new('camara'); o = poner(c, 'camara'); s.camera = o
    T = Vector(blanco); o.location = T + direccion(-90, elev) * lejos
    eje = (T - o.location).normalized()
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = eje.to_track_quat('-Z', 'Y')
    c.sensor_fit, c.sensor_height, c.lens, c.clip_end = 'VERTICAL', 30, 30 * lejos / alto, 2000
    c.dof.use_dof = True; c.dof.aperture_blades = 9
    c.dof.aperture_fstop = f / 100                                     # Blender piensa en metros y acá se trabaja en centímetros
    c.dof.focus_distance = (Vector(foco) - o.location).dot(eje)
    s.render.resolution_x, s.render.resolution_y = ancho, ancho * 5 // 4


# ================================================================== toma y revelado
def tomar(muestras, semilla):
    """Devuelve la luz lineal, ya sin ruido."""
    s = bpy.context.scene; c = s.cycles
    c.samples, c.seed, c.use_adaptive_sampling = muestras, semilla, False
    c.use_denoising, c.denoiser = True, 'OPENIMAGEDENOISE'
    c.denoising_input_passes, c.denoising_prefilter = 'RGB_ALBEDO_NORMAL', 'ACCURATE'
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces = 7, 5, 4, 4
    c.sample_clamp_indirect = 6
    c.caustics_reflective = c.caustics_refractive = False
    c.pixel_filter_type, c.filter_width = 'BLACKMAN_HARRIS', 1.4
    s.view_settings.view_transform = 'Raw'
    s.render.image_settings.file_format, s.render.image_settings.color_depth = 'OPEN_EXR', '16'
    with tempfile.TemporaryDirectory() as d:
        s.render.filepath = os.path.join(d, 'luz.exr')
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(s.render.filepath); im.colorspace_settings.name = 'Non-Color'
        a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a)
        a = a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3].astype(np.float64)
        bpy.data.images.remove(im)
    return a


def agx(c):
    """La misma curva de revelado que usa el visor de la maqueta (assets/js/visor.js)."""
    M = np.array([[.842479062253094, .0784335999999992, .0792237451477643],
                  [.0423282422610123, .878468636469772, .0791661274605434],
                  [.0423756549057051, .0784336, .879142973793104]])
    N = np.array([[1.19687900512017, -.0980208811401368, -.0990297440797205],
                  [-.0528968517574562, 1.15190312990417, -.0989611768448433],
                  [-.0529716355144438, -.0980434501171241, 1.15107367264116]])
    c = np.clip((np.log2(np.maximum(c @ M.T, 1e-6)) + 12.47393) / 16.5, 0, 1)
    d = c * c; e = d * d
    return np.clip((15.5 * e * d - 40.14 * e * c + 31.96 * e - 6.868 * d * c + .4298 * d + .1191 * c - .00232) @ N.T, 0, 1)


def revelar(L, resplandor=.35, esquinas=.30, grano=.016):
    """AgX, un resplandor mínimo en las luces, las esquinas apenas más oscuras y grano de película."""
    h, w = L.shape[:2]
    c = agx(L)
    b = np.maximum(c - .62, 0) / .38 * c
    b = sum(ndi.gaussian_filter(b, (s * w, s * w, 0)) for s in (.004, .012, .03)) / 3
    c = 1 - (1 - c) * (1 - b * resplandor)
    y, x = np.mgrid[0:h, 0:w]
    r = np.hypot((x + .5) / w - .5, ((y + .5) / h - .5) * h / w) * 2 * w / max(w, h)
    t = np.clip((r - .35) / .9, 0, 1)
    c *= (1 - esquinas * t * t * (3 - 2 * t))[..., None]
    g = ndi.gaussian_filter(np.random.default_rng(1).normal(0, 1, (h, w)), .55)
    c += (g / g.std() * grano / 2 * min(1, w / 1600) ** .5)[..., None]
    return Image.fromarray((np.clip(c, 0, 1) * 255 + .5).astype(np.uint8))


def guardar(foto, salida=None):
    if salida:
        foto.save(salida)
        return
    foto.save(os.path.join(IMG, 'escritura.webp'), quality=80, method=6)
    foto.save(os.path.join(IMG, 'escritura.avif'), quality=62, speed=3)
    foto.resize((900, 1125), Image.LANCZOS).save(os.path.join(IMG, 'escritura-900.avif'), quality=62, speed=3)


def principal(salida=None, ancho=1600, muestras=256):
    t = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    s.render.threads_mode, s.render.threads = 'FIXED', int(os.environ.get('HILOS', os.cpu_count()))
    armar()
    sol(**SOL); ventana(SOL['az'], SOL['elev'])
    ambiente(RELLENO, [(direccion(168, 38), 46, (1.5, .82, .44)), (direccion(20, 55), 60, (.16, .20, .23)), ((0, 0, 1), 50, (.22, .25, .26))])
    camara(ancho)
    print('armado en %.0f s' % (time.time() - t), flush=True)
    tandas = max(1, round(muestras / 64)); L = 0
    for k in range(tandas):                                            # el promedio de varias tandas limpias cuida mejor la textura
        L = L + tomar(math.ceil(muestras / tandas), k)
        print('tanda %d de %d, %.0f s' % (k + 1, tandas, time.time() - t), flush=True)
    guardar(revelar(L / tandas), salida)


if __name__ == '__main__':
    a = sys.argv[1:]
    principal(*a[:1], *map(int, a[1:3]))
