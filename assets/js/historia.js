/*
 * La historia de la maqueta: qué se ve en cada tramo de la página.
 * Es decorativa. Si no hay WebGL2, si se pidió menos movimiento o si la conexión es de ahorro,
 * <html> no lleva la clase va-3d, este archivo no hace nada y la página muestra fotos de la misma escena.
 */
const raiz = document.documentElement;
const uno = (s) => document.querySelector(s);
const escena = uno('.escena');
const compacto = matchMedia('(max-width: 1023px)');                          // teléfono y tableta: los seis pasos son un escenario quieto
const acostado = matchMedia('(max-width: 1023px) and (max-height: 500px) and (orientation: landscape)');
const angosto = matchMedia('(max-width: 1023px) and (min-height: 501px), (max-width: 1023px) and (orientation: portrait)');  // la maqueta arriba, el texto abajo (parado, el teclado abierto no cuenta como acostado)
const tactil = matchMedia('(pointer: coarse)').matches;
const VERSION = '?v=5';                                                    // subirla al volver a exportar la maqueta: el navegador guarda estos archivos un año
const banco = new URLSearchParams(location.search).has('banco');            // para las fotos del taller: dibuja aunque no haya placa de video

/* ------------------------------------------------ medidas del edificio (las mismas de taller/edificio.py) */
/* el valor de la propiedad se mide hasta la crestería del techo; la cúpula sobresale, como en el código urbanístico.
   Se presta hasta el 35 %, y hasta el 45 % si es para comprar otra propiedad */
const C = 4.4, L = 18.84, ALTO = 29.4, TECHO = 22.4, NIVEL = 0.35 * TECHO, NIVEL_OTRA = 0.45 * TECHO, PISOS = [5.15, 9.72, 13.42, 16.9, 18.5, 21.75], EJES = [5.02, 8.32, 11.62, 14.92, 18.22];
const BLANCO = [4, 4, 11.4];
const TODO = [[-7.75, -7.75, -1.55], [-7.75, 24.79, -1.55], [25.59, -7.75, -1.55], [-7.75, -7.75, -0.2], [4.36, 4.36, ALTO]];
const REGLA = [-0.4, 25.05];                      // la regla de alturas, por fuera de la medianera vecina
const PUERTA = [[-3.4, 7, -0.2], [7, -3.4, -0.2], [0, C, 7.6], [C, 0, 7.6]];

/* ------------------------------------------------ luces */
const TARDE = { sol: [1, 1], cie: [1, 1], cS: [1.18, 0.56, 0.25], cA: [0.1, 0.15, 0.198], cW: [4.4, 1.5, 0.36], fondo: [0.018, 0.027, 0.021], exp: 1, brillo: 0.5, vin: 0.34, nivel: -3, linea: 0 };
const CLARA = { ...TARDE, cS: [1.42, 0.78, 0.4], cA: [0.14, 0.185, 0.21] };
const CORTE = { ...TARDE, sol: [1.35, 0.06], cie: [1.3, 0.62], nivel: NIVEL, linea: 1 };
const FIRMA = { ...TARDE, cS: [0.72, 0.33, 0.15], cA: [0.082, 0.122, 0.165], nivel: 40 };
const NOCHE = { ...TARDE, cS: [0, 0, 0], cA: [0.043, 0.07, 0.104], cW: [4.7, 1.62, 0.38], fondo: [0.0088, 0.0135, 0.0118], brillo: 0.75, nivel: 40 };

/* ------------------------------------------------ tomas: cámara + luz + qué líneas se dibujan
   lineas: lote, frentes, alturas, nivel, catastro · velo: sombra detrás del texto · par: cuánto acompaña al mouse
   chica: la caja que se encuadra en el teléfono · sangra: en el teléfono, cuánto se salen a los lados y abajo las puntas de la mesa, para que el edificio se vea más grande */
const TOMAS = {
  portada: { az: 222, el: 14, d: 105, caja: TODO, luz: TARDE, foco: 0.016, par: 1 },
  'inicio-pasos': { az: 229, el: 17, d: 100, caja: TODO, sangra: [0.07, 0.09], luz: TARDE, foco: 0.016, par: 1 },
  esquina: { az: 233, el: 15, d: 90, caja: TODO, sangra: [0.09, 0.12], luz: TARDE, foco: 0.02, par: 1 },
  lote: { az: 226, el: 38, d: 110, caja: [...TODO, [L, L, 22], [0, L, 22], [L, 0, 22]], sangra: [0.05, 0.1], luz: CLARA, lineas: [1, 0, 0, 0, 1], foco: 0, velo: 0.8, par: 0.6 },
  medidas: { az: 219, el: 12, d: 110, caja: [...TODO, [...REGLA, 30]], chica: [[REGLA[0], REGLA[1] + 2.6, 0], [...REGLA, 30], [-7.75, -7.75, -1.55], [20.6, -7.75, -1.55], [4.36, 4.36, ALTO]], sangra: [0, 0.08], luz: CLARA, lineas: [0, 1, 1, 0, 0], foco: 0, par: 0.5 },
  nivel: { az: 226, el: 8, d: 120, caja: [...TODO, [REGLA[0], REGLA[1] + 2, 24]], chica: [[REGLA[0], REGLA[1] + 2.6, 0], [-3, -3, -1.5], [L, 0, 0], [4.36, 4.36, ALTO]], sangra: [0, 0.08], luz: CORTE, lineas: [0, 0, 0, 1, 0], foco: 0, par: 0.5 },
  puerta: { az: 218, el: 4, d: 62, caja: PUERTA, luz: FIRMA, foco: 0.05, velo: 1, par: 0.5 },
  noche: { az: 217, el: 11, d: 96, caja: TODO, sangra: [0.09, 0.12], luz: NOCHE, foco: 0.014, par: 0.8 },
  frente: { az: 225, el: 0, d: 420, luz: NOCHE, foco: 0, par: 0 },
  cierre: { az: 213, el: 9, d: 92, caja: TODO, sangra: [0.07, 0], luz: NOCHE, foco: 0.016, par: 1 },
};
const SIN = [0, 0, 0, 0, 0];

/* ------------------------------------------------ líneas de plano: [a, b, grupo, inicio, fin, grosor] */
function plano() {
  const s = [], z = 0.03, o = -4.7, n = -Math.SQRT1_2;
  const linea = (a, b, g, i = 0, f = 1, w = 1) => s.push([...a, ...b, g, i, f, w]);
  const cadena = (v, g, i, f, w) => { const l = v.slice(1).map((p, k) => Math.hypot(...p.map((x, j) => x - v[k][j]))), T = l.reduce((a, b) => a + b); let k = 0; v.slice(1).forEach((p, j) => { linea(v[j], p, g, i + ((f - i) * k) / T, i + ((f - i) * (k + l[j])) / T, w); k += l[j]; }); };
  // 0 · el lote, como lo describe la escritura
  const v = [[0, L], [0, C], [C, 0], [L, 0], [L, L], [0, L]].map(([x, y]) => [x - (x === 0 ? 0.14 : 0), y - (y === 0 ? 0.14 : 0), z]);
  cadena(v, 0, 0.1, 1, 2.6);
  // 1 · frentes y ochava, con una marca a 45° en cada paño
  const marca = (p, d, g, t) => linea([p[0] - d[0], p[1] - d[1], p[2] - (d[2] || 0)], [p[0] + d[0], p[1] + d[1], p[2] + (d[2] || 0)], g, t, t + 0.04, 1.6);
  linea([o, L, z], [o, C, z], 1, 0.05, 0.4); linea([L, o, z], [C, o, z], 1, 0.05, 0.4);
  for (const y of [L, ...EJES, C]) { const t = 0.05 + (0.35 * (L - y)) / (L - C); marca([o, y, z], [0.22, 0.22], 1, t); marca([y, o, z], [0.22, 0.22], 1, t); }
  for (const y of [L, C]) { const t = 0.05 + (0.35 * (L - y)) / (L - C); linea([-0.35, y, z], [o - 0.5, y, z], 1, t, t + 0.2, 0.7); linea([y, -0.35, z], [y, o - 0.5, z], 1, t, t + 0.2, 0.7); }
  const P = [[0, C], [C, 0]].map(([x, y]) => [x + 0.25 * n, y + 0.25 * n]), Q = [[0, C], [C, 0]].map(([x, y]) => [x + n * 4.7, y + n * 4.7]);
  linea([...Q[0], z], [...Q[1], z], 1, 0.45, 0.75);
  P.forEach((p, i) => linea([...p, z], [p[0] + n * 5, p[1] + n * 5, z], 1, 0.42 + 0.3 * i, 0.6 + 0.3 * i, 0.7));
  Q.forEach((q, i) => marca([...q, z], [0, 0.3], 1, 0.45 + 0.28 * i));
  // 2 · alturas
  const h = REGLA;
  linea([...h, 0], [...h, ALTO], 2, 0.1, 0.85);
  for (const nz of [0, ...PISOS, ALTO]) {
    const t = 0.1 + (0.75 * nz) / ALTO;
    marca([...h, nz], [0.14, -0.2, 0.22], 2, t);
    if (nz !== ALTO) linea([-0.1, L, nz], [h[0], h[1] + 0.35, nz], 2, t, t + 0.12, 0.7);
  }
  linea([4.36, 4.36, ALTO], [h[0], h[1] + 0.35, ALTO], 2, 0.8, 1, 0.7);
  // 3 · el 35 % y, más fina, la marca del 45 %
  linea([...h, 0], [...h, TECHO], 3, 0, 0.8, 0.8);
  linea([...h, 0], [...h, NIVEL], 3, 0, 1, 3.4);
  linea([-0.1, L, TECHO], [h[0], h[1] + 0.35, TECHO], 3, 0.7, 0.9, 0.8);
  linea([-0.1, L, NIVEL_OTRA], [h[0], h[1] + 0.35, NIVEL_OTRA], 3, 0.6, 0.8, 0.8);
  linea([-0.1, L, NIVEL], [h[0], h[1] + 0.35, NIVEL], 3, 0.5, 0.7, 1.3);
  linea([h[0], h[1] - 0.45, 0], [h[0], h[1] + 0.45, 0], 3, 0, 0.1, 1);
  // 4 · la maqueta apoyada sobre el catastro: las otras tres esquinas y el resto de la manzana, dibujados en la mesa
  const M = -1.53, R = 17.32, V = 2.9;
  const cat = (a, b, i, f, w = 0.75) => { linea([a[0], a[1], M], [b[0], b[1], M], 4, i, f, w); linea([a[1], a[0], M], [b[1], b[0], M], 4, i, f, w); };
  const lado = (x0, y0, dir, sx, largos, i0) => {      // parcelas sobre una línea municipal vertical (y su simétrica)
    largos.forEach(([y, hondo], k) => { const t = i0 + 0.05 * k; cat([x0, y0 + dir * y], [x0 + sx * hondo, y0 + dir * y], t, t + 0.25, 0.55); if (k) cat([x0 + sx * largos[k - 1][1], y0 + dir * largos[k - 1][0]], [x0 + sx * largos[k - 1][1], y0 + dir * y], t, t + 0.2, 0.55); });
  };
  cat([0, 25.6], [0, 66], 0, 0.5); cat([-V, 25.6], [-V, 66], 0.05, 0.5, 0.55);
  lado(0, 25.9, 1, 1, [[2.2, 27], [10.9, 22], [19.5, 31], [28.2, 18], [37, 24]], 0.2);
  cat([-R, C], [-R, 66], 0.1, 0.6); cat([-R, C], [-R - C, 0], 0.1, 0.2); cat([-R - C, 0], [-62, 0], 0.15, 0.6);
  cat([-R + V, C], [-R + V, 66], 0.1, 0.6, 0.55); cat([-R + V, C], [-R - C, -V], 0.1, 0.2, 0.55); cat([-R - C, -V], [-62, -V], 0.15, 0.6, 0.55);
  lado(-R, C, 1, -1, [[8.7, 26], [17.3, 19], [26, 33], [34.6, 22], [43.3, 28]], 0.25);
  linea([-R, -R - C, M], [-R - C, -R, M], 4, 0.1, 0.2, 0.75); linea([-R + V, -R - C, M], [-R - C, -R + V, M], 4, 0.1, 0.2, 0.55);
  cat([-R, -R - C], [-R, -66], 0.15, 0.6); cat([-R + V, -R - C], [-R + V, -66], 0.15, 0.6, 0.55);
  lado(-R, -R - C, -1, -1, [[8.7, 22], [17.3, 30], [26, 18], [34.6, 25]], 0.25);
  const eje = -R / 2 - 1.45;
  for (let k = 0; k < 15; k++) { const y = 26 + k * 2.6; if (y < 64) { cat([eje, y], [eje, y + 1.7], 0.3, 0.6, 0.55); cat([eje, y + 2.1], [eje, y + 2.25], 0.3, 0.6, 0.55); } const q = -10 - k * 2.6; cat([eje, q], [eje, q - 1.7], 0.3, 0.6, 0.55); cat([eje, q - 2.1], [eje, q - 2.25], 0.3, 0.6, 0.55); }
  return s;
}
/* rótulos: texto, dónde, grupo de líneas, cuándo aparece y cómo se apoya.
   linea: acompaña la cota por abajo · alto: de pie, junto a la regla · cifra: derecha, junto a su marca; a la izquierda de la regla si hay lugar y, si no, apoyada en la línea */
const ROTULOS = [
  ['Frente', [-4.7, 11.6, 0], 1, 0.4, 'linea', [0, -1, 0]], ['Frente', [11.6, -4.7, 0], 1, 0.4, 'linea', [1, 0, 0]], ['Ochava', [-1.12, -1.12, 0], 1, 0.75, 'linea', [0.7, -0.7, 0]],
  ['Altura', [...REGLA, 13], 2, 0.6, 'alto'], ['35%', [...REGLA, NIVEL], 3, 0.6, 'cifra'], ['45%', [...REGLA, NIVEL_OTRA], 3, 0.8, 'cifra es-chico'],
  ['Valor de la propiedad', [...REGLA, (NIVEL_OTRA + TECHO) / 2 + 0.4], 3, 0.8, 'alto', [NIVEL_OTRA, TECHO]],
];

/* ------------------------------------------------ utilidades */
const mezclar = (a, b, t) => (Array.isArray(a) ? a.map((x, i) => mezclar(x, b[i], t)) : a + (b - a) * t);
const suave = (t) => t * t * (3 - 2 * t);
const tope = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const copia = (e) => JSON.parse(JSON.stringify(e));

/* ubica una caja del edificio dentro de una zona de la pantalla */
function encuadrar(t, zona) {
  const az = (t.az * Math.PI) / 180, el = (t.el * Math.PI) / 180, dh = t.d * Math.cos(el);
  const ojo = [BLANCO[0] + Math.cos(az) * dh, BLANCO[1] + Math.sin(az) * dh, BLANCO[2] + t.d * Math.sin(el)];
  const f = [-Math.cos(az), -Math.sin(az)], r = [f[1], -f[0]];
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of t.caja) {
    const dx = p[0] - ojo[0], dy = p[1] - ojo[1], w = dx * f[0] + dy * f[1];
    const X = (dh * (dx * r[0] + dy * r[1])) / w, Y = -((dh * (p[2] - ojo[2])) / w + (ojo[2] - BLANCO[2]));
    x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
  }
  // en el teléfono las puntas de la mesa pueden salirse: a los lados, de la pantalla; la de adelante, por debajo, donde la maqueta se funde con el fondo. La cúpula, nunca
  const [lados, abajo] = (angosto.matches && t.sangra) || [0, 0], poco = t.chica ? 1 : 1 + 3 * tope((210 - zona.h) / 110);      // poco: en una pantalla baja se recorta más de la calle
  const px = Math.min((zona.w * (1 + 2 * lados)) / (x1 - x0), (zona.h * (1 + abajo * poco)) / (y1 - y0));
  return camara(t, px, zona.x + zona.w / 2 - (px * (x0 + x1)) / 2, zona.y + Math.max(zona.h, px * (y1 - y0)) / 2 - (px * (y0 + y1)) / 2);
}
const camara = (t, px, cx, cy) => ({ az: t.az, el: t.el, d: t.d, x: BLANCO[0], y: BLANCO[1], z: BLANCO[2], px, cx, cy });

/* la foto fija de la portada se sacó con esta misma cámara: así el 3D la reemplaza sin que se note */
const FOTO = { lado: 1600, px: 29, cx: 800, cy: 850 };
/* y el alzado en tinta (taller/plano.py) abarca 38 × 34 m, con el blanco a 21,4 m del borde de arriba */
const LAMINA = { ancho: 38, arriba: 21.4 };

/* ------------------------------------------------ dónde está cada toma en la página */
const velo = uno('.escena__velo'), lienzo = escena && escena.querySelector('canvas');
const datos = uno('.portada__datos'), riel = uno('.pasos__riel'), fijo = uno('.pasos__fijo'), titulo = uno('.pasos__titulo'), pasos = [...document.querySelectorAll('.paso')], ULTIMO = pasos.length - 1;
const sonda = document.createElement('div');
let W = 0, H = 0, puntos = [], tapado = [], v = null, alCambiar = () => {};
let paradas = [], secciones = [], T = 1, hoja = 0, lamina = 0, notas = 0, final = 0, leidos = 0;   // dónde descansa cada paso, cuánto hay entre uno y otro, y dónde empiezan la hoja, la lámina, las ventajas y el cierre; leidos, cuando ya pasaron los datos de la portada

/* En el teléfono la maqueta no se corre con el desplazamiento: vive adentro de la sección que se está viendo y viaja con ella, como una foto.
   Es siempre el mismo lienzo; se muda de una sección a otra mientras las dos están fuera de la vista. */
const casa = document.createElement('div'), casas = [uno('.portada__vista'), casa, uno('.cierre')];
casa.className = 'pasos__casa';
let mudanzas = [0, 0], salida = 1e9;                         // dónde se muda, y desde dónde se destapa entera en los pasos
const suCasa = (y) => (angosto.matches ? casas[y < mudanzas[0] ? 0 : y < mudanzas[1] ? 1 : 2] : document.body);
function mudar(a) {
  if (escena.parentNode === a) return;
  a === document.body ? uno('main').before(escena) : a.prepend(escena);
}
let modo = '';                                              // al girar el teléfono o cambiar el ancho, lo que había puesto el otro modo se borra
function cambiarDeModo() {
  const m = angosto.matches ? 'angosto' : compacto.matches ? 'acostado' : 'ancho';
  if (m === modo) return;
  modo = m; for (const k in previo) delete previo[k];
  for (const x of [escena, velo, titulo, nav, ...pasos]) x.removeAttribute('style');
  fijo.classList.remove('abierto');
  if (angosto.matches !== (escena.parentNode !== document.body)) mudar(angosto.matches ? casas[0] : document.body);
}

function medir() {
  cambiarDeModo();
  const chico = angosto.matches, y = scrollY;
  const caja = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top + y, w: r.width, h: r.height }; };
  W = lienzo.offsetWidth; H = lienzo.offsetHeight;
  const vh = chico ? fijo.offsetHeight : H, banda = sonda.offsetHeight, barra = uno('.barra__in').offsetHeight;
  const ventana = chico ? casa.offsetHeight : H;              // hasta dónde se ve la maqueta en los pasos
  const lado = chico ? { x: 4, y: barra + 10, w: W - 8, h: ventana - barra - 32 } : acostado.matches ? { x: W * 0.45, y: barra + 6, w: W * 0.54, h: H - barra - 16 } : { x: W * 0.37, y: barra + 14, w: W * 0.61, h: H - barra - 40 };
  puntos = [];
  const poner = (id, desde, hasta, cam, corte = 0) => puntos.push({ id, desde, hasta: Math.max(desde, hasta), cam, corte });
  const f = caja(uno('.portada__marco img')), k = f.w / FOTO.lado, r0 = caja(riel), v0 = caja(casas[0]);
  hoja = caja(uno('#consultar')).y; lamina = caja(uno('.calco')).y; notas = caja(uno('#beneficios')).y; final = caja(uno('.cierre')).y;
  // desde dónde la mitad de los datos de la portada ya pasó por debajo de la barra
  { const d = caja(datos); leidos = d.y + d.h / 2 - barra; }
  // en el teléfono el escenario queda quieto un rato corto: los pasos se reparten en ese recorrido, que no se ve
  T = compacto.matches ? (lamina - fijo.offsetHeight - r0.y) / ULTIMO : (r0.h - fijo.offsetHeight) / (ULTIMO + 1); paradas = pasos.map((_, i) => r0.y + i * T);
  const inicio = caja(uno('.pasos')).y - barra + 6, fin = paradas[ULTIMO];
  topes = compacto.matches ? [inicio, ...paradas, notas] : [...paradas, notas];
  // las secciones de después: dónde queda cada una justo en la pantalla, igual que si se llegara por su enlace
  const aire = parseFloat(getComputedStyle(raiz).scrollPaddingTop) || 0, fondo = raiz.scrollHeight - innerHeight;
  secciones = [notas, ...[...document.querySelectorAll('.papeles > section')].map((e) => Math.min(fondo, caja(e).y - aire - (parseFloat(getComputedStyle(e).scrollMarginTop) || 0))), Math.min(fondo, final)];
  const pie = v0.y + v0.h, corte = H - ventana, dibujo = uno('.calco__dibujo');
  mudanzas = [(pie + paradas[0] - vh * 1.25) / 2, (lamina + final - vh * 1.25) / 2];
  // el papel sube y tapa los pasos como están. Sólo si el dibujo que trae apoya más abajo que la ventana, un momento antes el texto se va y la maqueta se descubre hasta la vereda
  const abierta = chico ? Math.min(H, Math.max(ventana, dibujo.offsetTop + dibujo.offsetHeight + 26)) : H, abre = abierta > ventana + 8;
  salida = abre ? fin + Math.max(vh * 0.05, vh * 0.86 - abierta) : 1e9;
  if (chico) casa.style.setProperty('--abierta', abierta + 'px');
  poner('portada', 0, chico ? mudanzas[0] : 0, camara(TOMAS.portada, FOTO.px * k, f.x + FOTO.cx * k, f.y + FOTO.cy * k - (chico ? pie - H : 0)));
  if (chico) poner('inicio-pasos', mudanzas[0] + 1, paradas[0] - vh * 0.24, encuadrar(TOMAS['inicio-pasos'], lado), corte);
  pasos.forEach((e, i) => {
    const id = e.dataset.toma, t = TOMAS[id], cam = encuadrar(chico && t.chica ? { ...t, caja: t.chica } : t, lado);
    if (compacto.matches) poner(id, i ? paradas[i] : paradas[0] - vh * 0.1, i < ULTIMO ? paradas[i] : abre ? salida : fin + vh * 0.05, cam, corte);
    else poner(id, i ? paradas[i] - T * 0.1 : paradas[0] - vh * 0.1, paradas[i] + T * 0.1, cam, corte);
  });
  for (const e of document.querySelectorAll('[data-toma]')) {
    const id = e.dataset.toma, T = TOMAS[id], r = caja(e);
    if (id === 'frente') {
      const d = dibujo, px = d.offsetWidth / LAMINA.ancho, cam = camara(T, px, d.offsetLeft + d.offsetWidth / 2, d.offsetTop + LAMINA.arriba * px);
      if (chico) poner(id, fin + Math.max(vh * 0.2, vh - abierta), mudanzas[1], cam, H - abierta);
      else poner(id, compacto.matches ? fin + vh * 0.2 : r.y - vh * 1.25, r.y + vh * 0.2, cam);
    } else if (id === 'cierre') {
      // teléfono: la casa empieza justo debajo de la barra (--casa, en sitio.css, hace la misma cuenta) y su ventana llega hasta donde empieza el texto. Computadora: la madera se apoya en la raya del pie
      const alto = Math.min(H, uno('.cierre__in').offsetTop > 180 ? uno('.cierre__in').offsetTop + 8 : banda);
      if (chico) casas[2].style.setProperty('--ventana', alto + 'px');
      poner(id, chico ? mudanzas[1] + 1 : r.y - vh, 1e7, encuadrar(T, chico ? { ...lado, y: barra + 12, h: Math.min(banda, lado.w * 0.866) } : acostado.matches ? lado : { ...lado, h: H - lado.y - uno('.cierre__pie').offsetHeight + 14 }), chico ? H - alto : 0);
    }
  }
  // fuera de la vista no se dibuja; en el teléfono se retoma un poco antes de que asome, así nunca aparece con el dibujo viejo
  const asoma = Math.max(vh, H) * 1.03;                       // la pantalla entera, con la barra del navegador guardada
  // en la portada del teléfono la maqueta termina antes que su ventana: con el formulario en la pantalla queda sólo el fondo, que ya está pintado
  tapado = chico ? [[Math.min(pie, f.y + f.h * 0.9), paradas[0] - vh * 1.25, paradas[0] - asoma], [lamina, final - vh * 1.25, final - asoma]] : [[lamina, final - vh]];
}

function tramo(y) {
  if (enEscena(y) || fijado >= 0) y = paradas[pasoEn(y)];
  let i = 0; while (i < puntos.length - 1 && y > puntos[i].hasta) i++;
  const b = puntos[i];
  if (y >= b.desde || !i) return [b, b, 0];
  const a = puntos[i - 1];
  return [a, b, suave(tope((y - a.hasta) / Math.max(1, b.desde - a.hasta)))];
}
const oculta = (y) => tapado.some(([a, b]) => y >= a && y <= b);
// todavía no asomó: alcanza con tenerla dibujada, quieta
const antesala = (y) => tapado.some(([, b, c]) => y > b && y < c);

/* qué paso toca. En el teléfono lo decide el gesto (fijado) y, si no hubo gesto, el lugar del recorrido */
let paso = 0, fijado = -1;
const enEscena = (y) => compacto.matches && y >= paradas[0] - 1 && y <= paradas[ULTIMO] + 1;
const pasoEn = (y) => (compacto.matches && fijado >= 0 ? fijado : tope(Math.round((y - paradas[0]) / T), 0, ULTIMO));

/* lo que cambia con el desplazamiento: el velo detrás del texto y el texto de cada paso. En el teléfono no se toca nada por cuadro: sólo al cambiar de paso */
const previo = {};
const estilo = (clave, valor, poner) => { if (previo[clave] !== valor) { previo[clave] = valor; poner(valor); } };
function marcar(n) {
  paso = n;
  pasos.forEach((e, i) => { e.classList.toggle('activo', i === n); e.classList.toggle('antes', i < n); });
  escalones.forEach((b, i) => { i === n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
  nav.classList.toggle('escalones--fin', n === ULTIMO); nav.style.setProperty('--n', n);
  if (n) for (const i of document.querySelectorAll(n < 3 ? '.calco img' : '.papeles img')) i.loading = 'eager';
  if (n > 2) document.dispatchEvent(new Event('hba:sigue'));      // los dibujos de las ventajas y la foto que sigue se arman ahora, con la página quieta, y no al salir de los pasos: ya tienen que estar cuando la maqueta les deja el lugar
}
function acomodar(y) {
  estilo('n', pasoEn(y), marcar);
  estilo('enPasos', enEscena(y), (x) => raiz.classList.toggle('en-pasos', x));      // sitio.js: mientras el escenario está quieto, la barra también
  if (angosto.matches) { mudar(suCasa(y)); estilo('abierta', y > salida && fijado < 0, (x) => fijo.classList.toggle('abierto', x)); return; }
  const [a, b, t] = tramo(y);
  estilo('velo', +mezclar(TOMAS[a.id].velo || 0, TOMAS[b.id].velo || 0, t).toFixed(2), (x) => { velo.style.opacity = x; });
  if (compacto.matches) return;
  const sale = 1 - suave(tope(((y - paradas[ULTIMO]) / T - 0.16) / 0.42)), alto = 60;
  pasos.forEach((e, i) => {
    const d = (y - paradas[i]) / T, q = i ? d : Math.max(0, d), o = i === ULTIMO && d > 0 ? sale : 1 - suave(tope((Math.abs(q) - 0.12) / 0.3));
    estilo('paso' + i, o <= 0 ? '0' : `${o.toFixed(3)} ${(-q * alto).toFixed(1)}`, (x) => { const [op, dy] = x.split(' '); e.style.opacity = op; e.style.transform = dy && +dy ? `translateY(${dy}px)` : 'none'; });
  });
  estilo('sale', +sale.toFixed(3), (x) => { nav.style.opacity = x; nav.style.visibility = x ? '' : 'hidden'; titulo.style.opacity = x; });
}

/* ------------------------------------------------ desplazamiento asistido: con un gesto se pasa al paso siguiente
   La página sigue siendo la que se desplaza (barra, dedo, teclado y lector andan como siempre); acá sólo se completa el tramo. */
const nav = document.createElement('nav'), escalones = [];
let topes = [];                                          // dónde se detiene: el título (hasta 1023 px), los seis pasos y las ventajas
let viaje = 0, rumbo = 0, meta = 0, dedo = false, suelto = false, lugar = scrollY, rodada = 0, quieta = () => {};   // rodada: cuándo llegó el último giro de rueda
const soltarse = () => { cancelAnimationFrame(viaje); viaje = 0; raiz.classList.remove('viajando'); };
const enElLugar = (destino) => enEscena(destino) && enEscena(scrollY);      // en el teléfono, de un paso a otro no hay viaje: cambia el escenario
/* velocidad, en px por ms: si la página ya venía andando, no arranca de cero, sólo frena */
function viajar(destino, velocidad = 0) {
  if (!tactil) return deslizar(destino, velocidad);
  soltarse();
  if (enElLugar(destino)) return pasar(paradas.indexOf(destino));
  raiz.classList.add('viajando');
  const y0 = scrollY, d = destino - y0, ms = velocidad ? tope((3 * d) / velocidad, 260, 900) : tope(480 + Math.abs(d) * 0.8, 520, 1700); let t0 = 0;
  meta = destino; rumbo = Math.sign(d);
  const cuadro = (t) => {
    t0 ||= t; const k = Math.min(1, (t - t0) / ms);
    scrollTo({ top: y0 + d * (velocidad ? 1 - (1 - k) ** 3 : 0.5 - 0.5 * Math.cos(Math.PI * k)), behavior: 'instant' });
    if (k < 1) viaje = requestAnimationFrame(cuadro); else { soltarse(); lugar = scrollY; }
  };
  viaje = requestAnimationFrame(cuadro);
}
/* con rueda, panel táctil o teclado: un resorte que no rebota. Responde en el momento y, si a mitad de camino se pide otro paso, sigue de largo sin frenar.
   La meta también se corre de a poco: por eso arranca suave */
const RESORTE = { y: 0, v: 0, meta: 0, w: 12, t: 0 };
function deslizar(destino, velocidad = 0) {
  const r = RESORTE;
  if (enElLugar(destino)) { soltarse(); r.t = 0; return pasar(paradas.indexOf(destino)); }
  const sigue = viaje && r.t;
  if (!sigue) { soltarse(); r.y = scrollY; r.v = velocidad * 1000; r.meta = velocidad ? destino : r.y; r.t = 0; }
  const d = Math.abs(destino - r.y);
  meta = destino; rumbo = Math.sign(destino - r.y) || 1; r.w = Math.max(tope(13.6 - (5 * d) / H, 7, 11.6), velocidad ? tope((1100 * velocidad) / Math.max(1, d), 0, 30) : 0);
  if (sigue) return;
  raiz.classList.add('viajando');
  const cuadro = (t) => {
    // si alguien arrastra la barra de desplazamiento, manda él
    if (r.t && Math.abs(scrollY - r.puesto) > 4 && t - rodada > 300) { r.t = 0; soltarse(); return quieta(); }
    const dt = tope((t - (r.t || t - 16)) / 1000, 0.001, 0.1); r.t = t;
    r.meta += (meta - r.meta) * (1 - Math.exp(-dt * 26));
    const x = r.y - r.meta, k = (r.v + r.w * x) * dt, e = Math.exp(-r.w * dt);
    r.v = (r.v - r.w * k) * e; r.y = r.meta + (x + k) * e;
    if (Math.abs(meta - r.y) < 1.2 && Math.abs(r.v) < 30) { scrollTo({ top: meta, behavior: 'instant' }); r.t = 0; soltarse(); lugar = scrollY; return; }
    scrollTo({ top: r.y, behavior: 'instant' }); r.puesto = scrollY; viaje = requestAnimationFrame(cuadro);
  };
  viaje = requestAnimationFrame(cuadro);
}
const enPasos = (y) => y > topes[0] - 2 && y < notas - 2;
const proxima = (dir, y) => (dir > 0 ? topes.find((t) => t > y + 4) : topes.filter((t) => t < y - 4).pop());
const irAlPaso = (i) => (compacto.matches ? llevar(i) : viajar(i > ULTIMO ? notas : paradas[i]));

/* ------------------------------------------------ teléfono: los seis pasos en un escenario quieto
   El escenario se pega arriba (sticky) durante un recorrido corto que no se ve: ataja la inercia de quien llega y nada más. El paso lo cambia el gesto,
   no los píxeles: apenas el dedo se mueve, para arriba, para abajo o al costado, el texto y la casa pasan solos al siguiente.
   Antes del primero y después del último no se toca nada: la página sigue con el dedo. Y un envión fuerte se va de los pasos desde cualquiera de ellos. */
let mano = null, llevando = false, reposo = 0;
const existe = (i) => i >= 0 && i <= ULTIMO;
/* la posición vuelve, sin que se vea, al lugar de su paso: así el gesto que viene siempre tiene recorrido */
function asentar() {
  if (!vivo || (mano && mano.abajo) || viaje) return;
  llevando = false; mano = null;
  if (fijado < 0) return;
  const y = paradas[fijado];
  if (enEscena(scrollY) && Math.abs(scrollY - y) > 1) scrollTo({ top: y, behavior: 'instant' });
  fijado = -1;
}
const reposar = (ms = 150) => { clearTimeout(reposo); reposo = setTimeout(asentar, ms); };
function pasar(i) { fijado = i; acomodar(scrollY); alCambiar(false, scrollY); reposar(mano && mano.abajo ? 150 : 0); }
/* la flecha y los números: si el escenario ya está en su lugar, cambia en el acto; si no, la página lo trae */
function llevar(i) {
  soltarse(); llevando = true;
  if (existe(i)) { fijado = i; acomodar(scrollY); alCambiar(false, scrollY); }
  if (existe(i) && enEscena(scrollY)) return reposar(0);
  scrollTo({ top: existe(i) ? paradas[i] : notas, behavior: 'smooth' }); reposar(400);
}
/* lo que queda del recorrido no se ve: el envión arranca desde el borde, a la velocidad del dedo */
function salir(dir, v) {
  fijado = -1; scrollTo({ top: dir > 0 ? paradas[ULTIMO] : paradas[0], behavior: 'instant' });
  viajar(dir > 0 ? notas : Math.max(0, Math.min(topes[0], paradas[0] - v * 420)), v);
}
function escenario() {
  addEventListener('touchstart', (e) => {
    if (!compacto.matches || !vivo) return;
    const [t] = e.touches, y = scrollY, cerca = H * 0.15;
    if (viaje || llevando) { soltarse(); llevando = false; }
    if (e.touches.length > 1) return void (mano && (mano.toma = mano.gastado = true, mano.eje = ''));
    mano = { abajo: true, x: t.clientX, y: t.clientY, desde: tope(y, paradas[0], paradas[ULTIMO]), cerca: y > paradas[0] - cerca && y < paradas[ULTIMO] + cerca, toma: !(enEscena(y) && fijo.contains(e.target)), eje: '', dir: 0, gastado: false, marcas: [] };
  }, { passive: true });
  fijo.addEventListener('touchmove', (e) => {
    const g = mano;
    if (!g || g.toma || !compacto.matches) return;
    if (!e.cancelable || e.touches.length > 1) return void (g.toma = true);              // la página ya se está moviendo: sigue ella
    const [t] = e.touches, dx = g.x - t.clientX, dy = g.y - t.clientY, ax = Math.abs(dx), ay = Math.abs(dy);
    if (!ax && !ay) return;
    if (!g.eje) {                                        // el primer movimiento decide si es un cambio de paso o si la página sigue sola
      if (ay >= ax && !existe(paso + Math.sign(dy))) return void (g.toma = true);
      if (Math.max(ax, ay) > 9) { g.eje = ax > ay ? 'x' : 'y'; g.dir = Math.sign(ax > ay ? dx : dy); }
      else if (ax > ay && !(existe(paso - 1) && existe(paso + 1))) return;                 // en las puntas todavía puede ser para irse
    }
    e.preventDefault();
    if (g.eje === 'y') { g.marcas.push([e.timeStamp, dy]); if (g.marcas.length > 12) g.marcas.shift(); }
    if (g.eje && !g.gastado && (g.eje === 'x' ? dx : dy) * g.dir > 16) { g.gastado = true; if (existe(paso + g.dir)) pasar(paso + g.dir); }
  }, { passive: false });
  const levantar = (e) => {
    const g = mano; if (!g || !g.abajo || e.touches.length) return;
    g.abajo = false;
    if (g.eje === 'y' && !g.toma) {
      const fin = g.marcas[g.marcas.length - 1], ini = g.marcas.find((m) => fin[0] - m[0] < 90), v = ini && fin[0] > ini[0] && e.timeStamp - fin[0] < 60 ? (fin[1] - ini[1]) / (fin[0] - ini[0]) : 0;
      if (e.type === 'touchend' && Math.abs(v) > 2.2 && Math.abs(fin[1]) > innerHeight * 0.24 && Math.sign(v) === g.dir) return salir(g.dir, Math.abs(v));
    }
    reposar(enEscena(scrollY) && !g.toma ? 0 : 150);
  };
  addEventListener('touchend', levantar, { passive: true }); addEventListener('touchcancel', levantar, { passive: true });
}
/* cuando la que se mueve es la página: el paso no cambia por la inercia de quien llega, sólo por un gesto hecho sobre el escenario (o si el dedo sigue y sigue) */
function rodar(y) {
  if (!compacto.matches) return;
  reposar();
  if (viaje || llevando) return;
  const g = mano;
  if (g && g.abajo) g.rodo = true;
  if (!enEscena(y)) { fijado = -1; return; }
  if (!g || !g.rodo) return;                             // la barra, el teclado, un enlace: manda el lugar
  if (fijado < 0) fijado = paso;
  const d = y - g.desde, dir = Math.sign(d);
  if (g.toma && !g.gastado && (g.cerca ? Math.abs(d) > 50 : g.abajo && Math.abs(d) > 110) && existe(paso + dir)) { g.gastado = true; fijado = paso + dir; }
}

function asistir() {
  nav.className = 'escalones'; nav.setAttribute('aria-label', 'Pasos');
  pasos.forEach((e, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = i + 1; b.setAttribute('aria-label', `Paso ${i + 1}: ${e.querySelector('h3').textContent}`); b.addEventListener('click', () => irAlPaso(i)); escalones.push(b); });
  const sigue = document.createElement('button');
  sigue.type = 'button'; sigue.className = 'escalones__sigue'; sigue.setAttribute('aria-label', 'Siguiente');
  sigue.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5V20M5 13.5l7 7 7-7"/></svg>';
  sigue.addEventListener('click', () => (compacto.matches ? llevar(paso + 1) : viajar(proxima(1, viaje ? meta : scrollY) || notas)));
  nav.append(...escalones, sigue); fijo.prepend(casa); fijo.append(nav);
  new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { nav.classList.add('escalones--llama'); io.disconnect(); } }, { threshold: 1 }).observe(sigue);
  const seccion = uno('.pasos');
  escenario();

  // en una pantalla ancha con el dedo (una tableta acostada): un gesto, un paso. (Sin scroll-snap: en Safari devuelve la página a la parada anterior al terminar el viaje)
  const enParada = (y) => topes.some((t) => t !== notas && Math.abs(t - y) < 4);
  let toque = null, conDedo = false;                     // conDedo: lo último que movió la página fue el dedo, y con el dedo nada la acomoda
  addEventListener('touchstart', (e) => { dedo = conDedo = true; if (viaje && !seccion.contains(e.target)) soltarse(); }, { passive: true });
  for (const f of ['touchend', 'touchcancel']) addEventListener(f, (e) => { dedo = e.touches.length > 0; toque = null; quieta(); }, { passive: true });
  seccion.addEventListener('touchstart', (e) => { const [t] = e.touches; toque = vivo && !compacto.matches && e.touches.length === 1 && (viaje || enParada(scrollY)) ? { x: t.clientX, y: t.clientY, dir: 0, a: 0 } : null; }, { passive: true });
  seccion.addEventListener('touchmove', (e) => {
    if (!toque || e.touches.length > 1) return void (toque = null);
    const dx = toque.x - e.touches[0].clientX, dy = toque.y - e.touches[0].clientY;
    if (!toque.dir) {                                    // el primer movimiento decide
      if (!e.cancelable || !dy || Math.abs(dx) > Math.abs(dy)) return void (toque = null);
      toque.dir = Math.sign(dy); toque.a = proxima(toque.dir, viaje ? meta : scrollY);
      if (!toque.a) return void (toque = null);          // antes del primero y después del último, la página sigue sola
    }
    e.preventDefault();
    if (toque.a && dy * toque.dir > 16) { viajar(toque.a); toque.a = 0; }
  }, { passive: false });

  /* rueda y panel táctil: un gesto, un paso.
     Se miran a la vez la velocidad (rapida, lenta) y el tamaño de cada aviso (chico, medio): con la página ocupada, algunos navegadores juntan varios en uno solo
     y otros los sueltan todos de golpe, y cada cosa engaña a una sola de las dos medidas. Es un gesto nuevo:
     el que llega después de una pausa, el que vuelve a acelerar encima de la inercia del anterior, o el que sigue empujando sin aflojar, que pasa un paso atrás de otro.
     La inercia sola afloja todo el tiempo: esa nunca cuenta */
  let fuerza = 0, desde = -1e4, rapida = 0, lenta = 0, pico = 0, valle = 0, chico = 0, medio = 0, hondo = 0, junto = 0, minimo = 3, seguidos = 0, hacia = 0, pide = '', afuera = false;
  const leer = (e) => {
    const f = Math.abs(e.deltaY) * (e.deltaMode ? 34 : 1), dir = Math.sign(e.deltaY), pausa = e.timeStamp - rodada, v = f / tope(pausa, 8, 140), hace = e.timeStamp - desde;
    const dientes = e.deltaMode === 1 || (f >= 60 && f === fuerza);
    // apoyar los dedos en el panel mueve un píxel o dos, y al levantarlos puede volver un poquito: eso no es un gesto
    if (pausa > 140 || dir !== hacia) { rapida = lenta = v; chico = medio = f; junto = seguidos = 0; minimo = pausa > 140 ? 3 : 14; afuera = !viaje && !enPasos(scrollY) && Math.abs(scrollY - notas) > 3; }
    rodada = e.timeStamp; fuerza = f; hacia = dir;
    rapida += (v - rapida) * (1 - Math.exp(-pausa / 45)); lenta += (v - lenta) * (1 - Math.exp(-pausa / 260));
    chico += (f - chico) * 0.3; medio += (f - medio) * 0.08;
    if (hace < 180 || rapida > pico) { pico = valle = rapida; hondo = chico; } else { valle = Math.min(valle, rapida); hondo = Math.min(hondo, chico); }
    const antes = junto; junto += f;
    if (antes < minimo) return junto >= minimo && hace > (dientes ? 380 : 230) ? 'nuevo' : '';
    if (hace > 300 && valle < pico * 0.6 && rapida > valle * 2 + 0.5 && chico > hondo * 1.3 + 1) return 'otro';
    return hace > (dientes ? (seguidos ? 300 : 460) : seguidos ? 480 : 820) && rapida > 0.4 && rapida > lenta * 0.86 && chico > medio * 0.88 ? 'empuja' : '';
  };
  const vertical = (e) => !e.ctrlKey && e.deltaY && Math.abs(e.deltaX) <= Math.abs(e.deltaY);
  addEventListener('wheel', (e) => { if (vertical(e)) { pide = leer(e); frenar(e); } }, { passive: true, capture: true });
  const rueda = (e) => {
    const y = scrollY, dir = Math.sign(e.deltaY);
    if (!vivo || !e.cancelable || !vertical(e)) return;
    // a las ventajas se llega con la inercia todavía andando: se gasta ahí. Y desde ahí, para arriba, se vuelve al último paso
    if (!enPasos(y) && !(Math.abs(y - notas) < 3 && (dir < 0 || (rumbo > 0 && meta === notas && !pide)))) return;
    if (afuera) { afuera = false; pide = ''; desde = e.timeStamp; }                                 // el que venía rodando desde la portada para en el primero
    const a = proxima(dir, viaje ? meta : y);
    if (viaje && !a && pide && Math.abs(meta - y) < H * 0.08) return soltarse();                   // ya está casi en las ventajas y quiere seguir: que siga
    if (viaje || a || (dir > 0 && !enPasos(y))) e.preventDefault();                                 // antes del primero y después del último, la página sigue sola
    if (a && pide) { desde = e.timeStamp; seguidos = pide === 'empuja' ? seguidos + 1 : 0; pico = valle = rapida; hondo = chico; deslizar(a); }
  };
  for (const s of [seccion, uno('.pliego')]) s.addEventListener('wheel', rueda, { passive: false });
  /* un envión del panel que viene de la portada no se saltea los pasos: frena en el primero, y ahí muere su inercia.
     Sólo donde la barra de desplazamiento no ocupa lugar: si no, al taparla se correría la página */
  let frena = 0;
  const libre = () => { clearInterval(frena); frena = 0; raiz.classList.remove('parada'); };
  function frenar(e) {
    if (frena) { if (pide && e.timeStamp - desde > 300) libre(); return; }
    const y = scrollY, falta = topes[0] - y;
    if (tactil || !vivo || suelto || viaje || e.deltaY < 0 || rapida < 0.9 || !afuera || falta < 1 || falta > Math.max(H * 0.12, rapida * 110) || innerWidth > raiz.clientWidth) return;
    desde = e.timeStamp; afuera = false; pide = ''; raiz.classList.add('parada'); deslizar(topes[0], rapida);
    frena = setInterval(() => { if (!viaje && performance.now() - rodada > 110) libre(); }, 50);
  }

  addEventListener('keydown', (e) => {
    if (!vivo || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !enPasos(scrollY)) return;
    const q = e.target.closest ? e.target.closest('input,select,textarea,button,a,[contenteditable]') : null, espacio = e.key === ' ';
    if (q && (espacio || !q.closest('.escalones'))) return;
    const dir = e.key === 'ArrowDown' || e.key === 'PageDown' || (espacio && !e.shiftKey) ? 1 : e.key === 'ArrowUp' || e.key === 'PageUp' || (espacio && e.shiftKey) ? -1 : 0, a = dir && proxima(dir, viaje ? meta : scrollY);
    if (a) { e.preventDefault(); if (!viaje || !e.repeat) viajar(a); }
  });

  // si el desplazamiento quedó a mitad de camino, se completa solo hacia donde iba
  let espera = 0, ref = scrollY, sentido = 1;
  /* entre las demás secciones la ayuda es más suave: si al soltar quedó cerca del comienzo de una, la página se acomoda.
     Sólo hacia donde se venía, así nunca devuelve a nadie al lugar del que se quiere ir */
  let gesto = false, origen = scrollY;                      // lugar: la última posición quieta (cuando avisa la rueda, la página ya se movió)
  const partir = () => { if (!gesto) { gesto = true; origen = lugar; } };
  addEventListener('wheel', (e) => { conDedo = false; if (viaje && !enPasos(scrollY) && (!enPasos(meta) || e.deltaY * rumbo < 0)) soltarse(); if (!e.ctrlKey && e.deltaY) partir(); }, { passive: true });
  addEventListener('keydown', (e) => { conDedo = false; if (/^(Arrow(Up|Down)|Page(Up|Down)| )$/.test(e.key)) partir(); });
  addEventListener('pointerdown', (e) => { gesto = false; if (e.pointerType === 'mouse') conDedo = false; });
  const arrimar = (y) => {
    const cerca = H * 0.27, s = secciones.find((s) => Math.abs(s - y) < cerca && Math.abs(origen - s) > Math.abs(y - s) + 2);
    if (gesto && s !== undefined && Math.abs(s - y) > 1.5) viajar(s);
    gesto = false;
  };
  const completar = (y) => {
    if (!dedo && scrollY === y) lugar = y;
    if (viaje || dedo || !vivo || suelto || scrollY !== y || (conDedo && (compacto.matches || !enPasos(y)))) return;                         // si todavía se mueve (un enlace, una máquina lenta), se espera
    const k = topes.findIndex((t) => t > y);
    if (!k) { if (sentido > 0 && topes[0] - y > 1 && y > Math.max(topes[0] - H * 0.3, leidos)) viajar(topes[0]); return; }      // mientras se puedan leer los datos, no se los lleva
    if (k < 0) return arrimar(y);
    const a = topes[k - 1], b = topes[k], poco = Math.min(40, (b - a) * 0.12);            // con moverse un poquito alcanza para pasar
    if (y - a > 1.5 && b - y > 1.5) viajar(sentido > 0 ? (y - a > poco ? b : a) : b - y > poco ? a : b);
  };
  quieta = () => {
    clearTimeout(espera);
    // si nadie giró la rueda, puede ser la barra de desplazamiento agarrada con el mouse: se espera a que la suelten
    espera = setTimeout(() => { const y = scrollY; requestAnimationFrame(() => requestAnimationFrame(() => completar(y))); }, conDedo ? 240 : performance.now() - rodada < 900 || gesto ? 110 : 520);
  };
  addEventListener('scroll', () => {
    const y = scrollY;
    if (y !== ref) { sentido = y > ref ? 1 : -1; ref = y; }
    if (!viaje) quieta();
  }, { passive: true });
}
let vivo = true;

/* ------------------------------------------------ la maqueta */
const CAMPOS = ['sol', 'cie', 'cS', 'cA', 'cW', 'fondo', 'exp', 'brillo', 'vin', 'nivel', 'linea'];

/* El armado de la maqueta va de a un paso por vez, y mientras la persona toca o desplaza la página espera (dos segundos y medio en total, como mucho) */
const gestos = { ultimo: -1e9, cedido: 0 };
for (const g of ['touchstart', 'touchmove', 'pointerdown', 'wheel', 'scroll', 'keydown']) addEventListener(g, () => { gestos.ultimo = performance.now(); }, { passive: true, capture: true });
async function turno() {
  await new Promise((r) => setTimeout(r));
  for (let t = performance.now(); gestos.cedido < 2500 && t - gestos.ultimo < 300;) { await new Promise((r) => setTimeout(r, 50)); const n = performance.now(); gestos.cedido += n - t; t = n; }
}

async function empezar() {
  const canvas = escena.querySelector('canvas'), rotulos = escena.querySelector('.cotas');
  /* lo que decide es lo que el equipo puede, no si se toca o se cliquea: la memoria que declara, lo que tarda la placa en un cuadro (costo) y la conexión */
  const red = navigator.connection || {}, memoria = navigator.deviceMemory || 8, modesto = memoria <= 3, lenta = red.effectiveType === '3g';
  const base = escena.dataset.base || '/assets/maqueta/', opciones = { movil: tactil || angosto.matches, sinPlaca: banco, turno };
  let lado = modesto || lenta || tactil ? 1024 : 2048;       // el teléfono arranca con la luz liviana y pide la otra cuando ya se ve (mejorar)
  const bajar = (u) => fetch(base + u + VERSION, { priority: 'low' }).then((r) => { if (!r.ok) throw new Error(u); return r; });
  // todo se pide junto, y recién cuando se sabe que hay placa de video
  const luz = (l) => { const a = {}; for (const c of 'SAW') (a[c] = bajar(`luz-${c}-${l}.webp`).then((r) => r.blob())).catch(() => {}); return a; };
  const archivos = () => { const bin = bajar('maqueta.bin').then((r) => r.arrayBuffer()); bin.catch(() => {}); return { bin, ...luz(lado) }; };
  let crearVisor, est = null, meta = null, noche = 0, ult = 0, pedido = 0, escala = 1, cuadros = 0, suma = 0, antes = 0, asentada = false, reposo = 0, calma = false, pasadas = 0;

  /* El teléfono puede quitarle la placa de video a la página cuando pasa a otra aplicación, por ejemplo al abrir WhatsApp.
     Mientras no vuelve queda la foto fija; cuando vuelve, la maqueta se arma de nuevo donde estaba. */
  let perdido = false, vueltas = 0, visto = 0, apretado = 1, relevo = null;   // relevo: la luz fina, lista para ponerla · apretado: si la placa se quedó sin lugar con la página a la vista, se vuelve con menos
  const soltar = () => { v = null; if (pedido) cancelAnimationFrame(pedido); pedido = 0; clearTimeout(reposo); raiz.classList.remove('con-3d'); };
  canvas.addEventListener('webglcontextlost', (e) => { if (vueltas < 2) e.preventDefault(); if (!document.hidden && performance.now() - visto > 4000) { apretado = 0.55; lado = 1024; } perdido = true; relevo = null; soltar(); });
  canvas.addEventListener('webglcontextrestored', async () => {
    if (!raiz.classList.contains('va-3d')) return;
    vueltas++; perdido = false;
    try {
      const nuevo = await crearVisor(canvas, { ...opciones, archivos: archivos() });
      if (perdido) return;
      nuevo.lineas(plano()); v = nuevo; pintada = false; tamano(); meta = objetivo(scrollY); saltar();
      if (dibujar(Q.fin) && !perdido) raiz.classList.add('con-3d');
    } catch { soltar(); }
  });

  if (!canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'default', preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: !banco })) throw new Error('sin WebGL2');
  const pedidos = archivos();
  crearVisor = (await import('./visor.js')).crearVisor;
  v = await crearVisor(canvas, { ...opciones, archivos: pedidos });
  v.lineas(plano());
  const letreros = ROTULOS.map(([texto, p, g, t, modo, dato]) => { const s = document.createElement('span'); s.textContent = texto; s.className = 'es-' + modo; rotulos.append(s); return { s, p, g, t, modo, dato, o: 0 }; });
  const cuerpo = () => tope(innerWidth * 0.051, 40, 96);      // lo que miden juntas las letras de las dos cifras (.es-cifra y .es-chico)
  // cada rótulo se apoya en la maqueta: sigue la inclinación de su línea o de su pared
  const apoyar = (l) => {
    const { s, p, modo, dato } = l;
    const [x, y] = v.proyectar(p), f = (n) => n.toFixed(4), va = (q) => { const [a, b] = v.proyectar(p.map((c, i) => c + q[i])); return [a - x, b - y]; };
    if (modo === 'linea') { const [a, b] = va(dato); return `matrix(1,${f(b / a)},0,1,${x.toFixed(1)},${y.toFixed(1)}) translate(-50%,8px)`; }
    if (modo === 'alto') {
      let k = 1, m = y;
      if (dato) {      // entra entre la marca del 45 % y el techo o, si no hay lugar, no va
        if (l.w !== innerWidth) { l.w = innerWidth; l.largo = s.offsetWidth; }
        const [a, b] = dato.map((z) => v.proyectar([...REGLA, z])[1]), libre = x > 62 ? 8 + cuerpo() * 0.14 : 0;
        k = Math.min(1, (a - libre - b) / l.largo); m = (a - libre + b) / 2; if (k < 0.84) k = 0;
      }
      return `translate(${x.toFixed(1)}px,${m.toFixed(1)}px) rotate(-90deg) scale(${f(k)}) translate(-50%,-150%)`;
    }
    // las dos cifras se reparten el lugar que hay entre las dos marcas; si es muy poco, queda sola la del 35 %
    const aire = v.proyectar([...REGLA, NIVEL])[1] - v.proyectar([...REGLA, NIVEL_OTRA])[1], chico = modo !== 'cifra', izq = x > 62, k = aire < 13 ? +!chico : tope(aire / (izq ? cuerpo() * 0.34 + 4 : 27));
    return `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${izq ? `translate(-${x > 130 ? 14 : 8}px) scale(${f(k)}) translate(-100%,-50%)` : `translate(5px,-1px) scale(${f(k)}) translate(0,-88%)`}`;
  };

  /* ---- ventanas */
  const altura = {}, luces = {};
  for (const [id, tipo, , , z] of v.info.vanos) { (luces[tipo] ||= []).push(id); altura[id] = tipo === 'farol' ? 0 : z; }
  const lista = (t) => luces[t] || [];
  const calle = lista('farol_calle'), pb = lista('pb'), alto = lista('farol');
  const orden = [...calle, ...pb, ...lista('puerta'), ...lista('piso1'), ...lista('ochava1'), ...lista('piso2'), ...lista('ochava2'), ...lista('piso3'), ...lista('ochava3'), ...lista('buhardilla'), ...lista('tambor'), ...lista('tambor_fondo'), ...alto];
  const [p1, p2, p3, bu] = ['piso1', 'piso2', 'piso3', 'buhardilla'].map(lista);
  const deEntrada = new Set([pb[1], pb[2], pb[5], p1[2], p2[5], p3[3], bu[2], ...calle]);
  const alLlegar = [lista('ochava2')[0], p3[6], pb[6]];
  const porRespuesta = [[pb[0], pb[3], p1[0]], [...lista('puerta'), ...lista('ochava1')], [p2[1], p1[5], bu[6]], [...lista('ochava3'), p3[1]], [...lista('tambor'), ...lista('tambor_fondo'), ...alto]];
  const entrada = [...lista('puerta'), ...lista('ochava1')];
  const contestan = new Set(porRespuesta.flat()), vecinas = [...p1, ...p2, ...p3, ...bu, ...lista('ochava2')].filter((id) => !contestan.has(id));   // las que prende el formulario no se tocan
  const cupula = [...lista('tambor'), ...lista('tambor_fondo'), ...alto], televisores = [bu[1], bu[5], p3[2]];
  let respuestas = [], llegadas = 0;
  const prendidas = new Float32Array(64), destino = new Float32Array(64);
  function ventanas(t, avance) {
    destino.fill(0);
    if (t === 'noche' || t === 'frente' || t === 'cierre') {
      const n = t === 'noche' ? avance * orden.length : orden.length;
      orden.forEach((id, i) => { destino[id] = tope(n - i); });
      for (const id of calle) destino[id] = 1;
    } else {
      for (const id of deEntrada) destino[id] = 1;
      for (let i = 0; i < llegadas; i++) destino[alLlegar[i]] = 1;
      respuestas.forEach((r, i) => { if (r) for (const id of porRespuesta[i]) destino[id] = 1; });
      if (t === 'puerta') for (const id of entrada) destino[id] = 1;
      if (t === 'nivel') for (const id of orden) if (altura[id] > NIVEL) destino[id] = 0;
    }
    let s = 0; for (const id of pb) s += destino[id]; for (const id of calle) s += destino[id];
    destino[0] = s / (pb.length + calle.length);
  }

  /* ---- estado que se dibuja: persigue al que pide la página */
  const CUOTAS = 5;                                     // segundos que tardan en prenderse todas las ventanas del último paso
  function objetivo(y) {
    const [a, b, t] = tramo(y), A = TOMAS[a.id], B = TOMAS[b.id], cam = {};
    for (const k of ['az', 'el', 'd', 'x', 'y', 'z', 'cx', 'cy']) cam[k] = mezclar(a.cam[k], b.cam[k], t);
    // al pasar a la lámina la distancia salta de 96 a 420 m: se interpola su inversa para que no se dispare
    cam.d = 1 / mezclar(1 / a.cam.d, 1 / b.cam.d, t);
    cam.px = Math.exp(mezclar(Math.log(a.cam.px), Math.log(b.cam.px), t));
    const e = { cam, foco: mezclar(A.foco, B.foco, t), par: mezclar(A.par, B.par, t), lineas: mezclar(A.lineas || SIN, B.lineas || SIN, t), corte: Math.min(a.corte, b.corte) };
    for (const k of CAMPOS) e[k] = mezclar(A.luz[k], B.luz[k], t);
    const cerca = t > 0.5 ? b : a;
    if (cerca.id !== 'noche') noche = 0;
    e.toma = cerca.id; ventanas(e.toma, noche);
    return e;
  }

  const puntero = { x: 0, y: 0, ax: 0, ay: 0 };
  /* Píxeles reales por píxel de la página. lienzo: el de la página · fin: con la cámara quieta, uno a uno con el lienzo (si la pantalla es común, con algo de más) · piso: lo menos que se usa al desplazar · digna: lo menos con la cámara quieta.
     El tope es de memoria de video, que en el teléfono es lo que cierra la pestaña: unos 37 bytes por píxel de dibujo (color y profundidad con 4 muestras, más el resultado) y 12 por píxel del lienzo */
  let floja = false;                                    // la placa tarda mucho en un cuadro entero: se la carga con algo más de la mitad de los píxeles
  const calidad = () => {
    const d = Math.min(devicePixelRatio || 1, 3), millones = apretado * (floja ? 0.6 : 1) * (modesto ? 1.6 : !tactil ? 5.3 : memoria < 8 ? 2.6 : 3.2), cabe = (e) => Math.min(e, Math.sqrt((millones * 1e6) / (W * H)));
    const fino = d > 1.9, lienzo = cabe(d), fin = fino ? lienzo : cabe(Math.max(floja ? 1.25 : 1.6, d * 1.12));
    return { lienzo, fin, piso: Math.min(fin, fino ? 1.5 : 1), digna: Math.min(fin, d > 2.2 ? 2 : fino ? 1.6 : 1.25) };
  };
  /* mientras la cámara se mueve se dibuja con lo que la placa llegue a hacer en 7 ms: el resto del cuadro es para la página, que se está desplazando. Si alcanza para todo el detalle no cambia nunca, y se ahorra otro juego de superficies */
  let Q = calidad(), costo = 16, muestra = 1e3, frenada = false;
  const afinar = () => { const k = Math.sqrt(7 / costo); escala = k > 0.84 ? Q.fin : tope(Q.fin * k, Math.max(Q.piso, Math.min(Q.fin, 1.25)), Q.fin); };
  /* cuánto tarda la placa con lo último que se le pidió: la señal que va detrás del dibujo avisa cuando terminó */
  const cronometrar = () => new Promise((listo) => {
    const gl = v && v.gl; if (!gl) return listo(0);
    const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = performance.now();
    const ver = () => {
      const t = performance.now() - t0, r = gl.isContextLost() || !s ? gl.WAIT_FAILED : gl.clientWaitSync(s, gl.SYNC_FLUSH_COMMANDS_BIT, 0);
      if (r === gl.TIMEOUT_EXPIRED && t < 500) return void setTimeout(ver, 1);
      if (s) gl.deleteSync(s); listo(r === gl.WAIT_FAILED ? 0 : t);
    };
    setTimeout(ver, 1);
  });

  function tamano() {
    Q = calidad(); if (frenada) escala = tope(escala, Q.piso, Q.fin); else afinar();
    const w = Math.round(W * Q.lienzo), h = Math.round(H * Q.lienzo);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  const EST = { mesa: [26, 52], tinta: [0.95, 0.91, 0.82], desenfoque: 9, grano: 0.02, trazo: new Float32Array(8), focoV: [0, 0], camV: {} };
  function dibujar(esc, quieta = true) {
    if (!v) return false;
    v.on.set(prendidas); animar();
    Object.assign(EST.camV, est.cam);
    EST.camV.az += puntero.ax * 2.4 * est.par; EST.camV.el = Math.max(0, est.cam.el - puntero.ay * 1.1 * est.par);
    EST.focoV[1] = est.foco; EST.trazo.set(est.lineas);
    const lineas = Math.max(...est.lineas) > 0.004 ? 1 : 0;
    try { v.dibujar({ ...est, ...EST, cam: EST.camV, foco: EST.focoV, lineas, recorte: 1 - est.corte / H }, W, H, esc, quieta); }
    catch {
      if (apretado < 1) { soltar(); return false; }
      apretado = 0.55; tamano(); return dibujar(Math.min(esc, Q.fin), quieta);       // no entró en la memoria de video: con la mitad de los píxeles, antes que quedarse con la foto
    }
    for (const l of letreros) {
      const o = tope((est.lineas[l.g] - l.t) / 0.2);
      if (o || l.o) { l.s.style.opacity = o.toFixed(3); l.s.style.transform = apoyar(l); }
      l.o = o;
    }
    return true;
  }

  let mov = 0;
  const ir = (a, b, f) => {
    if (typeof b === 'number') { const d = b - a; mov = Math.max(mov, Math.abs(d)); return Math.abs(d) < 1e-4 ? b : a + d * f; }
    for (let i = 0; i < b.length; i++) { const d = b[i] - a[i]; mov = Math.max(mov, Math.abs(d) * 4); a[i] = Math.abs(d) < 1e-4 ? b[i] : a[i] + d * f; }
    return a;
  };
  /* ---- vida: la gente camina, las persianas suben y bajan, los postigos se mueven y corre un poco de viento.
     Es el único movimiento que no pide nadie y nunca se corta mientras la maqueta esté a la vista: si el equipo no llega a los 30 cuadros,
     o si nadie toca la página en un rato, baja la marcha. Sólo para con la pestaña oculta, fuera de la vista o si se pidió menos movimiento */
  const MARCHAS = [31, 31, 50, 83];                     // milisegundos por cuadro: con todo el detalle, con menos, a 20 y a 12 por segundo
  const azar = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  let reloj = 0, viva = !banco || new URLSearchParams(location.search).get('banco') === 'vivo', medidos = 0, tardo = 0, tocada = 0, bien = 0, paciencia = 12, pulso = 0;
  let marcha = 0, otros = false, revela = false, paro = 0, sobra = true, previa = false, pintada = false;    // previa: todavía no asomó · pintada: y ya está dibujada como va a aparecer. Con la cámara quieta, otros: cambian las ventanas, las líneas o la luz · revela: es la luz, y hay que dibujar todo de nuevo · paro: desde cuándo está quieta
  const vive = () => viva && !document.hidden, ritmo = (ahora) => {
    // a la gente que camina le alcanzan 30 cuadros (no llega a un píxel de la página por cuadro). A las luces que cambian, y de cerca, frente a la puerta, les van mejor 60, si la placa va sobrada
    if (!marcha && sobra && (otros ? costo < 12 : costo < 9 && est.cam.px > 30 && ahora - tocada < 30000)) return 13;
    return Math.max(MARCHAS[marcha], ahora - tocada > 240000 ? 83 : ahora - tocada > 60000 ? 50 : 0);
  };
  // con la cámara quieta, todo el detalle; si el equipo no llega se resignan cuadros por segundo, nunca la nitidez por debajo de «digna»
  const nitidez = (quieto, ahora) => (!quieto || (ahora - paro < 130 && escala < Q.fin) ? escala : !marcha && (!revela || costo < 26) ? Q.fin : Math.max(escala, Q.digna));
  // las rachas cruzan la cuadra de izquierda a derecha, a unos 6 metros por segundo: cuánto sopla en cada lugar, de 0 a 1
  const racha = (x, y) => { const t = reloj - (x - y) * 0.11; return (0.5 + 0.5 * Math.sin(t * 0.83 + 1.3 * Math.sin(t * 0.29))) ** 1.4; };
  // cada persiana decide cada tanto a qué altura quedarse, y va despacio
  const ciclo = (i, cada) => { const t = reloj / cada + azar(i, 1), k = Math.floor(t), d = (n) => (n < 1 ? 0 : tope(azar(i, n + 2) * 1.5 - 0.25)); return mezclar(d(k), d(k + 1), suave(tope(((t - k) * cada) / 3.2))); };
  function andar({ ruta: [ad, at], paso }) {
    const vel = paso ? 0.85 : 0.8, tramo = (ad + at) / vel, giro = 1.6;
    if (!tramo) return [0, 0];
    let t = (reloj + at / vel) % (2 * (tramo + giro));
    const vuelve = t > tramo + giro; if (vuelve) t -= tramo + giro;
    const s = Math.min(t, tramo) * vel, g = Math.PI * (suave(tope((t - tramo) / giro)) + vuelve);
    return [vuelve ? ad - s : s - at, g];
  }
  function animar() {
    const { a, b, gente, viento, arbol } = v.vida, brisa = suave(tope(reloj / 4)), lejos = tope(1.5 - est.cam.px / 50, 0.7, 1.35);   // de lejos hace falta más viento para que se note
    viento[0] = reloj; viento[1] = brisa;
    v.info.arboles.forEach(([x, y], i) => {
      const k = 4 * (i + 1), r = racha(x, y), f = 6.28 * azar(i, 3), w = 1.9 + 0.35 * azar(i, 4), fuerza = brisa * lejos;
      const va = fuerza * (0.34 * r + (0.1 + 0.16 * r) * (Math.sin(reloj * w + f) + 0.35 * Math.sin(reloj * w * 1.63 + 2 * f))), cruza = fuerza * (0.05 + 0.08 * r) * Math.sin(reloj * w * 0.77 + 3 * f);
      arbol[k] = 0.707 * (va + cruza); arbol[k + 1] = 0.707 * (cruza - va); arbol[k + 2] = fuerza * (0.4 + 0.6 * r); arbol[k + 3] = f;
    });
    // los vecinos: cada tanto se enciende una ventana o se apaga otra. Por encima del corte del paso 4 queda todo a oscuras
    for (const id of vecinas) {
      const cada = 42 + 30 * azar(id, 7), t = reloj / cada + azar(id, 8), n = Math.floor(t), s = (t - n) * cada, o = v.on[id];
      v.on[id] = o + (1 - 2 * o) * brisa * suave(tope(s / 0.6)) * (1 - suave(tope((s - 7 - 9 * azar(id, n + 9)) / 0.6))) * (altura[id] > est.nivel ? 1 - est.linea : 1);
    }
    // de noche, arriba, donde no llegan los árboles ni la gente: la linterna de la cúpula respira y en algún ambiente hay un televisor
    for (const id of cupula) v.on[id] *= 1 - 0.2 * brisa * (1 + Math.sin(reloj * 1.3));
    for (const id of televisores) v.on[id] *= 1 - 0.22 * brisa * (1 + Math.sin(reloj * 2.9 + id) * Math.sin(reloj * 1.7 + 2 * id));
    let n = 0, hojas = 0;
    v.info.grupos.forEach((q, i) => {
      if (!q) return;
      const k = i * 4;
      b[k + 3] = 1;
      if (q.t === 'persiana') a[k + 2] = q.alto * 0.8 * ciclo(i, 8 + 5 * azar(i, 0));
      else if (q.t === 'hoja') { const par = 100 + (hojas++ >> 1); b[k] = q.x; b[k + 1] = q.y; a[k + 3] = q.a * (0.85 * ciclo(par, 9 + 6 * azar(par, 0)) + brisa * (0.04 + 0.12 * racha(q.x, q.y)) * (1 + Math.sin(reloj * 1.5 + i * 1.7))); }
      else {
        // el que estaba parado en la senda ahora cruza: de la vereda al borde de la maqueta y vuelta
        const [s, g] = andar(q.ruta[1] ? q : { ruta: [3.6, 2.1] }), x = s * q.mira * Math.cos(q.a), y = s * q.mira * Math.sin(q.a), f = (s / 0.62) * Math.PI;
        a[k] = x; a[k + 1] = y; a[k + 2] = 0.03 * Math.abs(Math.sin(f)) - 0.17 * suave(tope((-2.72 - q.y - y) / 0.3)); a[k + 3] = g;
        b[k] = q.x; b[k + 1] = q.y; b[k + 2] = q.a; b[k + 3] = q.paso ? 0.25 + 0.75 * Math.abs(Math.cos(f)) : 1 + (q.alto < 1 ? 0.2 : 0.9) * Math.abs(Math.sin(f));
        gente.set([q.x + x, q.y + y, q.alto], n++ * 3);
      }
    });
  }

  function cuadro(ahora) {
    pedido = 0;
    const cada = calma ? ritmo(ahora) : 0, ms = ult ? ahora - ult : 0;
    if (cada !== pulso) { pulso = cada; medidos = tardo = 0; }
    // quieta, a su ritmo; en movimiento, en cada cuadro de la pantalla, salvo que sea de 120 por segundo y la placa no vaya sobrada
    if (ms && ms < (calma ? cada - 4 : costo > 6 ? 11 : 0)) { pedido = requestAnimationFrame(cuadro); return; }
    if (calma && cada && ms && ms < 1000) {
      // si no llega, baja la marcha; si después anda holgada un buen rato, prueba con la anterior, cada vez con más paciencia
      tardo += ms;
      if (++medidos >= 40 || (medidos >= 12 && tardo / medidos > Math.max(31, cada) * 2)) {
        if (tardo / medidos > cada * 1.48) { if (cada < 31) sobra = false; else if (marcha < 3) { marcha++; paciencia *= 2; } bien = 0; }
        else if (marcha && ++bien >= paciencia) { marcha--; bien = 0; }
        medidos = tardo = 0;
      }
    }
    const dt = ult ? Math.min(0.06, ms / 1000) : 0.016;
    if (!calma && ms && ms < 1000 && !asentada && ++cuadros && (suma += ms) && cuadros >= 12) {
      // si va lenta dibuja con menos detalle; si así tampoco mejora, el freno es otro (ahorro de batería) y vuelve a la nitidez de antes
      const m = suma / cuadros;
      if (antes && m > antes * 0.93) { escala = Math.min(Q.fin, escala / 0.8); asentada = true; }
      else if (m > 19.5 && escala > Q.piso) { antes = m; escala = Math.max(Q.piso, escala * 0.8); frenada = true; }
      else antes = 0;
      cuadros = suma = 0;
    }
    ult = ahora; mov = 0;
    if (vive()) reloj += Math.min(0.12, ms / 1000 || 0.016);
    const k = 1 - Math.exp(-dt * 7.5), kl = 1 - Math.exp(-dt * 5), ks = 1 - Math.exp(-dt * 3);
    for (const c in meta.cam) est.cam[c] = ir(est.cam[c], meta.cam[c], k);
    est.foco = ir(est.foco, meta.foco, k); est.par = ir(est.par, meta.par, k); est.corte = meta.corte;
    puntero.ax = ir(puntero.ax, puntero.x, ks); puntero.ay = ir(puntero.ay, puntero.y, ks);
    const pan = mov, quieto = pan < 0.008;                // lo que falta no llega a un píxel: se apoya, así lo quieto queda quieto de verdad
    if (quieto) { Object.assign(est.cam, meta.cam); est.foco = meta.foco; est.par = meta.par; puntero.ax = puntero.x; puntero.ay = puntero.y; paro ||= ahora; } else paro = 0;
    if (relevo && pan > 0.5) relevar();
    mov = 0;
    for (const c of CAMPOS) if (c !== 'nivel') est[c] = ir(est[c], meta[c], kl);
    if (mov && mov < 0.004) { for (const c of CAMPOS) if (c !== 'nivel') est[c] = ir(est[c], meta[c], 1); mov = 0; }
    // si abajo y arriba del corte hay la misma luz, dónde está el corte no se ve: no hace falta esperar a que llegue
    if (![est, meta].some((e) => e.linea + Math.abs(e.sol[0] - e.sol[1]) + Math.abs(e.cie[0] - e.cie[1]) > 0.002)) est.nivel = meta.nivel;
    { const d = meta.nivel - est.nivel, a = Math.abs(d); if (a) { const p = Math.max(a * (1 - Math.exp(-dt * 1.6)), dt * 1.1); est.nivel = p >= a ? meta.nivel : est.nivel + Math.sign(d) * p; mov = Math.max(mov, a); } }
    revela = mov > 0.004;
    est.lineas = ir(est.lineas, meta.lineas, 1 - Math.exp(-dt * 2.2));
    if (meta.toma === 'noche' && noche < 1) { noche = Math.min(1, noche + dt / CUOTAS); ventanas('noche', noche); mov = 1; }
    for (let i = 0; i < 64; i++) { const d = destino[i] - prendidas[i]; if (d) { mov = Math.max(mov, Math.abs(d)); prendidas[i] = Math.abs(d) < 0.004 ? destino[i] : prendidas[i] + d * (1 - Math.exp(-dt * 6)); } }
    otros = mov > 0.004;
    const e = nitidez(quieto, ahora);
    if (!dibujar(e, quieto && !marcha)) return;
    // en movimiento la placa trabaja a pleno: cada tanto se la cronometra y, si daba para más, la próxima vez va con más detalle
    if (!quieto && escala < Q.fin && !frenada && ++pasadas % 12 === 0) cronometrar().then((t) => { if (t) muestra = Math.min(muestra, t * (Q.fin / e) ** 2); });
    if (quieto && !calma && muestra * 1.25 < costo && !frenada) { costo = muestra; muestra = 1e3; afinar(); }
    calma = quieto;
    if (!quieto || otros || (vive() && !previa)) pedido = requestAnimationFrame(cuadro);
    else { ult = 0; pintada = true; calma = false; clearTimeout(reposo); reposo = setTimeout(() => { if (!pedido && !document.hidden) dibujar(Q.fin); }, 60); }
  }
  const saltar = () => { est = copia(meta); prendidas.set(destino); };
  /* Con la maqueta ya a la vista, si la conexión anduvo bien (lo primero, en menos de 3,5 segundos) y la placa no va ahogada, se pide la misma luz con el doble de detalle, 660 KB más.
     Se prepara cuando nadie toca la página y se cambia mientras la cámara se mueve o cuando la maqueta no se ve: así no se nota */
  const relevar = () => { relevo(); relevo = null; lado = 2048; };
  const hueco = () => new Promise((r) => { const ver = () => (dedo || viaje || document.hidden || (pedido && !calma) ? setTimeout(ver, 150) : window.requestIdleCallback ? requestIdleCallback(r, { timeout: 400 }) : setTimeout(r, 30)); ver(); });
  async function mejorar(igual) {
    const f = performance.getEntriesByType('resource').filter((e) => e.name.includes(base)), tardo = Math.max(...f.map((e) => e.responseEnd)) - Math.min(...f.map((e) => e.startTime));
    if (lado > 1024 || modesto || lenta || red.saveData || apretado < 1 || tardo > 3500 || !v || ((floja || costo > 40) && !igual)) return;
    const este = v, listo = await este.relevo(luz(2048), hueco);
    if (v === este) { relevo = listo; if (!viva) relevar(); }
  }
  function pedir(y = scrollY) {
    if (!v) return;
    meta = objetivo(y); tocada = performance.now();
    if (!est || oculta(y)) { if (relevo) relevar(); saltar(); pintada = false; if (pedido) cancelAnimationFrame(pedido); pedido = ult = 0; calma = false; return; }
    previa = antesala(y); if (previa && pintada) return;
    if (!pedido && !document.hidden) { ult = 0; clearTimeout(reposo); pedido = requestAnimationFrame(cuadro); }
  }

  // el primer cuadro se dibuja dos veces: algunos teléfonos descartan el que nace junto con el lienzo.
  // Recién se muestra cuando la placa lo terminó, y ya es del tamaño de los que siguen. Va corrido una nada, para que los dos se dibujen enteros: así se sabe cuánto cuesta uno
  medir(); acomodar(scrollY);
  const primero = (corre) => new Promise((r) => requestAnimationFrame(() => { tamano(); meta = objetivo(scrollY); saltar(); est.cam.cx += corre; dibujar(Q.fin); r(cronometrar()); }));
  await primero(0.05); costo = (await primero(0)) || costo;
  if (viva && costo > 18) { floja = true; costo = (await primero(0.05)) || costo; }
  afinar();
  if (!v || perdido) throw new Error('sin placa de video');
  raiz.classList.add('con-3d');
  tocada = performance.now(); if (viva) { pedir(); setTimeout(() => hueco().then(mejorar).catch(() => {}), 3000); }
  alCambiar = (nuevo, y, salto) => { if (nuevo || salto) pintada = false; if (nuevo) tamano(); if (salto) { est = null; pedir(y); } pedir(y); if (nuevo && !pedido) dibujar(Q.fin); };   // salto: se mudó de sección, no hay de dónde venir

  document.addEventListener('visibilitychange', () => { visto = performance.now(); pintada = false; if (!document.hidden) { pedir(); if (!pedido) dibujar(Q.fin); } });
  document.addEventListener('hba:respuestas', (e) => { respuestas = e.detail; pintada = false; pedir(); });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) addEventListener('pointermove', (e) => { if (e.target.closest && e.target.closest('form')) return; puntero.x = (e.clientX / innerWidth) * 2 - 1; puntero.y = (e.clientY / innerHeight) * 2 - 1; pedir(); }, { passive: true });
  alLlegar.forEach((_, i) => setTimeout(() => { llegadas = i + 1; pintada = false; pedir(); }, 1400 + i * 1500));

  if (banco) window.HBA = {
    get v() { return v; }, vivir(t) { reloj = t; if (est) dibujar(Q.fin); }, get reloj() { return reloj; }, get viva() { return viva; }, get escala() { return escala; }, get marcha() { return marcha; }, get costo() { return costo; }, get Q() { return Q; }, get floja() { return floja; }, get lado() { return lado; }, get calma() { return calma; }, mejorar, TOMAS, encuadrar, get est() { return est; }, get puntos() { return puntos; }, get paradas() { return paradas; }, get secciones() { return secciones; }, irAlPaso, set suelto(x) { suelto = x; },
    ir(y) { scrollTo({ top: y, behavior: 'instant' }); meta = objetivo(y); if (meta.toma === 'noche') ventanas('noche', (noche = 1)); saltar(); acomodar(y); dibujar(Q.fin); },
    foto(id, w, h, cam, esc = 2, avance = 1) { W = w; H = h; canvas.width = w; canvas.height = h; const T = TOMAS[id]; ventanas(id, avance); prendidas.set(destino); est = { ...copia(T.luz), cam: cam.w ? encuadrar({ ...T, ...cam }, cam) : camara({ ...T, ...cam }, cam.px, cam.cx, cam.cy), foco: T.foco, par: 0, corte: 0, lineas: T.lineas || SIN }; dibujar(esc); return canvas.toDataURL('image/png'); },
  };
}

if (escena && raiz.classList.contains('va-3d')) {
  sonda.style.cssText = 'position:absolute;visibility:hidden;width:0;height:var(--banda,0)';
  escena.append(sonda);
  asistir();
  let tapada = false, visto = scrollY, recuerdo = null;
  const seguir = () => {
    if (!vivo) return;
    const y = visto = scrollY, antes = escena.parentNode; rodar(y); acomodar(y);
    const seMudo = escena.parentNode !== antes, t = angosto.matches && oculta(y);
    if (!t || !tapada || seMudo) alCambiar(false, y, seMudo);         // mientras no se ve, no hay nada que calcular
    tapada = t;
  };
  const reacomodar = () => {
    if (!vivo) return;
    if (innerWidth < 1024 && innerHeight < 600 && matchMedia('(pointer: fine)').matches) return rendirse({ message: 'mucho aumento' });
    const n = recuerdo ?? (enEscena(visto) && !viaje ? paso : -1); recuerdo = null;       // girar el teléfono en medio de los pasos no cambia de paso
    medir(); if (n >= 0 && Math.abs(scrollY - paradas[n]) > 1 && !(mano && mano.abajo)) scrollTo({ top: paradas[n], behavior: 'instant' });
    acomodar(scrollY); alCambiar(true, scrollY);
  };
  medir(); acomodar(scrollY);
  addEventListener('scroll', seguir, { passive: true });
  let espera = 0, ancho = innerWidth;
  const luego = () => { clearTimeout(espera); espera = setTimeout(reacomodar, 90); };
  new ResizeObserver(luego).observe(document.body);
  // en el teléfono la barra del navegador y el teclado aparecen y desaparecen todo el tiempo: eso no cambia la escena
  addEventListener('resize', () => { if (angosto.matches && innerWidth === ancho) return; ancho = innerWidth; recuerdo ??= enEscena(visto) && !viaje ? paso : -1; luego(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(luego);

  // si el 3D no puede, quedan las fotos. La página cambia de alto: lo que se estaba leyendo se queda donde estaba
  const rendirse = (e) => {
    console.info('Maqueta fija:', e && (e.message || e.type));
    const enPaso = enEscena(scrollY), leido = enPaso ? pasos[paso] : document.elementsFromPoint(innerWidth / 3, innerHeight * 0.6).find((x) => x.closest('main, footer') && x.textContent.trim() && !x.closest('.escena, .escalones')), y = enPaso ? uno('.barra__in').offsetHeight + 16 : leido && leido.getBoundingClientRect().top;
    vivo = false; soltarse(); mudar(document.body); nav.remove(); casa.remove(); fijo.classList.remove('abierto');
    // arriba de todo nada se mueve, pero Chrome cuenta como salto lo que cambia más abajo: por un cuadro, eso no se dibuja
    const lejos = scrollY < 2 ? document.querySelectorAll('.pasos, .pliego') : [];
    for (const x of lejos) x.style.visibility = 'hidden';
    requestAnimationFrame(() => requestAnimationFrame(() => { for (const x of lejos) x.style.visibility = ''; }));
    raiz.classList.remove('va-3d', 'con-3d', 'en-pasos');
    for (const x of [escena, velo, titulo, ...pasos]) x.removeAttribute('style');
    if (leido && scrollY > 0) scrollBy({ top: leido.getBoundingClientRect().top - y, behavior: 'instant' });
  };
  const arrancar = () => empezar().catch(rendirse);
  const tranquilo = () => ('requestIdleCallback' in window ? requestIdleCallback(arrancar, { timeout: 1200 }) : setTimeout(arrancar, 200));
  // después de todo lo que se ve. Si algo ajeno a la página no termina de llegar, no se lo espera para siempre
  Promise.race([new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r, { once: true }))), new Promise((r) => setTimeout(r, 6000))]).then(tranquilo);
}
