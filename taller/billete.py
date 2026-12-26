"""
El billete del sitio: a primera vista, un dólar; de cerca, un grabado propio de Hipotecas Buenos Aires.
Toma lo que hace reconocible a un dólar (papel crema, tinta casi negra, sellos y números verdes, marco calado, el retrato en óvalo)
y nada de lo que lo hace un billete: el retrato es la cúpula de la esquina y no hay próceres, firmas, sellos ni textos oficiales.

uso:  python billete.py <carpeta_de_pasadas> <salida.png>          el de los fajos de dinero.py
      python billete.py <carpeta_de_pasadas> <salida.png> monto    el de la calculadora: el centro queda limpio, porque el monto lo escribe la página
      (en la carpeta quedan las pasadas de la cúpula, hechas con la cámara de plano.py; si ya están, sólo graba)
"""
import io
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
FUENTES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'fuentes')
W, H, K = 2400, 1016, 2                      # 156 × 66 mm; se dibuja al doble y se reduce
TINTA, VERDE, GRIS, PAPEL = (27, 38, 31), (16, 108, 62), (112, 132, 114), (231, 229, 213)
CUPULA = 11.6, 15.2, 30.6, 176               # ancho, desde y hasta qué altura (metros) y píxeles por metro
VUELTA = np.linspace(0, 2 * math.pi, 1400)


def letra(cuerpo, nombre='caslon-condensada.woff2'):
    from fontTools.ttLib import TTFont
    f = TTFont(os.path.join(FUENTES, nombre)); f.flavor = None
    b = io.BytesIO(); f.save(b); b.seek(0)
    return ImageFont.truetype(b, round(cuerpo * K))


class Plancha:
    """Una capa de tinta: se graba en grises y se estampa del color que haga falta. v=0 raspa la tinta: es la línea blanca."""

    def __init__(s):
        s.im = Image.new('L', (W * K, H * K), 0); s.d = ImageDraw.Draw(s.im)

    def linea(s, P, g=1.6, v=255):
        s.d.line([(x * K, y * K) for x, y in P], fill=v, width=max(1, round(g * K)), joint='curve')

    def lleno(s, P, v=255):
        s.d.polygon([(x * K, y * K) for x, y in P], fill=v)

    def caja(s, c, v=255, r=0, g=0):
        a = dict(outline=v, width=round(g * K)) if g else dict(fill=v)
        s.d.rounded_rectangle([q * K for q in c], round(r * K), **a)

    def texto(s, x, y, t, f, v=255, aire=0, grueso=0):
        w = sum(f.getlength(c) + aire * K for c in t) - aire * K; X = x * K - w / 2
        for c in t:
            s.d.text((X, y * K), c, font=f, fill=v, anchor='ls', stroke_width=round(grueso * K), stroke_fill=v); X += f.getlength(c) + aire * K

    def arco(s, cx, cy, r, t, f, desde, hasta, v=255, abajo=False):
        """Letras sobre una circunferencia, como en los sellos."""
        for c, a in zip(t, np.linspace(desde, hasta, len(t))):
            q = Image.new('L', (200, 200), 0); ImageDraw.Draw(q).text((100, 100), c, font=f, fill=255, anchor='mm', stroke_width=1)
            q = q.rotate(-a + (180 if abajo else 0), Image.BICUBIC)
            x, y = cx + r * math.sin(math.radians(a)), cy - r * math.cos(math.radians(a))
            s.d.bitmap((round(x * K) - 100, round(y * K) - 100), q, fill=v)


def ovalo(cx, cy, rx, ry):
    return list(zip(cx + rx * np.cos(VUELTA), cy + ry * np.sin(VUELTA)))


def roseta(p, cx, cy, r0, r1, n, g=1.3, sx=1., capas=9, fase=0., v=255):
    """Guilloque: una familia de ondas que se cruzan entre dos radios."""
    for k in range(capas):
        r = (r0 + r1) / 2 + (r1 - r0) / 2 * np.sin(n * VUELTA + fase + 2 * math.pi * k / capas)
        p.linea(list(zip(cx + r * np.cos(VUELTA) * sx, cy + r * np.sin(VUELTA))), g, v)


def trenza(p, x0, x1, y, alto, ondas, capas=5, g=1.2, v=0, vertical=False):
    t = np.linspace(0, 1, 2400)
    for k in range(capas):
        for s in (1, -1):
            a = s * alto / 2 * np.sin(2 * math.pi * ondas * t + math.pi * k / capas) * (.62 + .38 * np.cos(2 * math.pi * ondas / 4 * t))
            P = list(zip(x0 + (x1 - x0) * t, y + a))
            p.linea([(q, r) for r, q in P] if vertical else P, g, v)


# ---------------------------------------------------------------- el retrato
def pasadas(carpeta):
    if not os.path.exists(f'{carpeta}/claves.npy'):
        import plano as P
        os.makedirs(carpeta, exist_ok=True)
        P.ANCHO, P.Z0, P.Z1 = CUPULA[:3]; P.pasadas(carpeta, CUPULA[3])
    return [np.load(f'{carpeta}/{n}.npy') for n in ('normal', 'hondo', 'sombra')]


def buril(tono, fase, paso):
    """Una familia de líneas que engordan con la sombra: así se hace un gris en una plancha de cobre."""
    d = np.abs((fase / paso) % 1 - .5) * paso
    return np.clip(tono * paso / 2 - d + .5, 0, 1) * (tono > .06)


def retrato(p, carpeta, cx, cy, rx, ry, paso=8., z=22.9, medio=6.45):
    """La cúpula, a buril: la luz viene de la izquierda, el cielo es oscuro y las líneas siguen cada cuerpo. medio: metros que entran del centro al borde."""
    N, D, So = pasadas(carpeta)
    N = N * 2 - 1; hay = D[..., 2] > .5; d = np.where(hay, (D[..., 0] - .5) * 100, 60.); 
    zz, uu = CUPULA[2] - np.arange(hay.shape[0])[:, None] / CUPULA[3], np.arange(hay.shape[1])[None] / CUPULA[3] - CUPULA[0] / 2
    hay &= ~((zz > 22.4) & (np.abs(uu) > 3.3)); d = np.where(hay, d, 60.); ids = np.rint(D[..., 1] * 64) * hay     # sin chimeneas: la cúpula, sola contra el cielo
    # tono: luz rasante de estudio, más la sombra arrojada
    lado = (N[..., 0] - N[..., 1]) / math.sqrt(2); frente = -(N[..., 0] + N[..., 1]) / math.sqrt(2)      # derecha del dibujo e inclinación hacia quien mira
    luz = np.clip(-.52 * -lado * -1 + .62 * frente + .50 * N[..., 2], 0, 1)
    tono = np.where(hay, np.clip(.86 - 1.02 * luz, 0, .74) + .22 * (1 - np.clip(So[..., 0] / .32, 0, 1)), 0)
    import edificio as E
    cl = [str(k) for k in np.load(f'{carpeta}/claves.npy')]; es = lambda k: ids == cl.index(str(k)) + 1
    for k, a in ((E.PUERTA, .4), (E.HIERRO, .5), ('vidrio', .62)):
        tono = np.where(es(k), 1 - (1 - tono) * (1 - a), tono)
    # contornos
    from entintar import disco
    salto = np.zeros(d.shape, np.float32); quiebre = salto.copy()
    for ax in (0, 1):
        salto = np.maximum(salto, np.abs(np.roll(d, 1, ax) - 2 * d + np.roll(d, -1, ax))); quiebre = np.maximum(quiebre, 1 - (N * np.roll(N, -1, ax)).sum(-1))
    lin = np.maximum(disco((quiebre > .15).astype(np.float32), .9) * .8, np.maximum(disco((salto > .06).astype(np.float32), 1.3), disco((salto > 2).astype(np.float32), 2.6)))
    # al tamaño del óvalo
    h, w = d.shape; n = CUPULA[3]; esc = rx * K / (medio * n) if rx > ry else ry * K / (medio * n)
    X0, Y0, X1, Y1 = [round(q * K) for q in (cx - rx, cy - ry, cx + rx, cy + ry)]
    yy, xx = np.mgrid[0:Y1 - Y0, 0:X1 - X0].astype(np.float32); u, v = xx - (X1 - X0) / 2, yy - (Y1 - Y0) / 2
    def tomar(a, borde=0.):
        im = Image.fromarray(np.pad(a.astype(np.float32), 900, constant_values=borde))
        a0, b0 = w / 2 + 900 - rx * K / esc, (CUPULA[2] - z) * n + 900 - ry * K / esc
        return np.asarray(im.resize((X1 - X0, Y1 - Y0), Image.LANCZOS if esc < 1 else Image.BICUBIC, box=(a0, b0, a0 + 2 * rx * K / esc, b0 + 2 * ry * K / esc)))
    T, A, L, F, Z = tomar(tono), tomar(hay * 1.), tomar(lin), tomar(np.where(hay, lado, 0)), tomar(np.where(hay, N[..., 2], 0))
    s = paso
    curva = v + 26 * F * F * np.sign(1) + 14 * Z                                          # la línea se comba con el volumen
    a = np.maximum(buril(np.clip(T * .95, 0, .9), curva, s), buril(np.clip((T - .42) * 1.1, 0, .6), (u + v) * .74, s))
    a = np.maximum(a, np.clip(L, 0, 1))
    # el cielo: raya horizontal cerrada y otra cruzada, con un claro alrededor de la cúpula
    r = np.sqrt((u / (rx * K)) ** 2 + (v / (ry * K)) ** 2)
    halo = np.exp(-(((u / (rx * K) + .04) / .52) ** 2 + ((v / (ry * K) - .02) / .72) ** 2))
    cielo = np.maximum(buril(.86 - .52 * halo, v, s), buril(np.clip(.72 - 1.1 * halo, 0, 1), u * .5 + v * .87, s * 1.02))
    a = a * A + cielo * (1 - A)
    M = np.asarray(p.im).copy(); caja = M[Y0:Y1, X0:X1]; caja[:] = np.where(r < 1, np.clip(a, 0, 1) * 255, caja)
    p.im = Image.fromarray(M); p.d = ImageDraw.Draw(p.im)


# ---------------------------------------------------------------- las piezas
def marco(p):
    """Una franja oscura calada en blanco, con puntilla hacia adentro."""
    p.caja((44, 44, W - 44, H - 44), g=3)
    p.caja((54, 54, W - 54, H - 54)); p.caja((112, 112, W - 112, H - 112), 0)
    for y in (83, H - 83):
        trenza(p, 58, W - 58, y, 50, 76)
    for x in (83, W - 83):
        trenza(p, 58, H - 58, x, 50, 31, vertical=True)
    p.caja((57, 57, W - 57, H - 57), 0, g=2); p.caja((107, 107, W - 107, H - 107), 0, g=2)
    for x in (83, W - 83):                                                                        # y en cada esquina, una roseta
        for y in (83, H - 83):
            p.caja((x - 29, y - 29, x + 29, y + 29)); p.caja((x - 25, y - 25, x + 25, y + 25), 0, g=1.5); roseta(p, x, y, 5, 20, 8, 1.2, capas=5, v=0)
    for n, x0, x1, q in ((92, 112, W - 112, 0), (34, 112, H - 112, 1)):                          # la puntilla
        t = np.linspace(0, 1, 3000); o = np.abs(np.sin(math.pi * n * t))
        for a, g in ((13, 2), (22, 1.3)):
            for s, b in ((1, 112), (-1, (W if q else H) - 112)):
                P = list(zip(x0 + (x1 - x0) * t, b + s * a * o)); p.linea([(y, x) for x, y in P] if q else P, g)


def cifra(p, fondo, cx, cy, t='100', a=172, b=100, cuerpo=196):
    """El 100 de la esquina: blanco sobre un escudo de guilloque, con el bisel rayado."""
    for q in (fondo, p):
        q.lleno(ovalo(cx, cy, a + 6, b + 6), 0)
    n = 22; r = 1 + .045 * np.abs(np.sin(n / 2 * VUELTA)); p.lleno(list(zip(cx + a * r * np.cos(VUELTA), cy + b * r * np.sin(VUELTA))))
    for k in range(3):
        roseta(p, cx, cy, b * (.70 - .16 * k), b * (.98 - .10 * k), 30 - 7 * k, 1.4, a / b, 5, k * .4, v=0)
    p.lleno(ovalo(cx, cy, a * .42, b * .56)); f = letra(cuerpo); y = cy + cuerpo * .335
    for dx in range(9, 0, -1):                                                                    # la sombra, corrida
        p.texto(cx + dx, y + dx, t, f, 255, 2, 7)
    p.texto(cx, y, t, f, 255, 2, 15)
    p.texto(cx, y, t, f, 255, 2, 7); p.texto(cx, y, t, f, 0, 2, 3)


def sello(p, cx, cy, r, centro='HBA'):
    """Sello dentado de la casa, con su nombre en la orla."""
    n = 44; t = np.linspace(0, 2 * math.pi, n * 2 + 1); q = np.where(np.arange(n * 2 + 1) % 2, r, r * .91)
    p.lleno(list(zip(cx + q * np.cos(t), cy + q * np.sin(t))))
    p.linea(ovalo(cx, cy, r * .865, r * .865), r * .014, 0)
    p.lleno(ovalo(cx, cy, r * .60, r * .60), 0); p.linea(ovalo(cx, cy, r * .565, r * .565), r * .018)
    f = letra(r * .215, 'franklin.woff2')
    p.arco(cx, cy, r * .73, 'HIPOTECAS', f, -62, 62, 0); p.arco(cx, cy, r * .73, 'BUENOS AIRES', f, 246, 114, 0, True)
    for a in (-88, 88):
        x, y = cx + r * .73 * math.sin(math.radians(a)), cy - r * .73 * math.cos(math.radians(a)); p.lleno(ovalo(x, y, r * .03, r * .03), 0)
    for y in np.arange(-.52, .53, .062):                                                          # campo rayado
        m = math.sqrt(max(0, .55 ** 2 - y * y)); p.linea([(cx - r * m, cy + r * y), (cx + r * m, cy + r * y)], r * .012)
    f = letra(r * .56); p.texto(cx, cy + r * .19, centro, f, 0, r * .012, r * .055); p.texto(cx, cy + r * .19, centro, f, 255, r * .012, r * .012)


def cinta(p, fondo, cx, y0, y1, medio, t, cuerpo, aire):
    """La cinta de abajo: letras blancas sobre un campo rayado."""
    c = 34; P = [(cx - medio, y0), (cx + medio, y0), (cx + medio + c, (y0 + y1) / 2), (cx + medio, y1), (cx - medio, y1), (cx - medio - c, (y0 + y1) / 2)]
    G = [(x + (14 if x > cx else -14), y + (9 if y > (y0 + y1) / 2 else -9 if y < (y0 + y1) / 2 else 0)) for x, y in P]
    fondo.lleno(G, 0); p.lleno(G, 0); p.linea(G + G[:1], 2.4); p.lleno(P)
    for y in np.arange(y0 + 7, y1 - 4, 7):
        m = medio + c * (1 - abs(y - (y0 + y1) / 2) / ((y1 - y0) / 2)) - 16; p.linea([(cx - m, y), (cx + m, y)], 1.3, 0)
    f = letra(cuerpo); y = (y0 + y1) / 2 + cuerpo * .335
    p.texto(cx + 3, y + 4, t, f, 255, aire, 6); p.texto(cx, y, t, f, 255, aire, 5); p.texto(cx, y, t, f, 0, aire, 1.6)


def claro(q, X, Y, a, b, minimo=0.):
    """El fondo se esfuma detrás de lo que hay que leer."""
    yy, xx = np.mgrid[0:H * K, 0:W * K].astype(np.float32)
    m = np.clip((((xx / K - X) / a) ** 4 + ((yy / K - Y) / b) ** 4 - .5) / 1.3, minimo, 1)
    q.im = Image.fromarray((np.asarray(q.im) * m).astype(np.uint8)); q.d = ImageDraw.Draw(q.im)


def grabar(carpeta, monto=False):
    fondo, verde, gris, p = Plancha(), Plancha(), Plancha(), Plancha()
    # fondo de seguridad: líneas finas que ondulan
    x = np.linspace(112, W - 112, 900)
    for y in np.arange(118, H - 112, 8.):
        fondo.linea(list(zip(x, np.clip(y + 9 * np.sin(x / 74 + y / 41) + 7 * np.sin(x / 191 - y / 60), 113, H - 113))), 1.5)
    marco(p)
    a, b, cx, cy = (190, 250, 520, H / 2) if monto else (216, 280, W / 2, 527)
    # letras
    if monto:
        claro(fondo, 1370, 560, 730, 215); claro(fondo, 1370, 196, 640, 60, .1)
        p.texto(1370, 226, 'HIPOTECAS BUENOS AIRES', letra(83), aire=6, grueso=1.2)
    else:
        claro(fondo, 1200, 170, 640, 52, .1)
        p.texto(1200, 197, 'HIPOTECAS BUENOS AIRES', letra(80), aire=10, grueso=1.4)
    # retrato
    for q in (fondo, p):
        q.lleno(ovalo(cx, cy, a + 34, b + 34), 0)
    retrato(p, carpeta, cx, cy, a, b)
    p.linea(ovalo(cx, cy, a + 2, b + 2), 5); p.linea(ovalo(cx, cy, a + 30, b + 30), 3)
    for d in (12, 17, 22):
        p.linea(ovalo(cx, cy, a + d, b + d), 1.3)
    m = letra(33, 'rotulado.woff2')
    if monto:
        for X, Y in ((250, 214), (250, H - 214), (W - 250, 214), (W - 250, H - 214)):
            cifra(p, fondo, X, Y, a=140, b=86, cuerpo=164)
        fondo.lleno(ovalo(W - 235, H / 2, 112, 112), 0); sello(verde, W - 235, H / 2, 104)
        cinta(p, fondo, 1370, 798, 884, 470, 'DÓLARES', 82, 34)
        verde.texto(1720, 318, 'HB 45350100 A', letra(50, 'franklin.woff2'), aire=5, grueso=.6)
        return estampar(fondo, gris, verde, p)
    for X in (322, W - 322):
        for Y in (232, H - 232):
            cifra(p, fondo, X, Y)
    cinta(p, fondo, cx, 846, 934, 560, 'CIEN DÓLARES', 84, 24)
    # a la izquierda, un sello; a la derecha, la palabra grabada en gris y el otro encima
    for X, r in ((478, 118), (1850, 128)):
        fondo.lleno(ovalo(X, H / 2, r + 8, r + 8), 0)
    f = letra(236)
    claro(fondo, 1850, 508, 330, 150, .25)
    gris.texto(1850, 588, 'CIEN', f, 255, 16, 4); gris.texto(1850, 588, 'CIEN', f, 0, 16, .5)
    M = np.asarray(gris.im).copy(); lleno = Plancha(); lleno.texto(1850, 588, 'CIEN', f, 255, 16, 1)
    yy = np.arange(H * K)[:, None]; M = np.maximum(M, np.where((yy // K) % 6 < 3, np.asarray(lleno.im), 0)); gris.im = Image.fromarray(M.astype(np.uint8)); gris.d = ImageDraw.Draw(gris.im)
    sello(verde, 478, H / 2, 112); sello(verde, 1850, H / 2, 124)
    s = letra(55, 'franklin.woff2')
    for X, Y in ((1672, 350), (722, 694)):
        claro(fondo, X, Y - 24, 260, 46, .1); verde.texto(X, Y, 'HB 45350100 A', s, aire=4, grueso=2.2)
    p.texto(1640, 716, 'ILUSTRACIÓN SIN VALOR', letra(27, 'franklin.woff2'), aire=3)
    return estampar(fondo, gris, verde, p)


def estampar(fondo, gris, verde, p):
    r = np.random.default_rng(7); o = np.full((H * K, W * K, 3), PAPEL, np.float32)
    nube = Image.fromarray(r.normal(0, 1, (H // 6, W // 6)).astype(np.float32)).resize((W * K, H * K), Image.BICUBIC)      # el papel nunca es parejo
    o += np.asarray(nube)[..., None] * .9
    for capa, color, a in ((fondo, (70, 126, 90), .46), (gris, GRIS, .72), (p, TINTA, .96), (verde, VERDE, .93)):
        m = (np.asarray(capa.im, np.float32) / 255 * a)[..., None]; o = o * (1 - m) + np.array(color, np.float32) * m
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)


if __name__ == '__main__':
    grabar(sys.argv[1], len(sys.argv) > 3).save(sys.argv[2])
