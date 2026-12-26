"""
La esquina: un edificio porteño de renta con ochava, balcones y cúpula,
construido como lo haría un maquetista. Todo es paramétrico.
"""
import math
import numpy as np
from geo import Geo, Frente, Tambor, v3, unit, arco

# ---------------------------------------------------------------- materiales
MURO, MOLDURA, PIZARRA, HIERRO, MADERA, CALLE, VEREDA, VECINO, PUERTA, MARCO, INTERIOR, \
    CORTINA, HOJA, TRONCO, GENTE, FONDO, LATON, CORDON, AZOTEA, POSTIGO, ZOCALO, LAMPARA = range(22)

# ---------------------------------------------------------------- medidas
C = 4.4                       # corte de la ochava sobre cada línea municipal
BW = 3.3                      # ancho de paño
NA, NB = 4, 4
MARG = 0.62
LA = 2 * MARG + NA * BW
LB = 2 * MARG + NB * BW
P0, P1, P2, P3 = (0, C + LB), (0, C), (C, 0), (C + LA, 0)
FB, FO, FA = Frente(P0, P1), Frente(P1, P2), Frente(P2, P3)
LO = FO.L

Z_PB = 5.15                   # cornisa de planta baja
Z1, Z2, Z3 = 5.72, 9.72, 13.42
Z_ENT = 16.9                  # arranque del cornisamento
Z_COR = 18.5                  # nivel superior de la cornisa
Z_MAN = 21.75                 # tope de la mansarda
FONDO_ALA = 10.5              # profundidad de cada ala

CT = np.array([C / 2, C / 2]) + np.array([1, 1]) / math.sqrt(2) * 3.05    # centro de la torre
RT = 2.78
Z_TAM = 18.5
Z_CUP = 22.05                 # arranque de la cúpula
ALTURA = 29.4                 # punta de la aguja
NIVEL45 = ALTURA * .45        # hasta acá presta HBA si es para comprar otra propiedad; en general, hasta el 35 %
TG = math.tan(math.radians(22.5))   # inglete de la ochava
W_PUERTA = 2.02
EJE_COL = W_PUERTA / 2 + .62  # del eje de la puerta al de cada columna


FRISO = [(.12, Z_PB - .02), (.17, Z_PB + .02), (.17, Z_PB + .10), (.10, Z_PB + .14), (.10, Z1 - .08), (0, Z1 - .02)]


class Vanos:
    def __init__(self):
        self.lista = []

    def nuevo(self, tipo, centro):
        self.lista.append(dict(id=len(self.lista) + 1, tipo=tipo, c=[float(x) for x in centro]))
        return len(self.lista)


def franja(g, fr, a0, a1, z0, z1, d, huecos, mat, bay=0):
    """Muro con huecos rectangulares [(a0, a1, z0, z1, bay)]: machones enteros + antepecho + dintel."""
    hs = sorted(huecos)
    x = a0
    for h in hs:
        g.cuad(fr, x, h[0], z0, z1, d, mat, bay)
        if h[2] > z0:
            g.cuad(fr, h[0], h[1], z0, h[2], d, mat, h[4])
        if h[3] < z1:
            g.cuad(fr, h[0], h[1], h[3], z1, d, mat, h[4])
        x = h[1]
    g.cuad(fr, x, a1, z0, z1, d, mat, bay)


def curva_dintel(ac, w, zs, flecha, n):
    """Puntos (a, z) del intradós, de izquierda a derecha."""
    r = w / 2
    if flecha <= 1e-6:
        return [(ac - r, zs), (ac + r, zs)]
    rho = (r * r + flecha * flecha) / (2 * flecha)
    cz = zs + flecha - rho
    a = math.asin(min(1.0, r / rho))
    if flecha > r:
        a = math.pi - a
    return [(ac + rho * math.sin(t), cz + rho * math.cos(t)) for t in np.linspace(-a, a, n + 1)]


def cuarto(g, fr, ac, w, z0, z1, prof, bay, hondo=2.3, extra=0.7, alto=0.42, fuerza=1.0, foco=True):
    """Ambiente detrás del vano: cinco paños + un plafón que es la luz."""
    a0, a1 = ac - w / 2 - extra, ac + w / 2 + extra
    zr0, zr1 = z0 - 0.03, z1 + alto
    dn, df = -prof - 0.05, -prof - hondo
    D = 0.32
    g.cuad(fr, a0, a1, zr0, zr1, df, INTERIOR, bay, D)
    g.cuad4(fr.P(a0, zr0, dn), fr.P(a0, zr0, df), fr.P(a0, zr1, df), fr.P(a0, zr1, dn), INTERIOR, bay, D)
    g.cuad4(fr.P(a1, zr0, df), fr.P(a1, zr0, dn), fr.P(a1, zr1, dn), fr.P(a1, zr1, df), INTERIOR, bay, D)
    A = np.array([a0, a1])
    g.grilla(fr.P(A[:, None], zr0, np.array([dn, df])[None, :]), MADERA, bay, D)
    g.grilla(fr.P(A[:, None], zr1, np.array([df, dn])[None, :]), INTERIOR, bay, D)
    # tapa trasera del muro (sólo para que la luz no se escape)
    tapa = []
    for (x0, x1, y0, y1) in ((a0, ac - w / 2, zr0, zr1), (ac + w / 2, a1, zr0, zr1), (ac - w / 2, ac + w / 2, z1, zr1)):
        if x1 - x0 > 1e-3 and y1 - y0 > 1e-3:
            tapa.append([fr.P(x1, y0, dn), fr.P(x0, y0, dn), fr.P(x0, y1, dn), fr.P(x1, y1, dn)])
    g.tapas = getattr(g, 'tapas', []) + tapa
    if foco:
        am, dm = ac, (dn + df) / 2 - 0.15
        s = 0.42
        g.focos.append(dict(bay=bay, fuerza=fuerza, pts=[fr.P(am - s, zr1 - 0.03, dm - s), fr.P(am + s, zr1 - 0.03, dm - s),
                                                        fr.P(am + s, zr1 - 0.03, dm + s), fr.P(am - s, zr1 - 0.03, dm + s)]))


def panel(g, fr, a0, a1, z0, z1, d, mat, bay, na=8, nz=9):
    """Paño liso con la luz guardada en una cuadrícula de vértices."""
    v = [fr.P(a, z, d) for z in np.linspace(z0, z1, nz + 1) for a in np.linspace(a0, a1, na + 1)]
    m = na + 1
    g.pieza(v, [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i) for j in range(nz) for i in range(na)], mat, bay, suave=True)


def visillo(g, fr, a0, a1, z0, z1, d, bay, ondas=9, amp=0.028):
    n = ondas * 4
    A = np.linspace(a0, a1, n + 1)
    dd = d + amp * np.sin(np.linspace(0, 2 * math.pi * ondas, n + 1) + g.rng.uniform(0, 6))
    v, f = [], []
    Z = np.linspace(z0, z1, 4)
    for z in Z:
        for a, q in zip(A, dd):
            v.append(fr.P(a, z, q))
    m = n + 1
    for j in range(3):
        for i in range(n):
            f.append((j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i))
    g.pieza(v, f, CORTINA, bay, suave=True)


def carpinteria(g, fr, ac, w, z0, zs, curva, d, bay, hojas=2, trav=None, bastidor=0.065, filas=(0.30, 0.55, 0.78), mat=MARCO, zocalo=0.42):
    """Marco y hojas de una puerta ventana."""
    a0, a1 = ac - w / 2, ac + w / 2
    b = bastidor
    dz = d - 0.02
    g.cajita(fr, a0, a0 + b, z0, zs, dz - 0.05, dz + 0.05, mat, bay, 'fs')
    g.cajita(fr, a1 - b, a1, z0, zs, dz - 0.05, dz + 0.05, mat, bay, 'fi')
    ztop = zs
    if len(curva) == 2:
        g.cajita(fr, a0, a1, zs - b, zs, dz - 0.05, dz + 0.05, mat, bay, 'fb')
        ztop = zs - b
    else:
        for (p, q) in zip(curva[:-1], curva[1:]):
            m = lambda s, k: (ac + (s[0] - ac) * k, zs + (s[1] - zs) * k)
            k = 1 - b / (w / 2)
            i0, i1 = m(p, k), m(q, k)
            v = [fr.P(i0[0], i0[1], dz + .05), fr.P(i1[0], i1[1], dz + .05), fr.P(q[0], q[1], dz + .05), fr.P(p[0], p[1], dz + .05)]
            g.pieza(v, [(0, 1, 2, 3)], mat, bay)
    zt = ztop
    if trav is not None:
        g.cajita(fr, a0 + b, a1 - b, trav - 0.045, trav + 0.045, dz - 0.05, dz + 0.055, mat, bay, 'fab')
        zt = trav - 0.045
        # montantes de la banderola
        nb = hojas
        for i in range(1, nb):
            am = a0 + w * i / nb
            g.cajita(fr, am - 0.018, am + 0.018, trav + 0.045, ztop, dz - 0.03, dz + 0.03, mat, bay, 'fis')
    wh = (w - 2 * b) / hojas
    st = 0.055
    for i in range(hojas):
        x0, x1 = a0 + b + wh * i, a0 + b + wh * (i + 1)
        g.cajita(fr, x0, x0 + st, z0, zt, dz - 0.03, dz + 0.035, mat, bay, 'fis')
        g.cajita(fr, x1 - st, x1, z0, zt, dz - 0.03, dz + 0.035, mat, bay, 'fis')
        g.cajita(fr, x0 + st, x1 - st, zt - st, zt, dz - 0.03, dz + 0.03, mat, bay, 'fb')
        g.cajita(fr, x0 + st, x1 - st, z0, z0 + zocalo, dz - 0.03, dz + 0.012, mat, bay, 'fa')
        for k in filas:
            zz = z0 + zocalo + (zt - z0 - zocalo) * k
            g.cajita(fr, x0 + st, x1 - st, zz - 0.014, zz + 0.014, dz - 0.02, dz + 0.02, mat, bay, 'fab')


def ventana(g, fr, ac, z0, w, h, bay, d=0.0, prof=0.30, flecha=0.0, hojas=2, trav=0.74, persiana=0.0,
            cortina=None, fuerza=1.0, hondo=2.3, n_arco=12, filas=(0.33, 0.66), mat=MARCO, zocalo=0.42, cuartos=True):
    """Vano completo: derrame, carpintería, vidrio, persiana, cortina y ambiente."""
    a0, a1, zs = ac - w / 2, ac + w / 2, z0 + h
    curva = curva_dintel(ac, w, zs, flecha, n_arco)
    dv = d - prof
    # derrames
    g.cuad4(fr.P(a0, z0, d), fr.P(a0, z0, dv), fr.P(a0, zs, dv), fr.P(a0, zs, d), MURO, bay, 0.8)
    g.cuad4(fr.P(a1, z0, dv), fr.P(a1, z0, d), fr.P(a1, zs, d), fr.P(a1, zs, dv), MURO, bay, 0.8)
    Q = np.zeros((len(curva), 2, 3))
    for i, (a, z) in enumerate(curva):
        Q[i, 0], Q[i, 1] = fr.P(a, z, dv), fr.P(a, z, d)
    g.grilla(Q, MURO, bay, 0.8, suave=len(curva) > 2)
    A = fr.div(a0, a1)
    g.grilla(fr.P(A[:, None], z0, np.array([d, dv])[None, :]), MURO, bay, 0.8)
    # vidrio
    cont = [(a0, z0), (a1, z0)] + [(a, z) for a, z in curva[::-1]]
    if fr.__class__ is Tambor:
        cont = [(a, z0) for a in fr.div(a0, a1)] + [(a, z) for a, z in curva[::-1]]
    g.vidrios.append(dict(pts=[fr.P(a, z, dv + 0.07) for a, z in cont], bay=bay))
    dc = dv + 0.09
    tr = None if trav is None else z0 + h * trav
    carpinteria(g, fr, ac, w, z0, zs, curva, dc, bay, hojas=hojas, trav=tr, filas=filas, mat=mat, zocalo=zocalo)
    ztop = max(z for _, z in curva)
    if persiana > 0:
        zp = ztop - (ztop - z0) * persiana
        paso = 0.085
        n = max(2, int((ztop - zp) / paso))
        pr = []
        for k in range(n):
            zz = zp + (ztop - zp) * k / n
            pr += [(0.0, zz), (0.022, zz + 0.018), (0.022, zz + (ztop - zp) / n - 0.012)]
        pr.append((0.0, ztop))
        pr = [(dv + 0.17 + p, z) for p, z in pr]
        g.mueve(t='persiana', alto=round(ztop - zp, 3))
        g.extr(fr, a0 + 0.02, a1 - 0.02, pr, POSTIGO, bay, 0.9)
        g.cajita(fr, a0 + 0.02, a1 - 0.02, zp - 0.05, zp, dv + 0.16, dv + 0.21, POSTIGO, bay, 'fb')
        g.mueve()
    if cortina == 'par':
        ww = w * 0.33
        visillo(g, fr, a0 + 0.02, a0 + ww, z0 + .02, ztop - .02, dv - 0.05, bay, 4)
        visillo(g, fr, a1 - ww, a1 - 0.02, z0 + .02, ztop - .02, dv - 0.05, bay, 4)
    elif cortina == 'entero':
        visillo(g, fr, a0 + 0.02, a1 - 0.02, z0 + .02, ztop - .02, dv - 0.05, bay, 9)
    elif cortina == 'medio':
        visillo(g, fr, a0 + 0.02, a1 - 0.02, z0 + .02, z0 + h * 0.62, dv - 0.05, bay, 9)
    if cuartos:
        cuarto(g, fr, ac, w, z0, ztop, -dv, bay, hondo=hondo + max(0.0, -d if d < 0 else d) * 0, fuerza=fuerza)
    return curva


def guarnicion(g, fr, ac, w, z0, z1, bay, ancho=0.19, sal=0.055, d=0.0, orejas_=0.0):
    """Marco moldurado alrededor de un vano recto."""
    pr = [(0.0, 0.0), (0.0, sal * .8), (0.05, sal * .8), (0.06, sal), (ancho - .05, sal), (ancho - .03, sal * 1.6), (ancho, sal * 1.6), (ancho, 0.0)]
    a0, a1 = ac - w / 2, ac + w / 2
    n = len(pr)
    L = np.zeros((n, 2, 3)); R = np.zeros((n, 2, 3)); T = np.zeros((2, n, 3))
    for i, (o, s) in enumerate(pr[::-1]):
        L[i, 0], L[i, 1] = fr.P(a0 - o, z0, d + s), fr.P(a0 - o, z1 + o, d + s)
    for i, (o, s) in enumerate(pr):
        R[i, 0], R[i, 1] = fr.P(a1 + o, z0, d + s), fr.P(a1 + o, z1 + o, d + s)
        T[0, i], T[1, i] = fr.P(a0 - o, z1 + o, d + s), fr.P(a1 + o, z1 + o, d + s)
    for M in (L, R, T):
        g.grilla(M, MOLDURA, bay, 1.0)


def cornisita(g, fr, ac, w, z, bay, vuelo=0.26, alto=0.24, d=0.0):
    k = alto / 0.24
    pr = [(0, 0), (0.05, 0), (0.06, .05 * k), (0.12, .09 * k), (0.14, .13 * k), (vuelo - .03, .14 * k), (vuelo - .03, .19 * k), (vuelo, .21 * k), (vuelo, .24 * k), (0, .27 * k)]
    pr = [(d + p, z + q) for p, q in pr]
    g.extr(fr, ac - w / 2, ac + w / 2, pr, MOLDURA, bay, 1.0, tapas=(True, True))


def fronton(g, fr, ac, w, z, bay, tipo='tri', d=0.0, vuelo=0.26):
    cornisita(g, fr, ac, w, z, bay, vuelo, 0.2, d)
    z0 = z + 0.20
    h = w * 0.21
    if tipo == 'tri':
        g.placa(fr, [(ac - w / 2 + .06, z0), (ac + w / 2 - .06, z0), (ac, z0 + h)], d, d + 0.09, MOLDURA, bay)
        for s in (-1, 1):
            g.barra(fr.P(ac + s * (w / 2 + .01), z0 + .04, d + vuelo / 2), fr.P(ac, z0 + h + .06, d + vuelo / 2), vuelo, 0.10, MOLDURA, bay, tapas=True)
            g.barra(fr.P(ac + s * (w / 2 - .10), z0 + .02, d + vuelo * .36), fr.P(ac, z0 + h - .03, d + vuelo * .36), vuelo * .72, 0.06, MOLDURA, bay, tapas=True)
    else:
        cur = curva_dintel(ac, w - .08, z0, h, 12)
        g.placa(fr, [(a, zz) for a, zz in [(ac - w / 2 + .04, z0), (ac + w / 2 - .04, z0)] + cur[::-1][1:-1]], d, d + 0.09, MOLDURA, bay)
        for (o, e, vv) in ((0.05, 0.10, vuelo), (-0.03, 0.06, vuelo * .72)):
            c2 = curva_dintel(ac, w + 2 * o - .06, z0 + o * .6, h + o * .5, 12)
            v, f = [], []
            for (a, zz) in c2:
                rad = unit(np.array([a - ac, (zz - z0) + w * .9]))
                q = (a + rad[0] * e, zz + rad[1] * e)
                b = len(v)
                v += [fr.P(a, zz, d), fr.P(a, zz, d + vv), fr.P(q[0], q[1], d + vv), fr.P(q[0], q[1], d)]
                if b:
                    p = b - 4
                    f += [(p, p + 1, b + 1, b)[::-1], (p + 1, p + 2, b + 2, b + 1)[::-1], (p + 2, p + 3, b + 3, b + 2)[::-1]]
            g.pieza(v, f, MOLDURA, bay)
    # medallón
    ovalo(g, fr, ac, z0 + h * .42, .15, .11, d + .09, bay)


def guirnalda(g, fr, ac, media, z, bay, d=.012):
    """Dos festones de yeso a los lados de la clave."""
    for s in (-1, 1):
        x0, x1 = ac + s * .20, ac + s * (media + .16)
        pts, rr = [], []
        for k in range(9):
            t = k / 8
            pts.append(fr.P(x0 + (x1 - x0) * t, z - .20 * math.sin(math.pi * t), d + .035))
            rr.append(.018 + .034 * math.sin(math.pi * t))
        g.tubo(pts, rr, MOLDURA, bay, 6)
        g.tubo([fr.P(x1, z + .05, d + .03), fr.P(x1 + s * .01, z - .14, d + .03), fr.P(x1, z - .30, d + .02)], [.03, .036, .008], MOLDURA, bay, 5)


def ovalo(g, fr, ac, zc, ra, rz, d, bay, mat=MOLDURA):
    n = 14
    for (k, s0, s1) in ((1.0, 0.0, 0.035), (0.66, 0.035, 0.06)):
        cont = [(ac + ra * k * math.cos(t), zc + rz * k * math.sin(t)) for t in np.linspace(0, 2 * math.pi, n, endpoint=False)]
        g.placa(fr, cont, d + s0, d + s1, mat, bay)


def clave(g, fr, ac, z0, z1, bay, d=0.0, w0=0.17, w1=0.27, sal=0.15):
    g.placa(fr, [(ac - w0 / 2, z0), (ac + w0 / 2, z0), (ac + w1 / 2, z1), (ac - w1 / 2, z1)], d, d + sal, MOLDURA, bay)
    g.placa(fr, [(ac - w0 * .28, z0 + .05), (ac + w0 * .28, z0 + .05), (ac + w1 * .28, z1 - .05), (ac - w1 * .28, z1 - .05)], d + sal, d + sal + .03, MOLDURA, bay)


def mensula(g, fr, a, z, vuelo, alto, bay, ancho=0.2, d=0.0):
    """Ménsula en S bajo un balcón o una cornisa; z = nivel superior."""
    k, h = vuelo, alto
    cont = [(0, -h), (.07 * k, -h * 1.02), (.17 * k, -h * .95), (.22 * k, -h * .82), (.20 * k, -h * .68), (.22 * k, -h * .54), (.32 * k, -h * .42),
            (.50 * k, -h * .35), (.70 * k, -h * .34), (.86 * k, -h * .38), (.97 * k, -h * .30), (1.0 * k, -h * .16), (.95 * k, -h * .06), (.95 * k, 0), (0, 0)]
    g.prisma(fr, [(d + p, z + q) for p, q in cont], a - ancho / 2, a + ancho / 2, MOLDURA, bay)
    g.prisma(fr, [(d + p, z + q) for p, q in [(.18 * k, -h * .60), (.33 * k, -h * .47), (.52 * k, -h * .40), (.80 * k, -h * .42), (.80 * k, -h * .30), (.2 * k, -h * .30)]],
             a - ancho / 2 - .02, a + ancho / 2 + .02, MOLDURA, bay)


def camino_balcon(ancho, vuelo, curva=0.0, n=14, d=0.0):
    """Borde del balcón en (a, d) relativo al eje."""
    w = ancho / 2
    pts = [(-w, d), (-w, d + vuelo)]
    if curva > 0:
        for i in range(1, n):
            x = -w + ancho * i / n
            pts.append((x, d + vuelo + curva * (1 - (x / w) ** 2)))
    pts += [(w, d + vuelo), (w, d)]
    return pts


def desplazar(pts, dist):
    """Desplaza una poligonal abierta hacia la izquierda del recorrido (hacia adentro del balcón)."""
    n = len(pts)
    P = [np.array(p, float) for p in pts]
    nor = []
    for i in range(n - 1):
        t = unit(P[i + 1] - P[i])
        nor.append(np.array([t[1], -t[0]]))
    out = []
    for i in range(n):
        n1 = nor[max(i - 1, 0)]
        n2 = nor[min(i, n - 2)]
        m = (n1 + n2) / (1 + float(n1 @ n2))
        out.append(tuple(P[i] + m * dist))
    return out


def reja(g, fr, ac, camino, z, bay, alto=0.98, paso=0.135, grosor=0.024, medallon=True, d_sep=0.07):
    """Baranda de hierro: pasamanos, friso de aros, barrotes y un medallón al centro."""
    # en (a, d) el recorrido va de izquierda a derecha con el exterior a la izquierda (d crece hacia afuera)
    pts = desplazar(camino, d_sep)
    pts[0] = (pts[0][0], camino[0][1]); pts[-1] = (pts[-1][0], camino[-1][1])
    P = lambda q, zz: fr.P(ac + q[0], zz, q[1])
    for p, q in zip(pts[:-1], pts[1:]):
        g.barra(P(p, z + alto), P(q, z + alto), 0.058, 0.036, HIERRO, bay, tapas=False)
        g.barra(P(p, z + alto - .15), P(q, z + alto - .15), 0.022, 0.022, HIERRO, bay)
        g.barra(P(p, z + 0.09), P(q, z + 0.09), 0.026, 0.026, HIERRO, bay)
    acum = [0.0]
    for p, q in zip(pts[:-1], pts[1:]):
        acum.append(acum[-1] + math.dist(p, q))
    tot = acum[-1]

    def en(s):
        for i in range(len(pts) - 1):
            if s <= acum[i + 1] + 1e-9:
                k = (s - acum[i]) / max(1e-9, acum[i + 1] - acum[i])
                p, q = pts[i], pts[i + 1]
                return (p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k), unit(np.array([q[0] - p[0], q[1] - p[1]]))
        return pts[-1], unit(np.array([pts[-1][0] - pts[-2][0], pts[-1][1] - pts[-2][1]]))

    n = max(4, int(round(tot / paso)))
    esquinas = [acum[1], acum[-2]]
    medio = tot / 2
    rm = 0.24
    for i in range(1, n):
        s = tot * i / n
        q, t = en(s)
        if medallon and abs(s - medio) < rm * 0.92:
            continue
        g.barra(P(q, z + .10), P(q, z + alto - .15), grosor, grosor, HIERRO, bay, arriba=(0, 1, 0))
    # aros del friso
    na = max(3, int(round(tot / 0.155)))
    for i in range(na):
        s = tot * (i + .5) / na
        q, t = en(s)
        aro(g, fr, ac, q, t, z + alto - .083, 0.054, 0.009, bay, 8, 4)
    for s in esquinas:
        q, t = en(s)
        g.barra(P(q, z), P(q, z + alto + .05), 0.045, 0.045, HIERRO, bay, arriba=(0, 1, 0), tapas=True)
    if medallon:
        q, t = en(medio)
        zc = z + (0.10 + alto - .15) / 2
        aro(g, fr, ac, q, t, zc, rm, 0.013, bay, 18, 4)
        aro(g, fr, ac, q, t, zc, rm * .42, 0.011, bay, 12, 4)
        for th in np.linspace(0, 2 * math.pi, 8, endpoint=False) + math.pi / 8:
            p0 = (q[0] + t[0] * rm * .42 * math.cos(th), q[1] + t[1] * rm * .42 * math.cos(th))
            p1 = (q[0] + t[0] * rm * math.cos(th), q[1] + t[1] * rm * math.cos(th))
            g.barra(P(p0, zc + rm * .42 * math.sin(th)), P(p1, zc + rm * math.sin(th)), 0.014, 0.014, HIERRO, bay, arriba=(0.1, 0.2, 1))
        for zz0, zz1 in ((z + .10, zc - rm), (zc + rm, z + alto - .15)):
            g.barra(P(q, zz0), P(q, zz1), grosor, grosor, HIERRO, bay, arriba=(0, 1, 0))


def aro(g, fr, ac, q, t, zc, r, e, bay, n=10, lados=4):
    pts = [fr.P(ac + q[0] + t[0] * r * math.cos(th), zc + r * math.sin(th), q[1] + t[1] * r * math.cos(th)) for th in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    g.tubo(pts, e, HIERRO, bay, lados=lados, cerrado=True)


def balcon(g, fr, ac, z, ancho, vuelo, bay, bay_abajo, curva=0.0, mensulas=(), d=0.0, alto_m=0.62, medallon=True, alto=0.98, esp=0.20):
    cam = camino_balcon(ancho, vuelo, curva, d=d)
    pr = [(-0.10, -esp - .02), (-0.03, -esp + .02), (-0.03, -esp + .055), (0.02, -esp + .085), (0.04, -.075), (0.06, -.055), (0.06, 0.0)]
    pts = [fr.P(ac + a, 0, dd)[:2] for a, dd in cam]
    g.barrido(pts, [(o, z + q) for o, q in pr], MOLDURA, bay, 1.0)
    # piso y cielorraso
    fren = desplazar(cam, 0.06)
    if curva > 0:
        ab = [p for p in fren[1:-1]]
    else:
        ab = [fren[1], fren[-2]]
    S = np.zeros((len(ab), 2, 3)); I = np.zeros((len(ab), 2, 3))
    for i, (a, dd) in enumerate(ab):
        S[i, 0], S[i, 1] = fr.P(ac + a, z, dd), fr.P(ac + a, z, d - .02)
    adentro = desplazar(cam, -0.10)
    ab2 = adentro[1:-1] if curva > 0 else [adentro[1], adentro[-2]]
    for i, (a, dd) in enumerate(ab2):
        I[i, 0], I[i, 1] = fr.P(ac + a, z - esp - .02, d - .02), fr.P(ac + a, z - esp - .02, dd)
    # el mapa de luz se armó con el piso 12 cm corto (quedaba una ranura contra la moldura) y el cielorraso 20 cm largo
    # (asomaba por abajo como una lámina): acá van las posiciones buenas, que hornear.py pone después de repartir el mapa
    for G, corr, zz in ((S, -.06, z), (I, .10, z - esp - .02)):
        b = desplazar(cam, corr)
        R = np.array([[fr.P(ac + a, zz, dd), fr.P(ac + a, zz, d - .02)] for a, dd in (b[1:-1] if curva > 0 else (b[1], b[-2]))])
        g.grilla(G, AZOTEA if G is S else MOLDURA, bay if G is S else bay_abajo, 1.0)
        g.L[-1]['real'] = R if G is S else R[:, ::-1]
    reja(g, fr, ac, cam, z, bay, alto=alto, medallon=medallon)
    for m in mensulas:
        mensula(g, fr, ac + m, z - esp - .02, vuelo * .86, alto_m, bay_abajo, d=d)


def pilastra(g, fr, a, z0, z1, ancho=0.52, sal=0.11, bay=0, capitel=True):
    a0, a1 = a - ancho / 2, a + ancho / 2
    g.caja(fr, a0, a1, z0 + .34, z1, 0, sal, MURO, bay, 1.0, 'fis')
    pr = [(0, 0), (sal + .07, 0), (sal + .07, .16), (sal + .04, .20), (sal + .05, .25), (sal, .34), (0, .34)]
    g.extr(fr, a0 - .05, a1 + .05, [(p, z0 + q) for p, q in pr], MOLDURA, bay, 1.0, tapas=(True, True))
    # tablero hundido insinuado con un filete
    e = 0.012
    x0, x1, y0, y1 = a0 + .09, a1 - .09, z0 + .62, z1 - .75
    for (b0, b1, c0, c1) in ((x0, x0 + .035, y0, y1), (x1 - .035, x1, y0, y1), (x0, x1, y0, y0 + .035), (x0, x1, y1 - .035, y1)):
        g.cajita(fr, b0, b1, c0, c1, sal, sal + e, MOLDURA, bay, 'fisab')
    if capitel:
        pr = [(0, 0), (sal + .03, 0), (sal + .03, .05), (sal + .012, .07), (sal + .012, .20), (sal + .05, .27), (sal + .08, .33), (sal + .10, .36), (sal + .10, .44), (0, .46)]
        g.extr(fr, a0 - .04, a1 + .04, [(p, z1 - .46 + q) for p, q in pr], MOLDURA, bay, 1.0, tapas=(True, True))
        ovalo(g, fr, a, z1 - .325, .10, .05, sal + .012, bay)


# ---------------------------------------------------------------- planta baja
def almohadillado(z0, z1, d, paso=0.43, junta=0.045, hondo=0.04):
    n = int(round((z1 - z0) / paso))
    h = (z1 - z0) / n
    pr = []
    for i in range(n):
        a = z0 + i * h
        if i > 0:
            pr += [(d - hondo, a), (d - hondo, a + junta), (d, a + junta + .008)]
        else:
            pr += [(d, a)]
        pr += [(d, a + h - .008)]
    return pr


def topes_junta(g, fr, a, lado, z0, z1, d, bay, paso=0.43, junta=0.045, hondo=0.04):
    """Tapa las juntas del almohadillado donde terminan contra un vano (lado -1: el muro queda a la izquierda).
    Sin esto, por la punta de cada ranura se ve de atrás el derrame iluminado: una hilera de puntos brillantes a la noche."""
    n = int(round((z1 - z0) / paso))
    h = (z1 - z0) / n
    v, f = [], []
    for i in range(1, n):
        z = z0 + i * h
        q = [fr.P(a + lado * .004, zz, dd) for dd, zz in ((d - hondo, z), (d, z - .008), (d, z + junta + .008), (d - hondo, z + junta))]
        f.append(tuple(range(len(v), len(v) + 4)))
        v += q if lado < 0 else q[::-1]
    with g.aparte():
        g.pieza(v, f, MURO, bay)


def planta_baja(g, V):
    rng = np.random.default_rng(5)
    D = 0.12
    tapa = Z_PB
    for fr, n, nom in ((FB, NB, 'B'), (FA, NA, 'A')):
        ejes = [MARG + BW * (i + .5) for i in range(n)]
        W, ZS, FL = 2.18, 3.62, 0.34
        ids = []
        for i, a in enumerate(ejes):
            b = V.nuevo('pb', fr.P(a, 2.2, 0))
            ids.append(b)
        x = 0.0
        for i, a in enumerate(ejes):
            m0, m1 = x, a - W / 2
            zoc_ini = 0.62
            g.extr(fr, m0, m1, almohadillado(zoc_ini, tapa, D), MURO, ids[max(0, i - 1)] if i else ids[0], 1.0, inglete=(TG if (i == 0 and nom == 'A') else 0, 0))
            # sobre el dintel
            cur = curva_dintel(a, W, ZS, FL, 12)
            Q = np.zeros((len(cur), 2, 3))
            for k, (p, q) in enumerate(cur):
                Q[k, 0], Q[k, 1] = fr.P(p, q, D), fr.P(p, tapa, D)
            g.grilla(Q, MURO, ids[i], 1.0)
            # dovelas
            for k in range(5):
                th = (k - 2) * 0.23
                clave_dovela(g, fr, a, W, ZS, FL, k, 5, D, ids[i])
            topes_junta(g, fr, a - W / 2, -1, 0.62, tapa, D, ids[max(0, i - 1)])
            topes_junta(g, fr, a + W / 2, 1, 0.62, tapa, D, ids[i])
            vidriera(g, fr, a, W, ZS, FL, D, ids[i], tipo=(i + (0 if nom == 'A' else 1)) % 3)
            local(g, fr, a, W, ids[i], .4, rng)
            x = a + W / 2
        g.extr(fr, x, fr.L, almohadillado(0.62, tapa, D), MURO, ids[-1], 1.0, inglete=(0, TG if nom == 'B' else 0))
        # zócalo
        x = 0.0
        for i, a in enumerate(ejes + [None]):
            fin = (a - W / 2) if a is not None else fr.L
            pr = [(D + .07, 0), (D + .07, .54), (D + .03, .60), (D, .62)]
            g.extr(fr, x, fin, pr, ZOCALO, ids[min(i, n - 1)], 1.0, inglete=(TG if (i == 0 and nom == 'A') else 0, TG if (a is None and nom == 'B') else 0))
            if a is not None:
                for aa, inv in ((fin, 1), (a + W / 2, 0)):
                    q = [fr.P(aa, z, d) for d, z in [(D - .3, 0)] + pr + [(D - .3, .62)]]
                    g.poligono(q, ZOCALO, ids[i], invertir=bool(inv))
                x = a + W / 2
    portal(g, V, D)


def clave_dovela(g, fr, ac, w, zs, fl, k, n, D, bay):
    cur = curva_dintel(ac, w, zs, fl, n * 2)
    p, q = cur[k * 2], cur[k * 2 + 2]
    m = cur[k * 2 + 1]
    e = .34 if k != n // 2 else .52
    s = .05 if k != n // 2 else .14
    r = w / 2
    rho = (r * r + fl * fl) / (2 * fl)
    cz = zs + fl - rho
    dir_ = lambda t: unit(np.array([t[0] - ac, t[1] - cz]))
    gap = .012
    pu, qu = dir_(p), dir_(q)
    pts = [(p[0] + gap, p[1]), (q[0] - gap, q[1]), (q[0] + qu[0] * e - gap, q[1] + qu[1] * e), (p[0] + pu[0] * e + gap, p[1] + pu[1] * e)]
    if k == n // 2:
        pts = [(ac - .16, m[1] - .06), (ac + .16, m[1] - .06), (ac + .23, m[1] + e), (ac - .23, m[1] + e)]
    g.placa(fr, pts, D, D + s, MOLDURA, bay)


def vidriera(g, fr, ac, w, zs, fl, D, bay, tipo=0):
    """Local a la calle: antepecho, vidrio grande, banderola."""
    n = len(g.L)
    if tipo == 0:
        ventana(g, fr, ac, 0.55, w, zs - 0.55, bay, d=D, prof=0.42, flecha=fl, hojas=3, trav=0.76, filas=(), fuerza=1.25, hondo=3.0, zocalo=0.10, mat=PUERTA)
        g.caja(fr, ac - w / 2, ac + w / 2, 0, 0.55, D - .42, D - .16, ZOCALO, bay, 1.0, 'fa')
        ocultar(g, len(g.L) - 1)         # la tapa del antepecho cae justo en el plano del alféizar: titilaban
        toldo(g, fr, ac, w - .1, zs - .62, D - .02, bay)
    elif tipo == 1:
        ventana(g, fr, ac, 0.10, w, zs - 0.10, bay, d=D, prof=0.42, flecha=fl, hojas=4, trav=0.74, filas=(.45,), fuerza=1.1, hondo=3.0, zocalo=0.62, mat=PUERTA)
        g.caja(fr, ac - w / 2, ac + w / 2, 0, 0.10, D - .42, D + .10, ZOCALO, bay, 1.0, 'fais')
        g.L[n + 3]['oculto'] = True      # el alféizar cae justo sobre el umbral: dos paños en el mismo plano titilan
    else:
        ventana(g, fr, ac, 0.55, w, zs - 0.55, bay, d=D, prof=0.42, flecha=fl, hojas=2, trav=0.76, filas=(), fuerza=1.2, hondo=3.0, zocalo=0.10, mat=PUERTA)
        g.caja(fr, ac - w / 2, ac + w / 2, 0, 0.55, D - .42, D - .16, ZOCALO, bay, 1.0, 'fa')
        ocultar(g, len(g.L) - 1)


def local(g, fr, ac, w, bay, prof, rng):
    """Mostrador, estantes y mercadería: cuatro cartoncitos, pero se ve que hay alguien adentro."""
    dn = -prof
    fondo_ = -3.0
    for z in (1.15, 1.75, 2.35, 2.95):
        g.cajita(fr, ac - w / 2 - .4, ac + w / 2 + .4, z, z + .05, fondo_ + .02, fondo_ + .36, MADERA, bay, 'fab')
        x = ac - w / 2 - .3
        while x < ac + w / 2 + .2:
            an = float(rng.uniform(.08, .22)); al = float(rng.uniform(.16, .46))
            if rng.random() < .8:
                g.cajita(fr, x, x + an, z + .05, z + .05 + al, fondo_ + .06, fondo_ + .28, int(rng.choice([INTERIOR, POSTIGO, MURO, VECINO, PUERTA])), bay, 'fisa')
            x += an + float(rng.uniform(.03, .14))
    g.cajita(fr, ac - w * .32, ac + w * .22, .12, 1.02, -1.75, -1.25, MADERA, bay, 'fisa')
    for k in (-.5, .5):
        c = fr.P(ac + k * w * .6, 0, -1.2)[:2]
        g.torno(c, [(.02, 2.62), (.15, 2.60), (.13, 2.72), (.03, 2.80), (.008, 2.82), (.008, 3.7)], LAMPARA, bay, 10)


def toldo(g, fr, ac, w, z, d, bay):
    """Toldo de tela, tirante, con faldón ondulado."""
    a0, a1 = ac - w / 2, ac + w / 2
    v = 1.05
    P = np.array([[fr.P(a, z - .52, d + v), fr.P(a, z - .2, d + v * .36), fr.P(a, z, d + .02)] for a in np.linspace(a0, a1, 3)])
    g.grilla(P, POSTIGO, bay, 1.0, suave=True)
    P2 = P[::-1].copy(); P2[..., 2] -= .012
    g.grilla(P2, POSTIGO, bay, 1.0, suave=True)
    n = 9
    for i in range(n):
        x0, x1 = a0 + w * i / n, a0 + w * (i + 1) / n
        cont = [(x0 + .004, z - .52), (x0 + .004, z - .66), ((x0 * 3 + x1) / 4, z - .70), ((x0 + x1) / 2, z - .715), ((x0 + 3 * x1) / 4, z - .70), (x1 - .004, z - .66), (x1 - .004, z - .52)]
        g.placa(fr, cont, d + v - .004, d + v + .004, POSTIGO, bay, dorso=True)
    for a in (a0 + .03, a1 - .03):
        g.barra(fr.P(a, z - .53, d), fr.P(a, z - .53, d + v), .02, .02, HIERRO, bay)
    g.barra(fr.P(a0, z - .52, d + v), fr.P(a1, z - .52, d + v), .025, .025, HIERRO, bay)


def portal(g, V, D):
    """La puerta de la ochava: arco de medio punto, dos columnas y dos escalones."""
    fr, a = FO, LO / 2
    W, ZS = W_PUERTA, 3.05
    R = W / 2
    b = V.nuevo('puerta', fr.P(a, 2.0, 0))
    g.puerta_id = b
    for (x0, x1, ing) in ((0, a - W / 2, (TG, 0)), (a + W / 2, LO, (0, TG))):
        g.extr(fr, x0, x1, almohadillado(0.62, Z_PB, D), MURO, b, 1.25, inglete=ing)
        pr = [(D + .07, 0), (D + .07, .54), (D + .03, .60), (D, .62)]
        g.extr(fr, x0, x1, pr, ZOCALO, b, 1.0, inglete=ing)
    for lado in (-1, 1):
        topes_junta(g, fr, a + lado * W / 2, lado, 0.62, Z_PB, D, b)
    cur = curva_dintel(a, W, ZS, R, 24)
    Q = np.zeros((len(cur), 2, 3))
    for k, (p, q) in enumerate(cur):
        Q[k, 0], Q[k, 1] = fr.P(p, q, D), fr.P(p, Z_PB, D)
    g.grilla(Q, MURO, b, 1.25)
    # arquivolta
    for (r0, r1, s) in ((R, R + .10, .07), (R + .10, R + .24, .11)):
        v, f = [], []
        N = 24
        for i in range(N + 1):
            t = math.pi - math.pi * i / N
            c, s_ = math.cos(t), math.sin(t)
            k = len(v)
            v += [fr.P(a + r0 * c, ZS + r0 * s_, D - .02), fr.P(a + r0 * c, ZS + r0 * s_, D + s), fr.P(a + r1 * c, ZS + r1 * s_, D + s), fr.P(a + r1 * c, ZS + r1 * s_, D)]
            if i:
                p = k - 4
                f += [(p, k, k + 1, p + 1), (p + 1, k + 1, k + 2, p + 2), (p + 2, k + 2, k + 3, p + 3)]
        g.pieza(v, f, MOLDURA, b)
        for sg in (-1, 1):
            x0, x1 = sorted((a + sg * r0, a + sg * r1))
            g.cajita(fr, x0, x1, .62, ZS, D - .02, D + s, MOLDURA, b, 'fis')
    clave(g, fr, a, ZS + R - .05, ZS + R + .42, b, D, .22, .36, .20)
    # derrame
    prof = 0.55
    dv = D - prof
    x0, x1 = a - W / 2, a + W / 2
    g.cuad4(fr.P(x0, 0, D), fr.P(x0, 0, dv), fr.P(x0, ZS, dv), fr.P(x0, ZS, D), MURO, b)
    g.cuad4(fr.P(x1, 0, dv), fr.P(x1, 0, D), fr.P(x1, ZS, D), fr.P(x1, ZS, dv), MURO, b)
    S = np.zeros((len(cur), 2, 3))
    for i, (p, q) in enumerate(cur):
        S[i, 0], S[i, 1] = fr.P(p, q, dv), fr.P(p, q, D)
    g.grilla(S, MURO, b, 1.0, suave=True)
    # hojas de la puerta
    z0, zt = 0.34, 2.92
    dd = dv + .06
    g.caja(fr, x0, x1, zt, ZS + .02, dv, dd + .08, PUERTA, b, 1.0, 'fab')
    for sg in (0, 1):
        h0, h1 = (x0 + .03, a - .008) if sg == 0 else (a + .008, x1 - .03)
        g.cuad(fr, h0, h1, z0, zt, dd, PUERTA, b, 1.3)
        w = h1 - h0
        for (zz0, zz1, vid) in ((z0 + .12, z0 + .62, 0), (z0 + .74, zt - .14, 1)):
            q0, q1 = h0 + .13, h1 - .13
            for (r0, r1, s0, s1) in ((q0 - .05, q1 + .05, zz0 - .05, zz0), (q0 - .05, q1 + .05, zz1, zz1 + .05), (q0 - .05, q0, zz0, zz1), (q1, q1 + .05, zz0, zz1)):
                g.cajita(fr, r0, r1, s0, s1, dd, dd + .035, PUERTA, b, 'fisab')
            if vid:
                g.cuad(fr, q0, q1, zz0, zz1, dd + .006, LAMPARA, b, .6)
                # reja de la puerta
                for k in range(1, 5):
                    xx = q0 + (q1 - q0) * k / 5
                    g.barra(fr.P(xx, zz0, dd + .03), fr.P(xx, zz1, dd + .03), .014, .014, HIERRO, b, arriba=(0, 1, 0))
                for zc in np.linspace(zz0 + .28, zz1 - .28, 4):
                    pts = [fr.P((q0 + q1) / 2 + .15 * math.cos(t), zc + .20 * math.sin(t), dd + .032) for t in np.linspace(0, 2 * math.pi, 14, endpoint=False)]
                    g.tubo(pts, .010, HIERRO, b, 4, cerrado=True)
        xm = h1 - .06 if sg == 0 else h0 + .06
        g.barra(fr.P(xm, 1.35, dd + .07), fr.P(xm, 1.75, dd + .07), .028, .028, LATON, b, arriba=(0, 1, 0), tapas=True)
    # banderola en abanico
    g.vidrios.append(dict(pts=[fr.P(p, q, dd) for p, q in [(x0, ZS), (x1, ZS)] + cur[::-1][1:-1]], bay=b))
    for i in range(1, 8):
        t = math.pi * i / 8
        g.barra(fr.P(a + .26 * math.cos(t), ZS + .26 * math.sin(t), dd + .02), fr.P(a + (R - .02) * math.cos(t), ZS + (R - .02) * math.sin(t), dd + .02), .03, .03, PUERTA, b)
    for r in (.26, .66):
        pts = [fr.P(a + r * math.cos(t), ZS + r * math.sin(t), dd + .02) for t in np.linspace(0, math.pi, 17)]
        g.tubo(pts, .017, PUERTA, b, 4)
    cuarto(g, fr, a, W, 0.34, ZS + R, prof, b, hondo=3.2, fuerza=.9)
    # este ambiente se cruza con los locales de los costados: de lado, por la banderola se veía una pared apagada.
    # Un fondo propio, más cerca, la tapa; la lámpara se corre para quedar de este lado
    with g.aparte():
        panel(g, fr, a - 1.7, a + 1.7, .31, 4.46, -2.0, INTERIOR, b)
    g.focos[-1]['pts'] = [p + np.array([*fr.n, 0]) * 1.02 for p in g.focos[-1]['pts']]
    # farol del zaguán, bajo el arco
    # escalones
    for (z, vv, e) in ((0.17, .78, .34), (0.34, .42, .16)):
        g.caja(fr, a - W / 2 - e, a + W / 2 + e, z - .17, z, D - .3, D + vv, CORDON, b, 1.0, 'fisa')
    with g.aparte():
        g.cajita(fr, a - W / 2, a + W / 2, .30, .345, dv - .04, D - .28, CORDON, b, 'a')      # umbral, entre el escalón y las hojas
    # columnas
    for sg in (-1, 1):
        ax = a + sg * EJE_COL
        dc = D + .44
        g.caja(fr, ax - .36, ax + .36, 0, .78, D, dc + .36, MOLDURA, b, 1.0, 'fisa')
        g.caja(fr, ax - .39, ax + .39, 0, .14, D, dc + .39, MOLDURA, b, 1.0, 'fisa')
        g.extr(fr, ax - .39, ax + .39, [(dc + .36, .70), (dc + .40, .74), (dc + .40, .82), (D, .84)], MOLDURA, b, 1.0, tapas=(True, True))
        c = fr.P(ax, 0, dc)[:2]
        pf = [(.30, .82), (.30, .90), (.315, .92), (.315, .98), (.27, 1.01), (.27, 1.05), (.29, 1.07), (.29, 1.12), (.235, 1.16), (.237, 1.5), (.238, 1.9), (.236, 2.35), (.232, 2.8), (.224, 3.25), (.214, 3.65), (.205, 4.02), (.205, 4.06), (.23, 4.08), (.23, 4.12), (.205, 4.14), (.205, 4.24), (.22, 4.25), (.22, 4.27), (.262, 4.31), (.285, 4.36)]
        g.torno(c, pf, MOLDURA, b, 28)
        # reservan su lugar en el mapa de luz del capitel viejo, que era un cubo: no se dibujan
        n = len(g.L)
        g.caja(fr, ax - .31, ax + .31, 4.36, 4.46, dc - .31, dc + .31, MOLDURA, b, 1.0, 'fisb')
        g.caja(fr, ax - .33, ax + .33, 4.46, 4.92, D, dc + .33, MOLDURA, b, 1.0, 'fisb')
        ocultar(g, n)
        entablamento(g, fr, ax, D, dc, b)
        # pilastra detrás
        g.caja(fr, ax - .30, ax + .30, .84, 4.46, D, D + .09, MURO, b, 1.0, 'fis')
    # ménsulas entre columnas para el balcón
    # apliques encendidos a cada lado
    for sg in (-1, 1):
        ax = a + sg * (W / 2 + 1.32)
        aplique(g, fr, ax, 2.55, D, b)


def ocultar(g, desde):
    """Paños que ya no se ven. Siguen en la lista para que el mapa de luz calculado sirva sin moverse; hornear.py no los dibuja."""
    for p in g.L[desde:]:
        p['oculto'] = True


def entablamento(g, fr, ax, d0, dc, bay):
    """Lo que hay entre la columna y el balcón: ábaco, arquitrabe de dos fajas, friso, cornisa y una ménsula maciza."""
    with g.aparte():
        m = .30
        g.resalto(fr, ax - m, ax + m, d0, dc + m, [(-.03, 4.36), (0, 4.36), (0, 4.425), (.012, 4.43), (.028, 4.455), (.028, 4.48)], MOLDURA, bay)
        g.cajita(fr, ax - m - .028, ax + m + .028, 4.40, 4.48, d0, dc + m + .028, MOLDURA, bay, 'a')
        m = .215                     # a plomo con el cuello de la columna
        g.resalto(fr, ax - m, ax + m, d0, dc + m, [(0, 4.48), (0, 4.58), (.014, 4.584), (.014, 4.69), (.04, 4.70), (.04, 4.73), (.0, 4.735), (.0, 4.885),
                                                   (.022, 4.89), (.05, 4.93), (.13, 4.935), (.13, 4.985), (.142, 4.99), (.165, 5.025), (.165, 5.045)], MOLDURA, bay)
        g.cajita(fr, ax - m - .165, ax + m + .165, 5.0, 5.045, d0, dc + m + .165, MOLDURA, bay, 'a')
        z, m = 5.045, .17
        ese = [(0, 0), (.70, 0), (.765, .015), (.80, .06), (.795, .11), (.765, .145), (.755, .18), (.775, .225), (.83, .262), (.90, .285), (.935, .315), (.94, .355), (.92, .385), (.92, .445), (0, .445)]
        g.prisma(fr, [(d, z + q) for d, q in ese], ax - m, ax + m, MOLDURA, bay)
        filete = [(.10, .04), (.70, .04), (.745, .065), (.74, .10), (.70, .15), (.70, .20), (.735, .26), (.80, .305), (.86, .33), (.86, .36), (.10, .36)]
        g.prisma(fr, [(d, z + q) for d, q in filete], ax - m - .018, ax + m + .018, MOLDURA, bay)


def aplique(g, fr, a, z, d, bay):
    g.barra(fr.P(a, z + .3, d), fr.P(a, z + .3, d + .26), .03, .03, HIERRO, bay)
    c = fr.P(a, z, d + .26)
    g.torno(c[:2], [(.03, z - .16), (.075, z - .12), (.095, z + .10)], LAMPARA, bay, 6, suave=False)
    g.torno(c[:2], [(.12, z + .10), (.05, z + .20), (.02, z + .30)], HIERRO, bay, 6, suave=False)
    g.torno(c[:2], [(.0, z - .22), (.04, z - .17), (.08, z - .125)], HIERRO, bay, 6, suave=False)


# ---------------------------------------------------------------- pisos altos
def pisos(g, V):
    rng = np.random.default_rng(21)
    cor = ['par', 'entero', None, 'medio', 'par', 'entero']
    for fr, n, nom in ((FB, NB, 'B'), (FA, NA, 'A')):
        ejes = [MARG + BW * (i + .5) for i in range(n)]
        # planta baja correspondiente (para saber qué vano ilumina el fondo del balcón)
        pb = [v['id'] for v in V.lista if v['tipo'] == 'pb']
        pb = pb[:NB] if nom == 'B' else pb[NB:NB + NA]
        niveles = []
        for piso, (z0, w, h, z_sup) in enumerate(((Z1, 1.42, 3.02, Z2), (Z2, 1.36, 2.72, Z3), (Z3, 1.26, 2.42, Z_ENT))):
            fila = []
            for i, a in enumerate(ejes):
                b = V.nuevo('piso%d' % (piso + 1), fr.P(a, z0 + h / 2, 0))
                fila.append(b)
            niveles.append(fila)
            hs = [(a - w / 2, a + w / 2, z0, z0 + h, fila[i]) for i, a in enumerate(ejes)]
            franja_por_paño(g, fr, ejes, fila, z0 if piso else Z_PB + .35, z_sup, hs)
            for i, a in enumerate(ejes):
                b = fila[i]
                per = float(rng.choice([0, 0, 0, .22, .4, .62])) if piso != 2 else 0.0
                cu = cor[int(rng.integers(0, len(cor)))]
                ventana(g, fr, a, z0, w, h, b, persiana=per, cortina=cu, fuerza=float(rng.uniform(.75, 1.2)))
                abajo = pb[i] if piso == 0 else niveles[piso - 1][i]
                if piso == 0:
                    guarnicion(g, fr, a, w, z0, z0 + h, b, .2)
                    clave(g, fr, a, z0 + h - .05, z0 + h + .36, b, .02, .19, .30, .15)
                    guirnalda(g, fr, a, w * .5 - .10, z0 + h + .47, b)
                elif piso == 1:
                    guarnicion(g, fr, a, w, z0, z0 + h, b, .18)
                    clave(g, fr, a, z0 + h - .04, z0 + h + .30, b, .015, .16, .25, .13)
                    balcon(g, fr, a, z0, 2.36, .74, b, abajo, mensulas=(-1.03, 1.03), alto_m=.74)
                else:
                    guarnicion(g, fr, a, w, z0, z0 + h, b, .15, .045)
                    clave(g, fr, a, z0 + h - .03, z0 + h + .26, b, .01, .15, .23, .11)
                    balcon(g, fr, a, z0, 2.12, .58, b, abajo, mensulas=(-.93, .93), alto_m=.60, medallon=False)
                    postigos(g, fr, a, w, z0, h, b, rng)
        # balcón corrido del primer piso
        z = Z1
        ini, fin = (.34, fr.L) if nom == 'A' else (0.0, fr.L - .34)
        largo = fin - ini
        ac = (ini + fin) / 2
        men = []
        for i in range(n):
            men += [ejes[i] - .82 - ac, ejes[i] + .82 - ac]
        balcon_corrido(g, fr, ac, z, largo, .92, niveles[0], pb, ejes, men, nom)
        # pilastras
        xs = [.33] + [MARG + BW * i for i in range(1, n)] + [fr.L - .33]
        for k, x in enumerate(xs):
            pilastra(g, fr, x, Z1, Z_ENT, .5, .11, 0)
        # cintas entre pisos
        for z in (Z2 - .30, Z3 - .28):
            pr = [(0, z), (.04, z), (.05, z + .06), (.09, z + .09), (.09, z + .15), (0, z + .17)]
            borde = [0] + [x for x in xs[1:-1]] + [fr.L]
            for i in range(n):
                a0 = (xs[i] + .25); a1 = (xs[i + 1] - .25)
                g.extr(fr, a0, a1, pr, MOLDURA, niveles[0 if z < Z2 else 1][i], 1.0)
    ochava(g, V)


def franja_por_paño(g, fr, ejes, ids, z0, z1, hs):
    n = len(ejes)
    for i, a in enumerate(ejes):
        x0 = 0.0 if i == 0 else MARG + BW * i
        x1 = fr.L if i == n - 1 else MARG + BW * (i + 1)
        franja(g, fr, x0, x1, z0, z1, 0.0, [hs[i]], MURO, ids[i])


def postigos(g, fr, ac, w, z0, h, bay, rng):
    """Celosías de madera: abiertas contra el muro o entornadas."""
    lw = .40
    est = rng.choice(['abierto', 'abierto', 'abierto', 'entornado'])

    def gira(a, d, s, tope):
        """Bisagra en (a, d); s: para qué lado queda la hoja. El ángulo positivo la despega del muro."""
        o, u, n = fr.P(a, 0, d), fr.P(a + s, 0, d), fr.P(a, 0, d + 1)
        p, q = u - o, n - o
        g.mueve(t='hoja', x=round(float(o[0]), 3), y=round(float(o[1]), 3), a=round(tope * float(np.sign(p[0] * q[1] - p[1] * q[0])), 2))

    for s in (-1, 1):
        if est == 'abierto':
            x0 = ac + s * (w / 2 + .15 + .02) if s > 0 else ac - w / 2 - .17 - lw
            gira(x0 if s > 0 else x0 + lw, .075, s, .9)
            hoja_postigo(g, fr, x0, x0 + lw, z0 + .03, z0 + h, .075, bay)
        else:
            x0 = ac + .01 if s > 0 else ac - w / 2 + .02
            gira(x0 + w / 2 - .03 if s > 0 else x0, -.10, -s, .95)
            hoja_postigo(g, fr, x0, x0 + w / 2 - .03, z0 + .03, z0 + h - .02, -.10, bay)
        g.mueve()


def hoja_postigo(g, fr, a0, a1, z0, z1, d, bay):
    e, m = .035, .055
    for (x0, x1, y0, y1) in ((a0, a0 + m, z0, z1), (a1 - m, a1, z0, z1), (a0 + m, a1 - m, z0, z0 + .10), (a0 + m, a1 - m, z1 - .08, z1), (a0 + m, a1 - m, (z0 + z1) / 2 - .04, (z0 + z1) / 2 + .04)):
        g.cajita(fr, x0, x1, y0, y1, d, d + e, POSTIGO, bay, 'fisab')
    for (y0, y1) in ((z0 + .10, (z0 + z1) / 2 - .04), ((z0 + z1) / 2 + .04, z1 - .08)):
        n = int((y1 - y0) / .085)
        pr = []
        for k in range(n):
            z = y0 + (y1 - y0) * k / n
            pr += [(d + .028, z), (d + .006, z + (y1 - y0) / n * .96)]
        g.extr(fr, a0 + m, a1 - m, pr, POSTIGO, bay, .9)


def balcon_corrido(g, fr, ac, z, largo, vuelo, arriba, abajo, ejes, men, nom):
    n = len(ejes)
    # losa: se parte por paño para que cada tramo responda a su ventana
    a0, a1 = ac - largo / 2, ac + largo / 2
    cortes = [a0] + [MARG + BW * i for i in range(1, n)] + [a1]
    pr = [(-0.10, -.24), (-0.03, -.20), (-0.03, -.16), (0.02, -.13), (0.04, -.075), (0.06, -.055), (0.06, 0.0)]
    for i in range(n):
        x0, x1 = cortes[i], cortes[i + 1]
        g.extr(fr, x0, x1, [(vuelo + o, z + q) for o, q in pr], MOLDURA, arriba[i], 1.0)
        A = np.array([x0, x1])
        g.grilla(fr.P(A[:, None], z, np.array([vuelo + .06, -.02])[None, :]), AZOTEA, arriba[i], 1.0)
        g.grilla(fr.P(A[:, None], z - .24, np.array([-.02, vuelo - .10])[None, :]), MOLDURA, abajo[i], 1.0)
    # cabezas
    for x, inv in ((a0, 0), (a1, 1)):
        cont = [(0, -.24)] + [(vuelo + o, q) for o, q in pr] + [(0, 0)]
        g.poligono([fr.P(x, z + q, d) for d, q in cont], MOLDURA, arriba[0 if not inv else -1], invertir=bool(inv))
    for i in range(n):
        x0, x1 = cortes[i], cortes[i + 1]
        cam = [(x0, vuelo), (x1, vuelo)]
        reja_recta(g, fr, x0, x1, vuelo - .07, z, arriba[i], izq=(i == 0 and nom == 'A'), der=(i == n - 1 and nom == 'B'))
    for m in men:
        i = min(range(n), key=lambda k: abs(ejes[k] - ac - m))
        mensula(g, fr, ac + m, z - .24, vuelo * .84, .62, abajo[i], .2, d=.12)
    # friso liso detrás
    for i in range(n):
        x0 = 0 if i == 0 else cortes[i]
        x1 = fr.L if i == n - 1 else cortes[i + 1]
        g.extr(fr, x0, x1, FRISO, MOLDURA, abajo[i], 1.0, inglete=(TG if (i == 0 and nom == 'A') else 0, TG if (i == n - 1 and nom == 'B') else 0))


def reja_recta(g, fr, x0, x1, d, z, bay, izq=False, der=False, alto=0.98):
    L = x1 - x0
    P = lambda a, zz, dd=d: fr.P(a, zz, dd)
    for zz, an, al in ((alto, .058, .036), (alto - .15, .022, .022), (.09, .026, .026)):
        g.barra(P(x0, z + zz), P(x1, z + zz), an, al, HIERRO, bay)
    med = [x0 + L * k for k in (.25, .75)]
    rm = .24
    n = int(round(L / .135))
    for i in range(n):
        a = x0 + L * (i + .5) / n
        if min(abs(a - m) for m in med) < rm * .92:
            continue
        g.barra(P(a, z + .10), P(a, z + alto - .15), .024, .024, HIERRO, bay, arriba=(0, 1, 0))
    na = int(round(L / .155))
    for i in range(na):
        aro(g, fr, 0, (x0 + L * (i + .5) / na, d), (1, 0), z + alto - .083, .054, .009, bay, 8, 4)
    zc = z + (.10 + alto - .15) / 2
    for m in med:
        aro(g, fr, 0, (m, d), (1, 0), zc, rm, .013, bay, 18, 4)
        aro(g, fr, 0, (m, d), (1, 0), zc, rm * .42, .011, bay, 12, 4)
        for th in np.linspace(0, 2 * math.pi, 8, endpoint=False) + math.pi / 8:
            g.barra(P(m + rm * .42 * math.cos(th), zc + rm * .42 * math.sin(th)), P(m + rm * math.cos(th), zc + rm * math.sin(th)), .014, .014, HIERRO, bay, arriba=(.1, .2, 1))
        for a, b in ((z + .10, zc - rm), (zc + rm, z + alto - .15)):
            g.barra(P(m, a), P(m, b), .024, .024, HIERRO, bay, arriba=(0, 1, 0))
    for k in (0, .5, 1):
        a = x0 + L * k
        g.barra(P(a, z), P(a, z + alto + .05), .045, .045, HIERRO, bay, arriba=(0, 1, 0), tapas=True)
    for lado, x in ((izq, x0), (der, x1)):
        if lado:
            for zz, an, al in ((alto, .058, .036), (alto - .15, .022, .022), (.09, .026, .026)):
                g.barra(P(x, z + zz), P(x, z + zz, 0), an, al, HIERRO, bay)
            for k in range(1, 7):
                dd = d * k / 7
                g.barra(P(x, z + .10, dd), P(x, z + alto - .15, dd), .024, .024, HIERRO, bay, arriba=(0, 1, 0))
            for k in range(6):
                dd = d * (k + .5) / 6
                aro(g, fr, x, (0, dd), (0, 1), z + alto - .083, .054, .009, bay, 8, 4)


def ochava(g, V):
    fr, a = FO, LO / 2
    prev = g.puerta_id
    for piso, (z0, w, h, z_sup) in enumerate(((Z1, 1.62, 3.10, Z2), (Z2, 1.52, 2.80, Z3), (Z3, 1.42, 2.46, Z_ENT))):
        b = V.nuevo('ochava%d' % (piso + 1), fr.P(a, z0 + h / 2, 0))
        # vano central con arco + dos laterales angostos
        wl, sep = .62, .42
        fl = w / 2 if piso == 0 else (.30 if piso == 1 else 0.0)
        zs = z0 + h - fl
        lat = [a - w / 2 - sep - wl / 2, a + w / 2 + sep + wl / 2]
        hl = h - (.55 if piso == 0 else .3 if piso == 1 else 0)
        top = max(z0 + h, z0 + hl)
        z_ini = Z_PB + .35 if piso == 0 else z0
        xs = [0, lat[0] - wl / 2, lat[0] + wl / 2, a - w / 2, a + w / 2, lat[1] - wl / 2, lat[1] + wl / 2, LO]
        for i in (0, 2, 4, 6):
            g.cuad(fr, xs[i], xs[i + 1], z_ini, z_sup, 0, MURO, b, 1.2)
        for l in lat:
            if z_ini < z0:
                g.cuad(fr, l - wl / 2, l + wl / 2, z_ini, z0, 0, MURO, b, 1.2)
            g.cuad(fr, l - wl / 2, l + wl / 2, z0 + hl, z_sup, 0, MURO, b, 1.2)
        if z_ini < z0:
            g.cuad(fr, a - w / 2, a + w / 2, z_ini, z0, 0, MURO, b, 1.2)
        cur = curva_dintel(a, w, zs, fl, 20)
        Q = np.zeros((len(cur), 2, 3))
        for k, (p, q) in enumerate(cur):
            Q[k, 0], Q[k, 1] = fr.P(p, q, 0), fr.P(p, z_sup, 0)
        g.grilla(Q, MURO, b, 1.2)
        ventana(g, fr, a, z0, w, zs - z0, b, flecha=fl, hojas=2, trav=None if fl == 0 else .985, filas=(.33, .66), cortina='par', n_arco=20, fuerza=1.15, cuartos=False)
        for l in lat:
            ventana(g, fr, l, z0, wl, hl, b, hojas=1, trav=.78, filas=(.33, .66), cortina=('entero' if piso != 1 else None), cuartos=False)
            guarnicion(g, fr, l, wl, z0, z0 + hl, b, .13, .05)
            if piso < 2:
                cornisita(g, fr, l, wl + .4, z0 + hl + .16, b, .20, .20)
        ancho_c = w + 2 * sep + 2 * wl
        cuarto(g, fr, a, ancho_c, z0, top, .30, b, hondo=2.6, extra=.25, fuerza=1.7)
        if fl > 0:
            # arquivolta
            v, f = [], []
            for i, (p, q) in enumerate(cur):
                rad = unit(np.array([p - a, q - (zs + fl - (w * w / 4 + fl * fl) / (2 * fl))]))
                k = len(v)
                e = .17
                v += [fr.P(p, q, 0), fr.P(p, q, .06), fr.P(p + rad[0] * e, q + rad[1] * e, .06), fr.P(p + rad[0] * (e + .03), q + rad[1] * (e + .03), .10), fr.P(p + rad[0] * (e + .06), q + rad[1] * (e + .06), .10), fr.P(p + rad[0] * (e + .06), q + rad[1] * (e + .06), 0)]
                if i:
                    r = k - 6
                    f += [(r + j, k + j, k + j + 1, r + j + 1) for j in range(5)]
            g.pieza(v, f, MOLDURA, b)
            for s in (-1, 1):
                x0, x1 = sorted((a + s * w / 2, a + s * (w / 2 + .17)))
                g.cajita(fr, x0, x1, z0, zs, 0, .06, MOLDURA, b, 'fis')
        else:
            guarnicion(g, fr, a, w, z0, z0 + h, b, .16)
        clave(g, fr, a, z0 + h - .06, z0 + h + .36, b, 0, .2, .32, .17)
        if piso == 1:
            cornisita(g, fr, a, w + .7, z0 + h + .34, b, .26, .22)
        # balcones con frente curvo
        if piso == 0:
            balcon(g, fr, a, z0, 4.45, .86, b, prev, curva=.52, mensulas=(0, 0), d=0.0, alto_m=.5)
            del g.V[-4:]           # sus ménsulas son las de las columnas: ver entablamento()
        elif piso == 1:
            balcon(g, fr, a, z0, 4.05, .62, b, prev, curva=.42, mensulas=(-1.5, -.55, .55, 1.5))
        else:
            balcon(g, fr, a, z0, 3.7, .50, b, prev, curva=.30, mensulas=(-1.35, -.5, .5, 1.35), alto_m=.5)
        prev = b
        for x in (.36, LO - .36):
            pass
    for x in (.36, LO - .36):
        pilastra(g, fr, x, Z1, Z_ENT, .56, .11, 0)
    g.extr(fr, 0, LO, FRISO, MOLDURA, g.puerta_id, 1.0, inglete=(TG, TG))


# ---------------------------------------------------------------- remate
def remate(g, V):
    linea = [P0, P1, P2, P3]
    z = Z_ENT
    pr = [(0, z - .04), (.13, z), (.13, z + .15), (.16, z + .17), (.16, z + .32), (.21, z + .36), (.21, z + .40), (.09, z + .42), (.09, z + .82), (.13, z + .84), (.19, z + .90), (.22, z + .94),
          (.22, z + 1.08), (.36, z + 1.10), (.42, z + 1.16), (.98, z + 1.16), (1.01, z + 1.18), (1.01, z + 1.34), (1.06, z + 1.37), (1.12, z + 1.46), (1.18, z + 1.52), (1.18, z + 1.56), (.3, z + 1.60), (-.25, z + 1.60)]
    g.barrido(linea, pr, MOLDURA, 0, 1.15)
    for fr, inv in ((FB, 0), (FA, 1)):
        x = 0 if not inv else fr.L
        cont = [(-.25, z - .04)] + pr
        g.poligono([fr.P(x, q, p) for p, q in cont], MOLDURA, 0, invertir=bool(inv))
    # dentículos y modillones
    for fr in (FB, FO, FA):
        n = int(fr.L / .30)
        for i in range(n):
            a = fr.L * (i + .5) / n
            g.cajita(fr, a - .075, a + .075, z + .935, z + 1.085, .20, .335, MOLDURA, 0, 'fisb')
        n = max(4, int(round((fr.L - .5) / .82)))
        for i in range(n + 1):
            a = .25 + (fr.L - .5) * i / n
            g.prisma(fr, [(.36, z + .99), (.55, z + 1.0), (.80, z + 1.05), (.92, z + 1.03), (.95, z + 1.09), (.95, z + 1.16), (.36, z + 1.16)], a - .085, a + .085, MOLDURA, 0)
    # balaustrada
    zb = Z_COR
    for fr, n in ((FB, NB), (FA, NA)):
        xs = [.30] + [MARG + BW * i for i in range(1, n)] + [fr.L - .30]
        g.extr(fr, 0, fr.L, [(.17, zb), (.17, zb + .20), (.13, zb + .24)], MOLDURA, 0, 1.0)
        g.extr(fr, 0, fr.L, [(-.15, zb + .24), (-.15, zb + .20), (-.15, zb)][::-1], MOLDURA, 0, .6)
        A = np.array([0, fr.L])
        g.grilla(fr.P(A[:, None], zb + .24, np.array([.13, -.15])[None, :]), MOLDURA, 0, 1.0)
        rb = [(-.17, zb + .86), (.15, zb + .86), (.19, zb + .90), (.19, zb + .98), (.16, zb + 1.02), (-.18, zb + 1.02), (-.18, zb + .86)]
        g.extr(fr, 0, fr.L, rb, MOLDURA, 0, 1.0)
        for x in xs:
            g.caja(fr, x - .27, x + .27, zb, zb + 1.04, -.21, .23, MOLDURA, 0, 1.0, 'fis')
            g.extr(fr, x - .31, x + .31, [(-.24, zb + 1.02), (.25, zb + 1.02), (.27, zb + 1.06), (.27, zb + 1.12), (-.26, zb + 1.14)], MOLDURA, 0, 1.0, tapas=(True, True))
            copon(g, fr.P(x, 0, .0)[:2], zb + 1.13)
        for x0, x1 in zip(xs[:-1], xs[1:]):
            u0, u1 = x0 + .27, x1 - .27
            m = int(round((u1 - u0) / .25))
            for k in range(m):
                a = u0 + (u1 - u0) * (k + .5) / m
                balaustre(g, fr.P(a, 0, 0)[:2], zb + .24, .62)
    fr = FO
    # en la ochava el pretil es macizo, con un escudo
    g.extr(fr, .4, LO - .4, [(.17, zb), (.17, zb + .16), (.12, zb + .20), (.12, zb + .34), (.17, zb + .38), (.17, zb + .46), (.14, zb + .50), (-.2, zb + .50)], MOLDURA, 0, 1.0)
    for x in (.36, LO - .36):
        g.caja(fr, x - .3, x + .3, zb, zb + 1.08, -.2, .24, MOLDURA, 0, 1.0, 'fisa')
        copon(g, fr.P(x, 0, .0)[:2], zb + 1.08)
    mansarda(g, V)
    torre(g, V)


def balaustre(g, c, z, h):
    pf = [(.075, 0), (.075, .05), (.045, .07), (.04, .11), (.062, .17), (.082, .25), (.072, .34), (.044, .44), (.036, .50), (.055, .54), (.055, .57), (.07, .58), (.07, .62)]
    k = h / .62
    g.torno(c, [(r, z + q * k) for r, q in pf], MOLDURA, 0, 8)


def copon(g, c, z, k=1.0):
    pf = [(.13, 0), (.13, .05), (.06, .09), (.05, .16), (.10, .22), (.19, .34), (.21, .44), (.17, .50), (.20, .53), (.17, .56), (.10, .62), (.05, .68), (.04, .74), (.055, .78), (.03, .83), (.0, .86)]
    g.torno(c, [(r * k, z + q * k) for r, q in pf], MOLDURA, 0, 12)


def mansarda(g, V):
    linea = [P0, P1, P2, P3]
    z0, z1 = Z_COR + .05, Z_MAN
    d0, d1 = -.62, -1.72
    n = 11
    pr = []
    for k in range(n):
        t0, t1 = k / n, (k + 1) / n
        z_a, z_b = z0 + (z1 - z0) * t0, z0 + (z1 - z0) * t1
        da, db = d0 + (d1 - d0) * t0, d0 + (d1 - d0) * t1
        pr += [(da + .045, z_a), (db + .045 - .028, z_b)]
    g.barrido(linea, pr, PIZARRA, 0, 1.0)
    for p in g.L[-3:]:
        p['cala'] = (CT[0], CT[1], RT - .03)      # la torre atraviesa el techo: adentro del tambor no hay pizarra
    # cumbrera
    pr = [(d1 + .0, z1 - .02), (d1 + .12, z1), (d1 + .14, z1 + .08), (d1 + .08, z1 + .16), (d1 + .10, z1 + .20), (d1 - .10, z1 + .24), (d1 - .22, z1 + .10), (d1 - .22, z1 - .1)]
    g.barrido(linea, pr, MOLDURA, 0, 1.0)
    # crestería de hierro
    for fr in (FB, FA):
        a0, a1 = (0, fr.L - 1.6) if fr is FB else (1.6, fr.L)
        g.barra(fr.P(a0, z1 + .27, d1), fr.P(a1, z1 + .27, d1), .02, .02, HIERRO, 0)
        g.barra(fr.P(a0, z1 + .47, d1), fr.P(a1, z1 + .47, d1), .02, .02, HIERRO, 0)
        m = int((a1 - a0) / .30)
        for k in range(m + 1):
            a = a0 + (a1 - a0) * k / m
            g.barra(fr.P(a, z1 + .22, d1), fr.P(a, z1 + .62, d1), .016, .016, HIERRO, 0, arriba=(0, 1, 0))
            if k < m:
                am = a + (a1 - a0) / m / 2
                aro(g, fr, 0, (am, d1), (1, 0), z1 + .37, .085, .010, 0, 8, 4)
    # buhardillas
    for fr, n_ in ((FB, NB), (FA, NA)):
        for i in range(n_):
            a = MARG + BW * (i + .5)
            b = V.nuevo('buhardilla', fr.P(a, 20.3, -.6))
            buhardilla(g, fr, a, Z_COR + .62, b)
    # testeros de la mansarda sobre las medianeras
    for fr, x, inv in ((FB, 0, 0), (FA, FA.L, 1)):
        cont = [(d1 - 1.2, Z_COR - .2), (.0, Z_COR - .2), (.0, Z_COR + 1.35), (-.35, Z_COR + 1.5), (d1 + .35, z1 + .52), (d1 - 1.2, z1 + .52)]
        a0, a1 = (x - .02, x + .26) if not inv else (x - .26, x + .02)
        g.prisma(fr, cont, a0, a1, MURO, 0)


def buhardilla(g, fr, a, z0, b):
    w, h, fl = .80, 1.22, .40
    d = -.52
    W = 1.24
    zs = z0 + h
    alto = zs + fl + .16
    g.cuad(fr, a - W / 2, a - w / 2, z0 - .3, zs, d, MOLDURA, b)
    g.cuad(fr, a + w / 2, a + W / 2, z0 - .3, zs, d, MOLDURA, b)
    g.cuad(fr, a - w / 2, a + w / 2, z0 - .3, z0, d, MOLDURA, b)
    cur = curva_dintel(a, w, zs, fl, 12)
    ext = curva_dintel(a, W, zs, fl + .22, 12)
    Q = np.zeros((13, 2, 3))
    for k in range(13):
        Q[k, 0], Q[k, 1] = fr.P(cur[k][0], cur[k][1], d), fr.P(ext[k][0], ext[k][1], d)
    g.grilla(Q, MOLDURA, b)
    for s in (-1, 1):
        x = a + s * W / 2
        z_ = np.array([z0 - .3, zs])
        dd = [d, d - 1.0]
        if s < 0:
            g.cuad4(fr.P(x, z_[0], dd[1]), fr.P(x, z_[0], dd[0]), fr.P(x, z_[1], dd[0]), fr.P(x, z_[1], dd[1]), PIZARRA, b)
        else:
            g.cuad4(fr.P(x, z_[0], dd[0]), fr.P(x, z_[0], dd[1]), fr.P(x, z_[1], dd[1]), fr.P(x, z_[1], dd[0]), PIZARRA, b)
    # techo curvo y moldura del frontón
    T = np.zeros((13, 2, 3))
    e2 = curva_dintel(a, W + .16, zs - .02, fl + .30, 12)
    for k in range(13):
        T[k, 0], T[k, 1] = fr.P(e2[k][0], e2[k][1], d + .16), fr.P(e2[k][0], e2[k][1], d - 1.35)
    g.grilla(T, PIZARRA, b, 1.0, suave=True)
    v, f = [], []
    e1 = curva_dintel(a, W - .04, zs - .02, fl + .19, 12)
    for k in range(13):
        q = len(v)
        v += [fr.P(e1[k][0], e1[k][1], d), fr.P(e1[k][0], e1[k][1], d + .10), fr.P((e1[k][0] + e2[k][0]) / 2, (e1[k][1] + e2[k][1]) / 2, d + .16), fr.P(e2[k][0], e2[k][1], d + .16)]
        if k:
            r = q - 4
            f += [(r + j, q + j, q + j + 1, r + j + 1) for j in range(3)]
    g.pieza(v, f, MOLDURA, b)
    g.extr(fr, a - W / 2 - .06, a + W / 2 + .06, [(d, z0 - .10), (d + .10, z0 - .10), (d + .12, z0 - .02), (d - .02, z0)], MOLDURA, b, 1.0, tapas=(True, True))
    ventana(g, fr, a, z0, w, h, b, d=d, prof=.2, flecha=fl, hojas=2, trav=None, filas=(.4, .8), cortina='par' if b % 2 else None, hondo=1.3, zocalo=.14, fuerza=.8, n_arco=12, cuartos=False)
    cuarto(g, fr, a, w, z0, zs + fl, .2 - d, b, hondo=1.4, extra=.12, alto=.02, fuerza=.7)


def torre(g, V):
    ang = math.radians(225)
    fr = Tambor(CT, RT, ang, .36)
    vuelta = 2 * math.pi * RT
    # zócalo del tambor
    pf = lambda pts: pts
    corona = lambda pr, mat, dens=1.0, partes=8, bay=0: [g.extr(fr, vuelta * (i - .5) / partes, vuelta * (i + .5) / partes, pr, mat, bay, dens, suave=True) for i in range(partes)]
    z = Z_TAM
    corona([(.16, z - .3), (.16, z + .60), (.10, z + .68), (.0, z + .72)], MOLDURA)
    z0, h, w, fl = z + .86, 1.46, 1.02, .50
    zs = z0 + h
    zt = Z_CUP - .56
    ids = []
    for i in range(8):
        nL, nV, nG = len(g.L), len(g.V), len(g.vidrios)
        a = vuelta * i / 8
        vis = i in (0, 1, 2, 6, 7)
        b = V.nuevo('tambor' if vis else 'tambor_fondo', fr.P(a, z0 + .8, 0))
        ids.append(b)
        a0, a1 = a - vuelta / 16, a + vuelta / 16
        g.cuad(fr, a0, a - w / 2, z + .7, zt, 0, MURO, b)
        g.cuad(fr, a + w / 2, a1, z + .7, zt, 0, MURO, b)
        g.cuad(fr, a - w / 2, a + w / 2, z + .7, z0, 0, MURO, b)
        cur = curva_dintel(a, w, zs, fl, 14)
        Q = np.zeros((15, 2, 3))
        for k, (p, q) in enumerate(cur):
            Q[k, 0], Q[k, 1] = fr.P(p, q, 0), fr.P(p, zt, 0)
        g.grilla(Q, MURO, b, 1.0, suave=True)
        if vis:
            ventana(g, fr, a, z0, w, h, b, prof=.24, flecha=fl, hojas=2, trav=.98, filas=(.45,), hondo=1.5, cuartos=False, n_arco=14, zocalo=.12)
        v, f = [], []
        for k, (p, q) in enumerate(cur):
            rad = unit(np.array([p - a, q - zs + 1e-6]))
            m = len(v)
            v += [fr.P(p, q, 0), fr.P(p, q, .05), fr.P(p + rad[0] * .13, q + rad[1] * .13, .05), fr.P(p + rad[0] * .15, q + rad[1] * .15, .08), fr.P(p + rad[0] * .18, q + rad[1] * .18, .08), fr.P(p + rad[0] * .18, q + rad[1] * .18, 0)]
            if k:
                r = m - 6
                f += [(r + j, m + j, m + j + 1, r + j + 1) for j in range(5)]
        g.pieza(v, f, MOLDURA, b)
        clave(g, fr, a, zs + fl - .05, zt - .02, b, 0, .15, .22, .13)
        # media columna entre vanos
        c = fr.P(a1, 0, .06)[:2]
        g.torno(c, [(.20, z + .72), (.20, z + .84), (.215, z + .86), (.215, z + .91), (.165, z + .96), (.165, z + 1.7), (.145, zt - .30), (.145, zt - .24), (.17, zt - .22), (.145, zt - .20), (.145, zt - .14), (.20, zt - .05), (.20, zt)], MOLDURA, b, 14)
        if i:
            # sólo la ventana del frente entra entera sobre la mansarda. Las demás, cortadas por el techo, se cambian
            # por una pared lisa; quedan las dos medias columnas que se ven (la última pieza de los paños 0 y 7)
            ocultar(g, nL)
            del g.V[nV:len(g.V) - (i == 7)], g.vidrios[nG:]
    pared_ciega(g, fr, vuelta, z + .70, zt, ids)
    with g.aparte():
        visillo(g, fr, -w / 2 + .02, w / 2 - .02, z0 + .02, zs + fl - .02, -.24 - .05, ids[0], 9)
    # interior de la torre: un cilindro hueco con la luz al centro
    n = 24
    P = np.zeros((n + 1, 2, 3))
    for i in range(n + 1):
        th = -2 * math.pi * i / n
        r = RT - .30
        P[i, 0] = v3(CT[0] + r * .28 * math.cos(th), CT[1] + r * .28 * math.sin(th), z + .3)
        P[i, 1] = v3(CT[0] + r * .28 * math.cos(th), CT[1] + r * .28 * math.sin(th), zt)
    g.grilla(P[::-1], INTERIOR, ids[0], .3, suave=True)
    c = fr.P(0, 0, -1.15)
    t = unit(fr.P(.1, 0, 0) - fr.P(0, 0, 0))
    nn = np.array([t[1], -t[0], 0])
    s = .3
    zz = zt - .1
    g.focos.append(dict(bay=ids[0], fuerza=.9, pts=[c + t * -s + nn * -s + v3(0, 0, zz), c + t * s + nn * -s + v3(0, 0, zz), c + t * s + nn * s + v3(0, 0, zz), c + t * -s + nn * s + v3(0, 0, zz)]))
    # entablamento del tambor
    z = Z_CUP - .56
    corona([(.0, z - .02), (.10, z), (.10, z + .10), (.06, z + .12), (.06, z + .24), (.12, z + .28), (.17, z + .32), (.33, z + .33), (.33, z + .42), (.38, z + .49), (.38, z + .52), (.02, z + .62), (-.3, z + .62)], MOLDURA, 1.1)
    for k in range(56):
        a = vuelta * (k + .5) / 56
        g.cajita(fr, a - .06, a + .06, z + .23, z + .33, .09, .27, MOLDURA, 0, 'fisb')
    cupula(g, V, ids)


def pared_ciega(g, fr, vuelta, z0, z1, ids):
    """El tambor a los costados: pared lisa desde la media columna hasta donde la tapa el techo, y cerrada por atrás.
    La última columna de puntos sigue el corte con la mansarda, así la luz no se mezcla con lo que queda abajo de las tejas."""
    Z = np.linspace(z0, z1, 19)
    adentro = np.linalg.norm(CT - np.array([C / 2, C / 2]))            # del centro de la torre a la línea de la ochava
    v, f = [], []
    for lado, bay in ((1, ids[1]), (-1, ids[7])):
        v, f = [], []
        for zz in Z:
            t = min(max((zz - Z_COR - .05) / (Z_MAN - Z_COR - .05), 0), 1)
            corte = math.acos((adentro - (.62 + 1.10 * t)) / RT) * RT + .10
            A = list(np.linspace(vuelta / 16, corte, 17)) + [vuelta * k / 16 for k in (4, 6, 8)]
            v += [fr.P(lado * a, zz, 0) for a in (A if lado > 0 else A[::-1])]
        n = len(A)
        f = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(Z) - 1) for i in range(n - 1)]
        with g.aparte():
            g.pieza(v, f, MURO, bay, suave=True)


def cupula(g, V, ids):
    z0 = Z_CUP + .10
    ang = math.radians(225)
    # perfil peraltado
    H, R0, R1 = 3.75, 2.56, .62
    n = 17
    perfil = []
    for k in range(n + 1):
        t = k / n
        th = t * math.pi / 2 * .93
        r = R1 * t ** 2.2 + (R0 - R1 * t ** 2.2) * math.cos(th) ** .92
        perfil.append((r, z0 + H * (math.sin(th) / math.sin(math.pi / 2 * .93)) ** 1.02))
    pr = []
    for k in range(n):
        (r0, za), (r1, zb) = perfil[k], perfil[k + 1]
        pr += [(r0 + .034, za), (r1 + .010 if k < n - 1 else r1, zb)]
    fr = Tambor(CT, 0.0001, 0, 1)
    partes = 8
    for i in range(partes):
        m = 9
        th = np.linspace(ang + math.pi / 8 + 2 * math.pi * i / partes, ang + math.pi / 8 + 2 * math.pi * (i + 1) / partes, m)
        P = np.zeros((m, len(pr), 3))
        for a_, t in enumerate(th):
            for j, (r, z) in enumerate(pr):
                P[a_, j] = v3(CT[0] + r * math.cos(t), CT[1] + r * math.sin(t), z)
        g.grilla(P, PIZARRA, 0, 1.0, suave=True)
    # junquillo de asiento: tapa la rendija entre la cornisa y la primera pizarra, por donde se colaba la luz de adentro
    with g.aparte():
        g.torno(CT, [(R0 + .06, z0 - .05), (R0 + .085, z0 - .02), (R0 + .085, z0 + .02), (R0 + .06, z0 + .05), (R0 + .02, z0 + .055)], MOLDURA, 0, 48)
    # nervaduras
    for i in range(8):
        t = ang + math.pi / 8 + 2 * math.pi * i / 8
        dirr = np.array([math.cos(t), math.sin(t)]); tan = np.array([-dirr[1], dirr[0]])
        v, f = [], []
        for k, (r, z) in enumerate(perfil):
            w = .13 * (1 - .45 * k / n)
            c = CT + dirr * (r + .075)
            ci = CT + dirr * (r - .02)
            q = len(v)
            v += [v3(*(ci - tan * w), z), v3(*(c - tan * w * .8), z + .01), v3(*(c + tan * w * .8), z + .01), v3(*(ci + tan * w), z)]
            if k:
                p = q - 4
                f += [(p, p + 1, q + 1, q), (p + 1, p + 2, q + 2, q + 1), (p + 2, p + 3, q + 3, q + 2)]
        g.pieza(v, f, MOLDURA, 0)
    # ojos de buey
    for i in (0, 1, 7):
        t = ang + 2 * math.pi * i / 8
        dirr = np.array([math.cos(t), math.sin(t)]); tan = np.array([-dirr[1], dirr[0]])
        c = CT + dirr * 2.36
        o = c - tan * 3
        fr = Frente(o, c + tan * 3)
        b = ids[i]
        zc = z0 + .98
        a = 3.0
        r = .33
        N = 20
        for (r0, r1, s0, s1) in ((r, r + .09, .22, .27), (r + .09, r + .17, .22, .31)):
            v, f = [], []
            for k in range(N):
                th = 2 * math.pi * k / N
                q = len(v)
                c_, s_ = math.cos(th), math.sin(th)
                v += [fr.P(a + r0 * c_, zc + r0 * s_, -.1), fr.P(a + r0 * c_, zc + r0 * s_, s1), fr.P(a + r1 * c_, zc + r1 * s_, s1), fr.P(a + r1 * c_, zc + r1 * s_, -.6)]
                p, e = q, (q + 4) % (4 * N)
                f += [(e + j, p + j, p + j + 1, e + j + 1) for j in range(3)]
            g.pieza(v, f, MOLDURA, b)
        cont = [(a + r * math.cos(th), zc + r * math.sin(th)) for th in np.linspace(0, 2 * math.pi, 18, endpoint=False)]
        g.placa(fr, cont, .02, .05, LAMPARA, b)
        g.barra(fr.P(a - r, zc, .08), fr.P(a + r, zc, .08), .03, .03, MARCO, b)
        g.barra(fr.P(a, zc - r, .08), fr.P(a, zc + r, .08), .03, .03, MARCO, b, arriba=(0, 1, 0))
        fronton_ojo(g, fr, a, zc + r + .12, b)
    # linterna
    b = V.nuevo('farol', v3(CT[0], CT[1], 26.2))
    g.farol_id = b
    zl = perfil[-1][1]
    g.torno(CT, [(.70, zl - .12), (.80, zl - .06), (.80, zl + .06), (.74, zl + .10), (.74, zl + .16)], MOLDURA, b, 24)
    g.torno(CT, [(.74, zl + .16), (.0, zl + .17)], MOLDURA, b, 24)
    for i in range(8):
        t = ang + math.pi / 8 + 2 * math.pi * i / 8
        c = CT + .56 * np.array([math.cos(t), math.sin(t)])
        g.torno(c, [(.075, zl + .16), (.075, zl + .22), (.05, zl + .25), (.045, zl + 1.10), (.07, zl + 1.14), (.075, zl + 1.20)], MOLDURA, b, 8)
    g.torno(CT, [(.36, zl + .17), (.36, zl + 1.2)], LAMPARA, b, 16)
    g.torno(CT, [(.40, zl + 1.18), (.66, zl + 1.20), (.66, zl + 1.28), (.76, zl + 1.32), (.76, zl + 1.38), (.62, zl + 1.42)], MOLDURA, b, 24)
    pf = [(.60, zl + 1.42)]
    for k in range(1, 9):
        th = k / 8 * math.pi / 2
        pf.append((.60 * math.cos(th) + .05, zl + 1.42 + .62 * math.sin(th)))
    g.torno(CT, pf, PIZARRA, 0, 24)
    zt = zl + 2.04
    fin = ALTURA
    g.torno(CT, [(.09, zt - .03), (.09, zt + .04), (.05, zt + .08), (.05, zt + .14), (.12, zt + .20), (.15, zt + .29), (.12, zt + .38), (.045, zt + .44), (.035, zt + .55), (.06, zt + .60), (.03, zt + .66), (.004, fin)], LATON, 0, 12)


def fronton_ojo(g, fr, a, z, b):
    for s in (-1, 1):
        g.barra(fr.P(a + s * .52, z - .10, .14), fr.P(a, z + .16, .14), .34, .07, MOLDURA, b, tapas=True)


# ---------------------------------------------------------------- cuerpo, terraza y vecinos
def cuerpo(g):
    X1, Y1 = C + LA, C + LB
    F = FONDO_ALA
    zt = Z_MAN - .15
    # terraza (en L), por dentro de la mansarda
    i = 1.75
    g.cuad4(v3(i, i + 2.0, zt), v3(X1, i + 2.0, zt), v3(X1, F, zt), v3(i, F, zt), AZOTEA, 0, .7)
    g.cuad4(v3(i + 2.0, i, zt), v3(X1, i, zt), v3(X1, i + 2.0, zt), v3(i + 2.0, i + 2.0, zt), AZOTEA, 0, .7)
    g.cuad4(v3(i, F, zt), v3(F, F, zt), v3(F, Y1, zt), v3(i, Y1, zt), AZOTEA, 0, .7)
    # muros al contrafrente y medianeras
    muro = lambda p, q, z0, z1, dens=.5: g.cuad4(v3(*p, z0), v3(*q, z0), v3(*q, z1), v3(*p, z1), MURO, 0, dens)
    muro((X1, 0), (X1, F), 0, Z_COR)
    muro((X1, 1.0), (X1, F), Z_COR, zt + .5)
    muro((X1, F), (F, F), 0, zt + .5)
    muro((F, F), (F, Y1), 0, zt + .5)
    muro((F, Y1), (0, Y1), 0, Z_COR)
    muro((F, Y1), (1.0, Y1), Z_COR, zt + .5)
    # pretiles interiores de la terraza
    for p, q in (((X1, F), (F, F)), ((F, F), (F, Y1))):
        fr = Frente(p, q)
        g.caja(fr, 0, fr.L, zt, zt + .62, -.22, 0.02, MURO, 0, .6, 'fa')
        g.cuad4(fr.P(fr.L, zt, -.22), fr.P(0, zt, -.22), fr.P(0, zt + .62, -.22), fr.P(fr.L, zt + .62, -.22), MURO, 0, .6)
    # sala de máquinas, tanque, chimeneas
    def bloque(x0, y0, x1, y1, z0, z1, mat=MURO, al=.10):
        g.barrido([(x0, y1), (x0, y0), (x1, y0), (x1, y1)], [(0, z0), (0, z1)], mat, 0, .7, cerrado=True)
        g.barrido([(x0, y1), (x0, y0), (x1, y0), (x1, y1)], [(0, z1 - .02), (al, z1), (al, z1 + .10), (0, z1 + .12)], MOLDURA, 0, .8, cerrado=True)
        g.cuad4(v3(x0, y0, z1 + .12), v3(x1, y0, z1 + .12), v3(x1, y1, z1 + .12), v3(x0, y1, z1 + .12), AZOTEA, 0, .7)
    bloque(7.2, 6.6, 9.6, 9.4, zt, zt + 2.3)
    bloque(13.0, 5.6, 14.6, 7.6, zt, zt + 1.5)
    bloque(4.6, 13.4, 6.2, 15.2, zt, zt + 1.4)
    g.torno((8.4, 8.0), [(.62, zt + 2.42), (.62, zt + 3.5), (.55, zt + 3.62), (.0, zt + 3.72)], MOLDURA, 0, 20)
    for (x, y) in ((11.2, 3.6), (16.9, 4.4), (3.6, 11.0), (4.2, 16.6)):
        bloque(x - .42, y - .28, x + .42, y + .28, zt, zt + 1.55, MURO, .06)
        for s in (-.2, .2):
            g.torno((x + s, y), [(.10, zt + 1.67), (.085, zt + 1.98)], POSTIGO, 0, 8)
    # claraboya
    g.barrido([(5.6, 5.4 + 1.6), (5.6, 5.4 + .2), (6.6, 5.4 + .2), (6.6, 5.4 + 1.6)], [(0, zt), (0, zt + .4)], MOLDURA, 0, .7, cerrado=True)


def vecinos(g):
    """Dos volúmenes lisos, como en toda maqueta de concurso: están para que se lea la esquina."""
    X1, Y1 = C + LA, C + LB

    def vol(x0, y0, x1, y1, h, pisos):
        ruta = [(x0, y1), (x0, y0), (x1, y0), (x1, y1)]
        pr = [(0, 0)]
        for k in range(1, pisos):
            z = 4.2 + (h - 4.2) * (k - 1) / max(1, pisos - 1)
            pr += [(0, z - .025), (-.05, z - .02), (-.05, z + .02), (0, z + .025)]
        pr += [(0, h)]
        g.barrido(ruta, pr, VECINO, 0, .6, cerrado=True)
        g.cuad4(v3(x0, y0, h), v3(x1, y0, h), v3(x1, y1, h), v3(x0, y1, h), VECINO, 0, .6)

    vol(X1 + .02, .15, X1 + 6.4, 9.6, 12.6, 4)
    vol(.15, Y1 + .02, 9.6, Y1 + 5.6, 15.4, 5)


# ---------------------------------------------------------------- suelo
VER = 2.9                      # ancho de vereda
BASE0, BASEX, BASEY = -7.4, C + LA + 6.4, C + LB + 5.6


def suelo(g):
    hz = -.17
    # calle
    g.cuad4(v3(BASE0, BASE0, hz), v3(BASEX, BASE0, hz), v3(BASEX, -VER + .2, hz), v3(BASE0, -VER + .2, hz), CALLE, 0, .8)
    g.cuad4(v3(BASE0, -VER + .2, hz), v3(-VER + .2, -VER + .2, hz), v3(-VER + .2, BASEY, hz), v3(BASE0, BASEY, hz), CALLE, 0, .8)
    g.cuad4(v3(-VER + .2, -VER + .2, hz), v3(0, -VER + .2, hz), v3(0, 0, hz), v3(-VER + .2, 0, hz), CALLE, 0, .5)
    # vereda con esquina redondeada
    r = 3.4
    cx = cy = -VER + r
    arcp = [(cx + r * math.cos(t), cy + r * math.sin(t)) for t in np.linspace(math.pi, 1.5 * math.pi, 13)]
    borde = [(-VER, BASEY)] + arcp + [(BASEX, -VER)]
    cord = .20
    interior = [(-VER + cord, BASEY)] + [(cx + (r - cord) * math.cos(t), cy + (r - cord) * math.sin(t)) for t in np.linspace(math.pi, 1.5 * math.pi, 13)] + [(BASEX, -VER + cord)]
    P = np.zeros((len(borde), 4, 3))
    for i, (b, k) in enumerate(zip(borde, interior)):
        P[i, 0] = v3(*b, hz); P[i, 1] = v3(*b, -.03)
        bb = np.array(b) + unit(np.array(k) - np.array(b)) * .03
        P[i, 2] = v3(*bb, 0.0); P[i, 3] = v3(*k, 0.0)
    for a, b in ((0, 1), (1, 13), (13, 14)):
        g.grilla(P[a:b + 1], CORDON, 0, 1.0)
    # losa de la vereda: tramo B, tramo A y la esquina reglada contra la ochava
    in_ = -VER + cord
    q = C + .5
    g.cuad4(v3(in_, BASEY, 0), v3(in_, q, 0), v3(.4, q, 0), v3(.4, BASEY, 0), VEREDA, 0, 1.0)
    g.cuad4(v3(q, in_, 0), v3(BASEX, in_, 0), v3(BASEX, .4, 0), v3(q, .4, 0), VEREDA, 0, 1.0)
    ext = [(in_, q), (in_, (q + cy) / 2)] + [(cx + (r - cord) * math.cos(t), cy + (r - cord) * math.sin(t)) for t in np.linspace(math.pi, 1.5 * math.pi, 13)] + [((q + cx) / 2, in_), (q, in_)]
    m = len(ext)
    Q = np.zeros((m, 2, 3))
    for i, e in enumerate(ext):
        t = i / (m - 1)
        Q[i, 0] = v3(*e, 0)
        Q[i, 1] = v3(.4 + (q - .4) * t + .3 * (1 - abs(2 * t - 1)), q + (.4 - q) * t + .3 * (1 - abs(2 * t - 1)), 0)
    g.grilla(Q, VEREDA, 0, 1.15)
    # sendas peatonales
    for k in range(6):
        y = -VER - .62 - k * .70
        if y - .36 > BASE0 + .1:
            g.cuad4(v3(.9, y - .36, hz + .012), v3(3.7, y - .36, hz + .012), v3(3.7, y, hz + .012), v3(.9, y, hz + .012), VEREDA, 0, .8)
            g.cuad4(v3(y - .36, .9, hz + .012), v3(y, .9, hz + .012), v3(y, 3.7, hz + .012), v3(y - .36, 3.7, hz + .012), VEREDA, 0, .8)
    # base de madera
    zb0, zb1 = -1.55, -.22
    ruta = [(BASE0 - .35, BASEY + .35), (BASE0 - .35, BASE0 - .35), (BASEX + .35, BASE0 - .35), (BASEX + .35, BASEY + .35)]
    pr = [(-.04, zb0), (0, zb0 + .04), (0, zb1 - .06), (-.06, zb1)]
    g.barrido(ruta, pr, MADERA, 0, .8, cerrado=True)
    g.cuad4(v3(BASE0 - .29, BASE0 - .29, zb1), v3(BASEX + .29, BASE0 - .29, zb1), v3(BASEX + .29, BASEY + .29, zb1), v3(BASE0 - .29, BASEY + .29, zb1), MADERA, 0, .5)
    # canto de la calle (cartón) sobre la madera
    g.barrido([(BASE0, BASEY), (BASE0, BASE0), (BASEX, BASE0), (BASEX, BASEY)], [(0, zb1), (0, hz)], CORDON, 0, .8, cerrado=True)


def chapa(g):
    """El monograma HB, en bronce, sobre el canto de madera."""
    fr = Frente((BASE0 - .35, BASEY + .35), (BASE0 - .35, BASE0 - .35))
    k = .0235
    x0, z0 = fr.L - 2.35, -1.30
    T = lambda x, y: (x0 + x * k, z0 + (36 - y) * k)

    def bez(p0, p1, p2, p3, n=9):
        r = []
        for i in range(n + 1):
            t = i / n
            r.append(tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3)))
        return r

    trazos = [[(4, 3), (4, 33)], [(4, 18), (26, 18)], [(26, 3), (26, 33)],
              bez((26, 3), (37, 3), (44, 8), (44, 13)) + bez((44, 13), (44, 18), (37, 18), (26, 18))[1:],
              bez((26, 18), (39, 18), (47, 24), (47, 28.5)) + bez((47, 28.5), (47, 33), (39, 33), (26, 33))[1:]]
    for t in trazos:
        g.tubo([fr.P(*T(*p), .03) for p in t], 2.0 * k, LATON, 0, 8)


# ---------------------------------------------------------------- arbolado, faroles y gente
def azar(n):
    """mulberry32: el mismo generador que usa visor.js"""
    a = (n * 7919 + 13) & 0xffffffff

    def r():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xffffffff
        t = ((a ^ (a >> 15)) * (1 | a)) & 0xffffffff
        t = ((t + (((t ^ (t >> 7)) * (61 | t)) & 0xffffffff)) & 0xffffffff) ^ t
        return ((t ^ (t >> 14)) & 0xffffffff) / 4294967296
    return r


def escama(c, i):
    r = azar(i)
    u, t, w, s = r(), r(), r(), .045 + .05 * r()
    nz = -.35 + 1.35 * u
    h = math.sqrt(max(0.0, 1 - min(1.0, nz * nz)))
    n = unit(np.array([h * math.cos(6.2832 * t), h * math.sin(6.2832 * t), nz]))
    ref = np.array([1.0, 0, 0]) if abs(n[2]) > .8 else np.array([0, 0, 1.0])
    a = unit(np.cross(ref, n)); b = np.cross(n, a)
    ca, sa = math.cos(6.2832 * w), math.sin(6.2832 * w)
    a, b = a * ca + b * sa, b * ca - a * sa
    return [c - a * s - b * s * .7, c + a * s * .8 - b * s, c + a * s + b * s * .7, c - a * s * .7 + b * s]


def arbol_modelo(semilla, alto=7.4, hojas=5200):
    """Árbol de maqueta: alambre retorcido y espuma picada."""
    rng = np.random.default_rng(semilla)
    g = Geo(semilla)
    ramas = []
    puntas = []

    def rama(p, dir_, largo, r, nivel):
        pts = [p]
        rr = [r]
        n = 4
        d = dir_
        for i in range(n):
            d = unit(d + rng.normal(0, .12, 3) + np.array([0, 0, .10]))
            p = p + d * largo / n
            pts.append(p)
            rr.append(r * (1 - .45 * (i + 1) / n))
        ramas.append((pts, rr, 7 if nivel == 0 else 5 if nivel == 1 else 4))
        if nivel >= 2:
            puntas.append(p)
            puntas.append(pts[2])
        if nivel < 3:
            k = (4, 3, 3)[nivel]
            az = rng.uniform(0, 6.28)
            for i in range(k):
                a = az + 2 * math.pi * i / k + rng.normal(0, .3)
                inc = (.72, .62, .6)[nivel] + rng.normal(0, .1)
                ref = unit(np.cross(d, [0.3, .1, 1.0]))
                ref2 = np.cross(d, ref)
                nd = unit(d * math.cos(inc) + (ref * math.cos(a) + ref2 * math.sin(a)) * math.sin(inc))
                rama(pts[-1] if i else pts[-1], nd, largo * (.52, .66, .62)[nivel], rr[-1] * .72, nivel + 1)

    rama(np.array([0, 0, 0.0]), np.array([0.02, 0.03, 1.0]), alto * .42, .115, 0)
    for pts, rr, l in ramas:
        g.tubo(pts, rr, TRONCO, 0, l)
    puntas = np.array(puntas)
    centro = puntas.mean(0)
    # espuma picada: miles de escamas chicas alrededor de las puntas.
    # La orientación de cada una sale de su número de orden, así el navegador
    # la vuelve a calcular y sólo viaja el centro.
    idx = rng.integers(0, len(puntas), hojas)
    c = puntas[idx] + rng.normal(0, 1, (hojas, 3)) * np.array([.40, .40, .27])
    c = np.round(c * 500) / 500
    v, f = [], []
    for i in range(hojas):
        k = len(v)
        v += escama(c[i], i)
        f.append((k, k + 1, k + 2, k + 3))
    g.centros = c
    g.pieza(v, f, HOJA, 0)
    return g


SIL = {
    # siluetas recortadas en cartulina (en metros; a, z)
    'parado': [(-.10, 0), (-.02, 0), (-.01, .82), (.01, .82), (.03, 0), (.12, 0), (.13, .85), (.17, .95), (.20, 1.30), (.24, .92), (.29, .93), (.27, 1.38), (.19, 1.48), (.07, 1.52), (.07, 1.56), (.11, 1.62), (.11, 1.72), (.05, 1.79), (-.03, 1.79), (-.08, 1.72), (-.08, 1.62), (-.04, 1.56), (-.05, 1.52), (-.17, 1.47), (-.24, 1.36), (-.27, .94), (-.22, .92), (-.18, 1.28), (-.14, .92)],
    'caminando': [(-.34, .02), (-.22, 0), (-.18, .10), (-.03, .62), (.06, .40), (.20, .02), (.34, 0), (.35, .06), (.27, .08), (.20, .50), (.13, .86), (.15, 1.10), (.32, .92), (.37, .96), (.24, 1.22), (.17, 1.42), (.06, 1.51), (.06, 1.55), (.11, 1.61), (.11, 1.71), (.05, 1.77), (-.03, 1.77), (-.08, 1.70), (-.07, 1.60), (-.04, 1.54), (-.06, 1.50), (-.16, 1.42), (-.25, 1.18), (-.33, .98), (-.28, .94), (-.15, 1.14), (-.12, .84), (-.17, .48), (-.27, .12)],
    'vestido': [(-.09, 0), (-.03, 0), (-.02, .52), (.03, .52), (.05, 0), (.11, 0), (.11, .52), (.23, .56), (.13, 1.02), (.14, 1.18), (.20, .90), (.25, .92), (.21, 1.30), (.13, 1.40), (.05, 1.43), (.05, 1.47), (.10, 1.53), (.10, 1.64), (.04, 1.70), (-.04, 1.70), (-.10, 1.62), (-.09, 1.50), (-.05, 1.46), (-.06, 1.42), (-.15, 1.39), (-.22, 1.28), (-.25, .92), (-.20, .90), (-.15, 1.16), (-.14, 1.0), (-.23, .56), (-.09, .52)],
    'perro': [(-.30, 0), (-.25, 0), (-.23, .20), (.10, .20), (.13, 0), (.18, 0), (.20, .26), (.30, .44), (.42, .42), (.42, .50), (.30, .58), (.24, .62), (.18, .48), (-.22, .42), (-.36, .60), (-.39, .57), (-.29, .36), (-.31, .20)],
}


def persona(g, tipo, x, y, ang, k=1.0, espejo=False, ruta=None):
    """ruta: hasta dónde camina para cada lado, en metros, siguiendo (hacia adelante, hacia atrás) su propia dirección."""
    t = np.array([math.cos(ang), math.sin(ang)])
    fr = Frente(np.array([x, y]) - t * 2, np.array([x, y]) + t * 2)
    if ruta:
        g.mueve(t='gente', x=x, y=y, a=round(ang, 4), mira=-1 if espejo else 1, paso=int(tipo == 'caminando'), alto=round(max(z for _, z in SIL[tipo]) * k, 2), ruta=ruta)
    cont = [((-a if espejo else a) * k + 2, z * k + .012) for a, z in SIL[tipo]]
    if espejo:
        cont = cont[::-1]
    g.placa(fr, cont, -.022, .022, GENTE, 0, dorso=True)
    r = .17 * k
    g.torno((x, y), [(r, .0), (r, .012), (.0, .0125)], GENTE, 0, 14, suave=False)
    g.mueve()


def farol(g, V, x, y, b):
    g.torno((x, y), [(.19, 0), (.19, .10), (.13, .16), (.13, .50), (.16, .54), (.09, .62), (.055, .75), (.045, 3.1), (.075, 3.14), (.075, 3.20), (.04, 3.26), (.04, 3.36)], HIERRO, b, 10)
    g.torno((x, y), [(.10, 3.36), (.17, 3.74)], LAMPARA, b, 6, suave=False)
    g.torno((x, y), [(.22, 3.74), (.21, 3.78), (.08, 3.92), (.05, 3.94), (.05, 3.98), (.0, 4.06)], HIERRO, b, 6, suave=False)
    for k in range(6):
        t = 2 * math.pi * k / 6
        g.barra(v3(x + .10 * math.cos(t), y + .10 * math.sin(t), 3.36), v3(x + .175 * math.cos(t), y + .175 * math.sin(t), 3.74), .016, .016, HIERRO, b)
    g.torno((x, y), [(.13, 3.32), (.11, 3.36)], HIERRO, b, 6, suave=False)


ARBOLES = [  # x, y, escala, giro, modelo
    (-1.95, 8.2, .92, 0.4, 0), (-1.95, 14.6, 1.04, 2.1, 1), (-1.95, 20.4, .95, 4.0, 0),
    (8.6, -1.95, .96, 3.3, 1), (15.2, -1.95, 1.06, 1.2, 0), (21.6, -1.95, .92, 5.2, 1),
]


def equipamiento(g, V, gente=True):
    for x, y in ((-1.9, 1.35), (1.35, -1.9)):
        b = V.nuevo('farol_calle', v3(x, y, 3.5))
        farol(g, V, x, y, b)
    for x, y, *_ in ARBOLES:
        # cazuela
        s = .52
        g.cuad4(v3(x - s, y - s, .006), v3(x + s, y - s, .006), v3(x + s, y + s, .006), v3(x - s, y + s, .006), TRONCO, 0, .8)
    if not gente:
        return
    persona(g, 'caminando', -1.05, 5.6, math.radians(-90), ruta=[3.0, 15.6])
    persona(g, 'vestido', -.75, 6.35, math.radians(-90), .97, ruta=[3.0, 15.6])
    persona(g, 'caminando', 6.3, -1.0, 0, 1.0, True, ruta=[2.4, 14.2])
    persona(g, 'perro', 5.35, -1.12, 0, 1.0, True, ruta=[2.4, 14.2])
    persona(g, 'vestido', 12.2, -.5, 0, 1.0, ruta=[8.6, 7.4])
    persona(g, 'parado', 2.2, -4.9, math.radians(80), 1.0, ruta=[0, 0])


def construir(linderos=True, gente=True):
    """linderos: las dos casas lisas de al lado · gente: las figuras. En el sitio caminan, así que la luz del suelo se calcula sin ellas."""
    g = Geo(7)
    V = Vanos()
    planta_baja(g, V)
    pisos(g, V)
    remate(g, V)
    cuerpo(g)
    if linderos:
        vecinos(g)
    suelo(g)
    chapa(g)
    equipamiento(g, V, gente)
    g.vanos = V.lista
    g.arboles = [arbol_modelo(3), arbol_modelo(11)]
    return g


if __name__ == '__main__':
    g = construir()
    nv = sum(p['P'].shape[0] * p['P'].shape[1] for p in g.L)
    nt = sum((p['P'].shape[0] - 1) * (p['P'].shape[1] - 1) * 2 for p in g.L)
    vv = sum(len(p['v']) for p in g.V)
    vt = sum(sum(len(f) - 2 for f in p['f']) for p in g.V)
    print('L grillas', len(g.L), 'verts', nv, 'tris', nt)
    print('V piezas', len(g.V), 'verts', vv, 'tris', vt)
    print('vanos', len(g.vanos), 'focos', len(g.focos), 'vidrios', len(g.vidrios))
    for a in g.arboles:
        print('arbol verts', sum(len(p['v']) for p in a.V), 'tris', sum(sum(len(f) - 2 for f in p['f']) for p in a.V))
