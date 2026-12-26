"""
Biblioteca mínima de geometría para la maqueta.

Hay dos clases de pieza:

  L  grillas (superficies grandes o largas). La luz se guarda en un mapa: cada
     grilla es un rectángulo del atlas, así que no hay costuras ni estiramientos.
  V  piezas chicas (barrotes, balaústres, hojas, marcos). La luz se guarda
     en cada vértice.

Unidades: metros reales. Z hacia arriba. La vereda está en z = 0.
"""
import math
from contextlib import contextmanager

import numpy as np


def v3(x, y, z):
    return np.array([x, y, z], float)


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v) + 1e-12)


class Frente:
    """Sistema local de un frente recto: a (a lo largo), z (alto), d (hacia afuera)."""

    def __init__(self, o, fin):
        self.o = np.asarray(o, float)
        fin = np.asarray(fin, float)
        self.L = float(np.linalg.norm(fin - self.o))
        self.t = (fin - self.o) / self.L
        self.n = np.array([self.t[1], -self.t[0]])

    def P(self, a, z, d=0.0):
        a, z, d = np.broadcast_arrays(np.asarray(a, float), np.asarray(z, float), np.asarray(d, float))
        x = self.o[0] + a * self.t[0] + d * self.n[0]
        y = self.o[1] + a * self.t[1] + d * self.n[1]
        return np.stack([x, y, z], -1)

    def div(self, a0, a1):
        return np.array([a0, a1], float)


class Tambor:
    """Frente curvo: a es longitud de arco sobre el radio R, medida desde 'ang0'."""

    def __init__(self, c, R, ang0, paso=0.42):
        self.c = np.asarray(c, float)
        self.R = R
        self.ang0 = ang0
        self.paso = paso
        self.L = 2 * math.pi * R

    def P(self, a, z, d=0.0):
        a, z, d = np.broadcast_arrays(np.asarray(a, float), np.asarray(z, float), np.asarray(d, float))
        th = self.ang0 + a / self.R
        r = self.R + d
        return np.stack([self.c[0] + r * np.cos(th), self.c[1] + r * np.sin(th), z], -1)

    def div(self, a0, a1):
        n = max(1, int(math.ceil(abs(a1 - a0) / self.paso)))
        return np.linspace(a0, a1, n + 1)


class Geo:
    def __init__(self, semilla=7):
        self.L = []
        self.V = []
        self.vidrios = []
        self.focos = []      # luces reales (sólo para calcular)
        self.vanos = {}      # id -> centro del vano
        self.rng = np.random.default_rng(semilla)
        self.grupos, self.grupo = [None], 0             # lo que en el sitio se mueve: persianas, postigos y gente

    @contextmanager
    def aparte(self, semilla=41):
        """Lo que se arma acá adentro usa su propio azar: así una pieza nueva no le cambia el tono a todas las que siguen."""
        r, self.rng = self.rng, np.random.default_rng(semilla)
        yield
        self.rng = r

    # ------------------------------------------------------------------ L
    def grilla(self, P, mat, bay=0, dens=1.0, suave=False, tono=None):
        """P[i][j]: i = a lo largo (u), j = de abajo hacia arriba (v). Normal = du x dv."""
        P = np.asarray(P, float)
        if tono is None:
            tono = float(self.rng.normal(0, 0.011))
        self.L.append(dict(P=P, mat=mat, bay=bay, dens=dens, suave=suave, tono=tono, grupo=self.grupo))

    def cuad(self, fr, a0, a1, z0, z1, d, mat, bay=0, dens=1.0):
        if a1 - a0 < 1e-4 or z1 - z0 < 1e-4:
            return
        A = fr.div(a0, a1)
        P = fr.P(A[:, None], np.array([z0, z1])[None, :], d)
        self.grilla(P, mat, bay, dens, suave=len(A) > 2)

    def cuad4(self, p00, p10, p11, p01, mat, bay=0, dens=1.0):
        self.grilla(np.array([[p00, p01], [p10, p11]]), mat, bay, dens)

    def extr(self, fr, a0, a1, perfil, mat, bay=0, dens=1.0, tapas=(False, False), suave=False, inglete=(0, 0)):
        """Extruye un perfil [(d, z)...] (de abajo hacia arriba) entre a0 y a1.
        inglete: tangente del medio ángulo en cada punta (para doblar la esquina)."""
        pr = np.asarray(perfil, float)
        A = fr.div(a0, a1)
        AA = np.repeat(A[:, None], len(pr), 1)
        AA[0] -= pr[:, 0] * inglete[0]
        AA[-1] += pr[:, 0] * inglete[1]
        P = fr.P(AA, pr[None, :, 1], pr[None, :, 0])
        self.grilla(P, mat, bay, dens, suave=suave)
        for lado, tapa in zip((0, 1), tapas):
            if tapa:
                a = a0 if lado == 0 else a1
                self.poligono([fr.P(a, z, d) for d, z in pr], mat, bay, invertir=(lado == 1))

    def barrido(self, puntos, perfil, mat, bay=0, dens=1.0, cerrado=False, suave=False, bays=None):
        """Perfil [(d, z)] que recorre una poligonal en planta con ingletes.
        El exterior queda a la derecha del recorrido (igual que Frente)."""
        pts = [np.asarray(p, float) for p in puntos]
        n = len(pts)
        ns = n if cerrado else n - 1
        normales = []
        for i in range(ns):
            t = unit(pts[(i + 1) % n] - pts[i])
            normales.append(np.array([t[1], -t[0]]))
        ing = []
        for i in range(n):
            if cerrado:
                n1, n2 = normales[i - 1], normales[i]
            else:
                n1 = normales[i - 1] if i > 0 else normales[0]
                n2 = normales[i] if i < ns else normales[-1]
            ing.append((n1 + n2) / (1 + float(n1 @ n2)))
        pr = np.asarray(perfil, float)
        for i in range(ns):
            a, b = i, (i + 1) % n
            P = np.zeros((2, len(pr), 3))
            for k, m in enumerate((a, b)):
                P[k, :, 0] = pts[m][0] + ing[m][0] * pr[:, 0]
                P[k, :, 1] = pts[m][1] + ing[m][1] * pr[:, 0]
                P[k, :, 2] = pr[:, 1]
            self.grilla(P, mat, bay if bays is None else bays[i], dens, suave=suave)
        return ing

    def caja(self, fr, a0, a1, z0, z1, d0, d1, mat, bay=0, dens=1.0, caras='fiabs'):
        """Caja en coordenadas del frente. caras: f frente, i izquierda, d derecha, a arriba, b abajo."""
        A = fr.div(a0, a1)
        if 'f' in caras:
            self.cuad(fr, a0, a1, z0, z1, d1, mat, bay, dens)
        if 'i' in caras or 'l' in caras:
            self.cuad4(fr.P(a0, z0, d0), fr.P(a0, z0, d1), fr.P(a0, z1, d1), fr.P(a0, z1, d0), mat, bay, dens)
        if 's' in caras or 'l' in caras:
            self.cuad4(fr.P(a1, z0, d1), fr.P(a1, z0, d0), fr.P(a1, z1, d0), fr.P(a1, z1, d1), mat, bay, dens)
        if 'a' in caras:
            P = fr.P(A[:, None], z1, np.array([d1, d0])[None, :])
            self.grilla(P, mat, bay, dens)
        if 'b' in caras:
            P = fr.P(A[:, None], z0, np.array([d0, d1])[None, :])
            self.grilla(P, mat, bay, dens)

    # ------------------------------------------------------------------ V
    def mueve(self, **dato):
        """Lo que se dibuje de acá en más se mueve junto; sin datos, vuelve a quedar fijo."""
        if dato:
            self.grupos.append(dato)
        self.grupo = len(self.grupos) - 1 if dato else 0

    def pieza(self, v, f, mat, bay=0, suave=False, tono=None):
        if tono is None:
            tono = float(self.rng.normal(0, 0.011))
        self.V.append(dict(v=np.asarray(v, float), f=f, mat=mat, bay=bay, suave=suave, tono=tono, grupo=self.grupo))

    def poligono(self, pts, mat, bay=0, invertir=False):
        """Polígono plano simple (triangulado por orejas)."""
        pts = [np.asarray(p, float) for p in pts]
        if invertir:
            pts = pts[::-1]
        tri = orejas(pts)
        self.pieza(pts, tri, mat, bay)

    def barra(self, p0, p1, ancho, alto, mat, bay=0, arriba=(0, 0, 1), tapas=False, cortes=1):
        """Barra de sección rectangular entre dos puntos."""
        p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
        t = unit(p1 - p0)
        up = np.asarray(arriba, float)
        if abs(t @ unit(up)) > 0.98:
            up = np.array([t[1], -t[0], 0.0]) if abs(t[2]) < 0.98 else np.array([0, 1.0, 0])
        l = unit(np.cross(up, t))
        u = np.cross(t, l)
        esq = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        v, f = [], []
        for c in range(cortes + 1):
            p = p0 + (p1 - p0) * c / cortes
            for x, y in esq:
                v.append(p + l * x * ancho / 2 + u * y * alto / 2)
        for c in range(cortes):
            b = c * 4
            for k in range(4):
                k2 = (k + 1) % 4
                f.append((b + k, b + k2, b + 4 + k2, b + 4 + k))
        if tapas:
            f.append((3, 2, 1, 0))
            b = cortes * 4
            f.append((b, b + 1, b + 2, b + 3))
        self.pieza(v, f, mat, bay)

    def cajita(self, fr, a0, a1, z0, z1, d0, d1, mat, bay=0, caras='fisab'):
        """Caja chica, iluminada por vértice."""
        v, f = [], []

        def cara(pts):
            b = len(v)
            v.extend(pts)
            f.append((b, b + 1, b + 2, b + 3))

        if 'f' in caras:
            cara([fr.P(a0, z0, d1), fr.P(a1, z0, d1), fr.P(a1, z1, d1), fr.P(a0, z1, d1)])
        if 'i' in caras:
            cara([fr.P(a0, z0, d0), fr.P(a0, z0, d1), fr.P(a0, z1, d1), fr.P(a0, z1, d0)])
        if 's' in caras:
            cara([fr.P(a1, z0, d1), fr.P(a1, z0, d0), fr.P(a1, z1, d0), fr.P(a1, z1, d1)])
        if 'a' in caras:
            cara([fr.P(a0, z1, d1), fr.P(a1, z1, d1), fr.P(a1, z1, d0), fr.P(a0, z1, d0)])
        if 'b' in caras:
            cara([fr.P(a0, z0, d0), fr.P(a1, z0, d0), fr.P(a1, z0, d1), fr.P(a0, z0, d1)])
        self.pieza(v, f, mat, bay)

    def tubo(self, pts, r, mat, bay=0, lados=6, cerrado=False, suave=True):
        pts = [np.asarray(p, float) for p in pts]
        n = len(pts)
        rr = r if hasattr(r, '__len__') else [r] * n
        ref = np.array([0.31, 0.17, 0.93])
        v, f = [], []
        for i, p in enumerate(pts):
            if cerrado:
                t = unit(pts[(i + 1) % n] - pts[i - 1])
            else:
                t = unit(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)])
            a = unit(np.cross(t, ref))
            b = np.cross(t, a)
            for k in range(lados):
                th = 2 * math.pi * k / lados
                v.append(p + rr[i] * (math.cos(th) * a + math.sin(th) * b))
        seg = n if cerrado else n - 1
        for i in range(seg):
            i2 = (i + 1) % n
            for k in range(lados):
                k2 = (k + 1) % lados
                f.append((i * lados + k, i * lados + k2, i2 * lados + k2, i2 * lados + k))
        self.pieza(v, f, mat, bay, suave=suave)

    def torno(self, c, perfil, mat, bay=0, lados=8, suave=True, giro=0.0):
        """Pieza torneada: perfil [(r, z)] de abajo hacia arriba, centrada en c (x, y)."""
        v, f = [], []
        m = len(perfil)
        for r, z in perfil:
            for k in range(lados):
                th = giro + 2 * math.pi * k / lados
                v.append(v3(c[0] + r * math.cos(th), c[1] + r * math.sin(th), z))
        for i in range(m - 1):
            for k in range(lados):
                k2 = (k + 1) % lados
                f.append((i * lados + k, i * lados + k2, (i + 1) * lados + k2, (i + 1) * lados + k))
        self.pieza(v, f, mat, bay, suave=suave)

    def prisma(self, fr, contorno, a0, a1, mat, bay=0):
        """Contorno en (d, z), antihorario visto desde la derecha; se extruye en a."""
        n = len(contorno)
        v, f = [], []
        for (d, z), (d2, z2) in zip(contorno, contorno[1:] + contorno[:1]):
            b = len(v)
            v += [fr.P(a0, z, d), fr.P(a1, z, d), fr.P(a1, z2, d2), fr.P(a0, z2, d2)]
            f.append((b, b + 1, b + 2, b + 3))
        izq = [fr.P(a0, z, d) for d, z in contorno]
        der = [fr.P(a1, z, d) for d, z in contorno]
        for pts, inv in ((izq, False), (der, True)):
            q = pts[::-1] if inv else pts
            b = len(v)
            v += q
            f += [tuple(b + i for i in t) for t in orejas(q)]
        self.pieza(v, f, mat, bay)

    def resalto(self, fr, a0, a1, d0, d1, perfil, mat, bay=0):
        """Moldura que da la vuelta a un bloque adosado al muro (costado, frente, costado).
        perfil: [(vuelo, z)] de abajo hacia arriba, medido desde las caras del bloque."""
        v, f = [], []
        vuelta = lambda s, z: [fr.P(a0 - s, z, d0), fr.P(a0 - s, z, d1 + s), fr.P(a1 + s, z, d1 + s), fr.P(a1 + s, z, d0)]
        for abajo, arriba in zip(perfil[:-1], perfil[1:]):
            p, q = vuelta(*abajo), vuelta(*arriba)
            for k in range(3):
                b = len(v)
                v += [p[k], p[k + 1], q[k + 1], q[k]]
                f.append((b, b + 1, b + 2, b + 3))
        self.pieza(v, f, mat, bay)

    def placa(self, fr, contorno, d0, d1, mat, bay=0, dorso=False):
        """Contorno en (a, z) antihorario visto de frente; espesor d0..d1."""
        v, f = [], []
        fre = [fr.P(a, z, d1) for a, z in contorno]
        v += fre
        f += orejas(fre)
        if dorso:
            b = len(v)
            q = [fr.P(a, z, d0) for a, z in contorno][::-1]
            v += q
            f += [tuple(b + i for i in t) for t in orejas(q)]
        for (a, z), (a2, z2) in zip(contorno, contorno[1:] + contorno[:1]):
            b = len(v)
            v += [fr.P(a, z, d0), fr.P(a2, z2, d0), fr.P(a2, z2, d1), fr.P(a, z, d1)]
            f.append((b, b + 1, b + 2, b + 3))
        self.pieza(v, f, mat, bay)


def orejas(pts):
    """Triangulación por orejas de un polígono plano 3D."""
    n = len(pts)
    if n == 3:
        return [(0, 1, 2)]
    P = np.array(pts)
    nor = np.zeros(3)
    for i in range(n):
        nor += np.cross(P[i], P[(i + 1) % n])
    nor = unit(nor)
    ax = unit(P[1] - P[0]) if np.linalg.norm(P[1] - P[0]) > 1e-9 else unit(P[2] - P[0])
    ay = np.cross(nor, ax)
    Q = np.stack([P @ ax, P @ ay], -1)
    idx = list(range(n))
    tri = []

    def cruz(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    guard = 0
    while len(idx) > 3 and guard < 10000:
        guard += 1
        ok = False
        m = len(idx)
        for k in range(m):
            i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % m]
            a, b, c = Q[i0], Q[i1], Q[i2]
            if cruz(a, b, c) <= 1e-12:
                continue
            dentro = False
            for j in idx:
                if j in (i0, i1, i2):
                    continue
                p = Q[j]
                if cruz(a, b, p) >= -1e-12 and cruz(b, c, p) >= -1e-12 and cruz(c, a, p) >= -1e-12:
                    dentro = True
                    break
            if dentro:
                continue
            tri.append((i0, i1, i2))
            idx.pop(k)
            ok = True
            break
        if not ok:
            idx.pop(0)
    if len(idx) == 3:
        tri.append(tuple(idx))
    return tri


def arco(cx, cz, r, a0, a1, n):
    return [(cx + r * math.cos(t), cz + r * math.sin(t)) for t in np.linspace(a0, a1, n + 1)]
