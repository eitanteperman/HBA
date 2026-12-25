"""
Croquis de ubicación: la manzana en planta, como en los planos de mensura.
El lote de la esquina es el de la maqueta (18,84 × 18,84 m, ochava de 4,40).

uso:  python croquis.py <salida.svg>
"""
import math
import sys

K, X0, Y0 = 2.6, 74.0, 69.0                      # píxeles por metro y dónde cae la manzana en la lámina
W, H = 105.44, 100.0                             # la manzana
OCH, CALLE, VEREDA, R = 4.4, 17.32, 2.9, 4.6     # ochava, ancho entre líneas municipales, vereda, radio del cordón
LOTE = 18.84
AN, AL = 440, 400


def num(v):
    s = ('%.1f' % v)
    s = s[:-2] if s.endswith('.0') else s
    s = s.replace('-0.', '-.') if s.startswith('-0.') else (s[1:] if s.startswith('0.') else s)
    return '0' if s in ('', '-', '-0') else s


def pt(x, y):
    return X0 + x * K, Y0 + y * K


class Trazo:
    """Acumula segmentos y los escribe con órdenes relativas cortas."""

    def __init__(self):
        self.d = ''

    def poli(self, pts, cerrar=False, metros=True):
        P = [pt(*p) if metros else p for p in pts]
        P = [(round(x, 1), round(y, 1)) for x, y in P]
        x, y = P[0]
        self.d += 'M%s %s' % (num(x), num(y))
        for a, b in P[1:]:
            dx, dy = round(a - x, 1), round(b - y, 1)
            if dy == 0:
                self.d += 'h' + num(dx)
            elif dx == 0:
                self.d += 'v' + num(dy)
            else:
                t = num(dy)
                self.d += 'l%s%s%s' % (num(dx), '' if t.startswith('-') else ' ', t)
            x, y = a, b
        if cerrar:
            self.d += 'z'
        return self

    def arco(self, r, x, y):
        """arco en metros desde el punto actual hasta (x, y), relativo"""
        self.d += 'a%s %s 0 0 1 %s %s' % (num(r * K), num(r * K), num(x * K), num(y * K))
        return self


def cordon(t, x0, y0, x1, y1, esquinas='1111'):
    """Cordón de una manzana: rectángulo con las esquinas redondeadas."""
    a, b = pt(x0 + R, y0)
    w, h, r = (x1 - x0 - 2 * R) * K, (y1 - y0 - 2 * R) * K, R * K
    q = lambda x, y: 'a%s %s 0 0 1 %s %s' % (num(r), num(r), num(x), num(y))
    t.d += 'M%s %sh%s%sv%s%sh%s%sv%s%s' % (num(a), num(b), num(w), q(r, r), num(h), q(-r, r), num(-w), q(-r, -r), num(-h), q(r, -r))


grueso, vecina, medio, fino, eje, interno, arboles = (Trazo() for _ in range(7))

# ---------------------------------------------------------------- la manzana
o = OCH
grueso.poli([(LOTE, H), (W - o, H), (W, H - o), (W, o), (W - o, 0), (o, 0), (0, o), (0, H - LOTE)])
V = [(27.5, 81.16, H), (36.16, 50.85, H), (49.15, 50.85, H), (57.81, 47.5, H), (66.47, 47.5, H), (79.46, 58.97, H), (88.12, 78.35, H),
     (17.32, 0, 24.87), (25.98, 0, 24.87), (34.64, 0, 42.19), (47.63, 0, 50.85), (56.29, 0, 47.5), (64.95, 0, 47.5), (73.61, 0, 37.32), (82.27, 0, 37.32), (90.93, 0, 20)]
Z = [(81.16, LOTE, 36.16), (72.5, 0, 36.16), (63.84, 0, 36.16), (50.85, 0, 57.81), (42.19, 0, 47.63), (33.53, 0, 34.64), (24.87, 0, 34.64), (47.5, 56.29, 66.47),
     (20, 82.27, W), (28.66, 82.27, W), (37.32, 64.95, W), (50.31, 66.47, W), (58.97, 66.47, W), (69.69, 79.46, W), (78.35, 79.46, W)]
for x, a, b in V:
    medio.poli([(x, a), (x, b)])
for y, a, b in Z:
    medio.poli([(a, y), (b, y)])
cordon(fino, -VEREDA, -VEREDA, W + VEREDA, H + VEREDA)

# línea de frente interno: hasta ahí se construye; adentro queda el pulmón
interno.poli([(32.2, 28), (71.6, 28), (76.2, 32.6), (76.2, 63.6), (71.6, 68.2), (32.2, 68.2), (27.6, 63.6), (27.6, 32.6)], True)

# ---------------------------------------------------------------- las manzanas de enfrente, cortadas
f = {'n': 6.6, 's': 7.6, 'o': 9.4, 'e': 7.6}
Cn, Cs, Co, Ce = -CALLE, H + CALLE, -CALLE, W + CALLE
v = VEREDA
r = R
vecina.poli([(0, Cn - f['n']), (0, Cn - o), (o, Cn), (W - o, Cn), (W, Cn - o), (W, Cn - f['n'])])
vecina.poli([(0, Cs + f['s']), (0, Cs + o), (o, Cs), (W - o, Cs), (W, Cs + o), (W, Cs + f['s'])])
vecina.poli([(Co - f['o'], 0), (Co - o, 0), (Co, o), (Co, H - o), (Co - o, H), (Co - f['o'], H)])
vecina.poli([(Ce + f['e'], 0), (Ce + o, 0), (Ce, o), (Ce, H - o), (Ce + o, H), (Ce + f['e'], H)])
vecina.poli([(Co - f['o'], Cn), (Co - o, Cn), (Co, Cn - o), (Co, Cn - f['n'])])
vecina.poli([(Co - f['o'], Cs), (Co - o, Cs), (Co, Cs + o), (Co, Cs + f['s'])])
vecina.poli([(Ce + f['e'], Cs), (Ce + o, Cs), (Ce, Cs + o), (Ce, Cs + f['s'])])
for x in (14.6, 23.3, 36.3, 45, 53.6, 71, 79.6, 88.3):
    medio.poli([(x, Cn), (x, Cn - f['n'])])
for x in (17.3, 26, 34.6, 52, 60.6, 73.6, 82.3, 90.9):
    medio.poli([(x, Cs), (x, Cs + f['s'])])
for y in (17.3, 26, 39, 47.6, 65, 73.6, 82.3):
    medio.poli([(Co, y), (Co - f['o'], y)])
for y in (13, 21.7, 34.7, 43.3, 52, 69.3, 78, 86.6):
    medio.poli([(Ce, y), (Ce + f['e'], y)])

# cordones de enfrente
A = lambda x, y: '%s %s' % tuple(num(c) for c in pt(x, y))
px, py = (lambda x: num(pt(x, 0)[0])), (lambda y: num(pt(0, y)[1]))
arc = lambda x, y, s=1: 'a%s %s 0 0 %d %s %s' % (num(r * K), num(r * K), s, num(x * r * K), num(y * r * K))
fino.d += 'M%sV%s%sH%s%sV%s' % (A(-v, Cn - f['n']), py(Cn + v - r), arc(1, 1, 0), px(W + v - r), arc(1, -1, 0), py(Cn - f['n']))
fino.d += 'M%sV%s%sH%s%sV%s' % (A(-v, Cs + f['s']), py(Cs - v + r), arc(1, -1), px(W + v - r), arc(1, 1), py(Cs + f['s']))
fino.d += 'M%sH%s%sV%s%sH%s' % (A(Co - f['o'], -v), px(Co + v - r), arc(1, 1), py(H + v - r), arc(-1, 1), px(Co - f['o']))
fino.d += 'M%sH%s%sV%s%sH%s' % (A(Ce + f['e'], -v), px(Ce - v + r), arc(-1, 1, 0), py(H + v - r), arc(1, 1, 0), px(Ce + f['e']))
fino.d += 'M%sH%s%sV%s' % (A(Co - f['o'], Cn + v), px(Co + v - r), arc(1, -1, 0), py(Cn - f['n']))
fino.d += 'M%sH%s%sV%s' % (A(Co - f['o'], Cs - v), px(Co + v - r), arc(1, 1), py(Cs + f['s']))
fino.d += 'M%sH%s%sV%s' % (A(Ce + f['e'], Cs - v), px(Ce - v + r), arc(-1, 1, 0), py(Cs + f['s']))


# líneas de interrupción
def corte(a, b, quiebres):
    (x0, y0), (x1, y1) = a, b
    L = math.hypot(x1 - x0, y1 - y0); ux, uy = (x1 - x0) / L, (y1 - y0) / L
    P = [a]
    for q in quiebres:
        for s, d in ((-1.4, 0), (-.55, -1.9), (.55, 1.9), (1.4, 0)):
            P.append((x0 + ux * (q * L + s) - uy * d, y0 + uy * (q * L + s) + ux * d))
    fino.poli(P + [b])


corte((-4.2, Cn - f['n']), (W + 4.2, Cn - f['n']), (.27, .74))
corte((-4.2, Cs + f['s']), (W + 4.2, Cs + f['s']), (.36, .8))
corte((Co - f['o'], -4.2), (Co - f['o'], H + 4.2), (.3, .76))
corte((Ce + f['e'], -4.2), (Ce + f['e'], H + 4.2), (.24, .66))

# ---------------------------------------------------------------- ejes de calle y cotas del lote
m = CALLE / 2
eje.poli([(-m, Cn - f['n'] - .4), (-m, Cs + f['s'] + .4)])
eje.poli([(W + m, Cn - f['n'] - .4), (W + m, Cs + f['s'] + .4)])
eje.poli([(Co - f['o'] - .4, -m), (W + m + 5, -m)])
eje.poli([(Co - f['o'] - .4, H + m), (Ce + f['e'] + .4, H + m)])

c = 5.4
cotas = Trazo()
cotas.poli([(-c, H - LOTE - .9), (-c, H + .9)]); cotas.poli([(-.9, H + c), (LOTE + .9, H + c)])
for y in (H - LOTE, H - o, H):
    cotas.poli([(-c - .8, y + .8), (-c + .8, y - .8)])
for x in (0, o, LOTE):
    cotas.poli([(x - .8, H + c + .8), (x + .8, H + c - .8)])

# ---------------------------------------------------------------- árboles de la vereda
def fila(x, y, dx, dy, k):
    a, b = pt(x, y)
    arboles.d += 'M%s %s' % (num(a), num(b)) + (('h' + num(dx * K)) if dx else ('v' + num(dy * K))) * (k - 1)


e = 1.62
fila(9.5, -e, 9.6, 0, 10); fila(24.6, H + e, 9.4, 0, 8)
fila(-e, 9.6, 0, 9.5, 8); fila(W + e, 11, 0, 9.7, 9)

# ---------------------------------------------------------------- el lote
lote = Trazo().poli([(0, H - LOTE), (LOTE, H - LOTE), (LOTE, H), (o, H), (0, H - o)], True)
ray = Trazo()
paso, k = 2.05, 1.3
while k < 2 * LOTE:                                # rayado a 45°: rectas x + y = k, medidas desde la esquina de arriba del lote
    p = [(x, k - x) for x in (max(0, k - LOTE), min(LOTE, k))]
    x, y = p[0]
    if y - x > LOTE - o:                           # la ochava corta la esquina de abajo
        x = (k - LOTE + o) / 2; p[0] = (x, k - x)
    if p[1][0] - p[0][0] > .4:
        ray.poli([(q[0], H - LOTE + q[1]) for q in p])
    k += paso * math.sqrt(2)

# ---------------------------------------------------------------- el norte
norte = ('<g transform="translate(416 36)rotate(-38)scale(1.12)"><path stroke-width=".55" d="M0 24V-14M-14 0h5M9 0h5M-3 24h6M-3 21.500h6"/><circle r="14" stroke-width=".55"/>'
         '<path stroke-width=".85" stroke-linejoin="round" d="M0-22L4.800 7 0 3-4.800 7z"/><path fill="currentColor" stroke="none" d="M0-22V3L-4.800 7z"/><path stroke-width="1.100" stroke-linejoin="bevel" d="M-2.800-26v-7l5.600 7v-7"/></g>')

svg = f'''<svg class="croquis" viewBox="0 0 {AN} {AL}" fill="none" stroke="currentColor" aria-hidden="true"><marker id="cq-a" viewBox="-4 -4 8 8" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse"><circle r="2.200" fill="none" stroke="currentColor" stroke-width=".5"/><circle r=".45" fill="currentColor" stroke="none"/></marker>
<path stroke="none" marker-start="url(#cq-a)" marker-mid="url(#cq-a)" marker-end="url(#cq-a)" d="{arboles.d}"/>
<path stroke-width=".55" d="{fino.d}"/>
<path stroke-width=".55" stroke-dasharray="13 3 1.500 3" d="{eje.d}"/>
<path stroke-width=".55" stroke-dasharray="7 2 1 2 1 2" d="{interno.d}"/>
<path stroke-width=".8" d="{medio.d}"/>
<path stroke-width="1.200" d="{vecina.d}"/>
<path stroke-width="1.800" d="{grueso.d}"/>
<path stroke="none" fill="#f3c581" fill-opacity=".62" d="{lote.d}"/>
<path class="croquis__rayado" stroke-width=".6" d="{ray.d}"/>
<path class="croquis__lote" pathLength="1" stroke-width="2.700" d="{lote.d}"/>
<path stroke-width=".8" d="{cotas.d}"/>
{norte}</svg>'''
import re
svg = re.sub(r'(\.\d*?[1-9])0+(?=\D)', r'\1', svg)       # sin ceros de más
open(sys.argv[1], 'w', encoding='utf-8').write(svg)
print(sys.argv[1], len(svg.encode()), 'bytes')
