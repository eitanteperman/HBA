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
const VERSION = '?v=3';                                                    // subirla al volver a exportar la maqueta: el navegador guarda estos archivos un año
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
   lineas: lote, frentes, alturas, nivel, catastro · velo: sombra detrás del texto · par: cuánto acompaña al mouse */
const TOMAS = {
  portada: { az: 222, el: 14, d: 105, caja: TODO, luz: TARDE, foco: 0.016, par: 1 },
  'inicio-pasos': { az: 229, el: 17, d: 100, caja: TODO, luz: TARDE, foco: 0.016, par: 1 },
  esquina: { az: 233, el: 15, d: 90, caja: TODO, luz: TARDE, foco: 0.02, par: 1 },
  lote: { az: 226, el: 38, d: 110, caja: [...TODO, [L, L, 22], [0, L, 22], [L, 0, 22]], luz: CLARA, lineas: [1, 0, 0, 0, 1], foco: 0, velo: 0.8, par: 0.6 },
  medidas: { az: 219, el: 12, d: 110, caja: [...TODO, [...REGLA, 30]], luz: CLARA, lineas: [0, 1, 1, 0, 0], foco: 0, par: 0.5 },
  nivel: { az: 226, el: 8, d: 120, caja: [...TODO, [REGLA[0], REGLA[1] + 2, 24]], chica: [[REGLA[0], REGLA[1] + 2.6, 0], [-3, -3, -1.5], [L, 0, 0], [4.36, 4.36, ALTO]], luz: CORTE, lineas: [0, 0, 0, 1, 0], foco: 0, par: 0.5 },
  puerta: { az: 218, el: 4, d: 62, caja: PUERTA, luz: FIRMA, foco: 0.05, velo: 1, par: 0.5 },
  noche: { az: 217, el: 11, d: 96, caja: TODO, luz: NOCHE, foco: 0.014, par: 0.8 },
  frente: { az: 225, el: 0, d: 420, luz: NOCHE, foco: 0, par: 0 },
  cierre: { az: 213, el: 9, d: 92, caja: TODO, luz: NOCHE, foco: 0.016, par: 1 },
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
   linea: acompaña la cota por abajo · alto: de pie, junto a la regla · lado: colgado de su marca, a la izquierda de la regla · muro: pintado en la medianera (metros por renglón) */
const ROTULOS = [
  ['Frente', [-4.7, 11.6, 0], 1, 0.4, 'linea', [0, -1, 0]], ['Frente', [11.6, -4.7, 0], 1, 0.4, 'linea', [1, 0, 0]], ['Ochava', [-1.12, -1.12, 0], 1, 0.75, 'linea', [0.7, -0.7, 0]],
  ['Altura', [...REGLA, 13], 2, 0.6, 'alto'], ['35%', [0.1, 23.75, NIVEL + 2.45], 3, 0.6, 'muro', 2.65],
  // donde no hay lugar al lado de la regla, solo la cifra sobre la medianera: el resto lo dice el texto del paso
  ['45% para\ncomprar otra\npropiedad', [REGLA[0], REGLA[1] + 0.35, NIVEL_OTRA], 3, 0.8, 'lado'], ['45%', [0.1, 23.75, NIVEL_OTRA + 1.95], 3, 0.8, 'muro es-chico', 1.8],
  ['Valor de la propiedad', [...REGLA, (NIVEL_OTRA + TECHO) / 2 + 0.4], 3, 0.8, 'alto'],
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
  const px = Math.min(zona.w / (x1 - x0), zona.h / (y1 - y0));
  return camara(t, px, zona.x + zona.w / 2 - (px * (x0 + x1)) / 2, zona.y + zona.h / 2 - (px * (y0 + y1)) / 2);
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
      // la ventana del cierre llega hasta donde empieza su texto
      const alto = Math.min(H, uno('.cierre__in').offsetTop > 180 ? uno('.cierre__in').offsetTop + 8 : banda);
      if (chico) casas[2].style.setProperty('--ventana', alto + 'px');
      poner(id, chico ? mudanzas[1] + 1 : r.y - vh, 1e7, encuadrar(T, chico ? { ...lado, y: barra + 12, h: banda } : lado), chico ? H - alto : 0);
    }
  }
  // fuera de la vista no se dibuja; en el teléfono se retoma un poco antes de que asome, así nunca aparece con el dibujo viejo
  tapado = chico ? [[pie, paradas[0] - vh * 1.25], [lamina, final - vh * 1.25]] : [[lamina, final - vh]];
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
  if (n) for (const i of document.querySelectorAll(n < 3 ? '.calco img' : '.papeles img')) i.loading = 'eager';      // el alzado en tinta ya tiene que estar cuando la maqueta le deja el lugar
}
function acomodar(y) {
  estilo('n', pasoEn(y), marcar);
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
let viaje = 0, rumbo = 0, meta = 0, dedo = false, suelto = false, lugar = scrollY;
const soltarse = () => { cancelAnimationFrame(viaje); viaje = 0; raiz.classList.remove('viajando'); };
/* velocidad, en px por ms: si la página ya venía andando, no arranca de cero, sólo frena */
function viajar(destino, velocidad = 0) {
  soltarse();
  if (enEscena(destino) && enEscena(scrollY)) return pasar(paradas.indexOf(destino));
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

  // rueda y panel táctil: un gesto, un paso. La inercia del gesto anterior no cuenta como uno nuevo
  let ultima = 0, fuerza = 0, media = 0, desde = 0;
  seccion.addEventListener('wheel', (e) => {
    if (!vivo || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return;
    const dir = Math.sign(e.deltaY), pausa = e.timeStamp - ultima, f = Math.abs(e.deltaY) * (e.deltaMode ? 34 : 1), dientes = e.deltaMode === 1 || (f >= 60 && f === fuerza);
    const hace = e.timeStamp - desde, nuevo = pausa > 140 || (hace > 760 && (dientes || f > fuerza * 1.4 + 6)) || (hace > 1000 && f > 10 && f > media * 0.9);
    media = pausa > 140 ? f : media * 0.8 + f * 0.2; ultima = e.timeStamp; fuerza = f;
    if (!e.cancelable || !enPasos(scrollY)) return;
    if (viaje ? dir === rumbo || hace < 250 : !nuevo) return e.preventDefault();
    const a = proxima(dir, scrollY);
    if (a) { e.preventDefault(); desde = e.timeStamp; viajar(a); }
  }, { passive: false });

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
  addEventListener('wheel', (e) => { conDedo = false; if (viaje && !enPasos(scrollY) && !enPasos(meta)) soltarse(); if (!e.ctrlKey && e.deltaY) partir(); }, { passive: true });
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
  const quieta = () => {
    clearTimeout(espera);
    espera = setTimeout(() => { const y = scrollY; requestAnimationFrame(() => requestAnimationFrame(() => completar(y))); }, conDedo ? 240 : 110);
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

async function empezar() {
  const canvas = escena.querySelector('canvas'), rotulos = escena.querySelector('.cotas');
  const red = navigator.connection || {}, modesto = (navigator.deviceMemory || 8) <= 3 || red.effectiveType === '3g';
  const base = escena.dataset.base || '/assets/maqueta/', lado = modesto || tactil ? 1024 : 2048, opciones = { movil: tactil || angosto.matches, sinPlaca: banco };
  const bajar = (u) => fetch(base + u + VERSION).then((r) => { if (!r.ok) throw new Error(u); return r; });
  // todo se pide junto, y recién cuando se sabe que hay placa de video
  const archivos = () => { const a = { bin: bajar('maqueta.bin').then((r) => r.arrayBuffer()) }; for (const c of 'SAW') a[c] = bajar(`luz-${c}-${lado}.webp`).then((r) => r.blob()); for (const k in a) a[k].catch(() => {}); return a; };
  let crearVisor, est = null, meta = null, noche = 0, ult = 0, pedido = 0, escala = 1, cuadros = 0, suma = 0, antes = 0, asentada = false, reposo = 0, calma = false;

  /* El teléfono puede quitarle la placa de video a la página cuando pasa a otra aplicación, por ejemplo al abrir WhatsApp.
     Mientras no vuelve queda la foto fija; cuando vuelve, la maqueta se arma de nuevo donde estaba. */
  let perdido = false, vueltas = 0;
  const soltar = () => { v = null; if (pedido) cancelAnimationFrame(pedido); pedido = 0; clearTimeout(reposo); raiz.classList.remove('con-3d'); };
  canvas.addEventListener('webglcontextlost', (e) => { if (vueltas < 2) e.preventDefault(); perdido = true; soltar(); });
  canvas.addEventListener('webglcontextrestored', async () => {
    if (!raiz.classList.contains('va-3d')) return;
    vueltas++; perdido = false;
    try {
      const nuevo = await crearVisor(canvas, { ...opciones, archivos: archivos() });
      if (perdido) return;
      nuevo.lineas(plano()); v = nuevo; tamano(); meta = objetivo(scrollY); saltar();
      if (dibujar(Q.fin) && !perdido) raiz.classList.add('con-3d');
    } catch { soltar(); }
  });

  if (!canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'default', preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: !banco })) throw new Error('sin WebGL2');
  const pedidos = archivos();
  crearVisor = (await import('./visor.js')).crearVisor;
  v = await crearVisor(canvas, { ...opciones, archivos: pedidos });
  v.lineas(plano());
  const letreros = ROTULOS.map(([texto, p, g, t, modo, dato]) => { const s = document.createElement('span'); s.textContent = texto; s.className = 'es-' + modo; rotulos.append(s); return { s, p, g, t, modo, dato, o: 0 }; });
  // cada rótulo se apoya en la maqueta: sigue la inclinación de su línea o de su pared
  const apoyar = ({ p, modo, dato }) => {
    const [x, y] = v.proyectar(p), f = (n) => n.toFixed(4), va = (q) => { const [a, b] = v.proyectar(p.map((c, i) => c + q[i])); return [a - x, b - y]; };
    if (modo === 'linea') { const [a, b] = va(dato); return `matrix(1,${f(b / a)},0,1,${x.toFixed(1)},${y.toFixed(1)}) translate(-50%,8px)`; }
    if (modo === 'alto') return `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(-90deg) translate(-50%,-150%)`;
    if (modo === 'lado') return `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-100%,-11px)`;
    const u = va([0, -1, 0]), w = va([0, 0, -1]), k = dato / 100;
    return `matrix(${f(u[0] * k)},${f(u[1] * k)},${f(w[0] * k)},${f(w[1] * k)},${x.toFixed(1)},${y.toFixed(1)})`;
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
  // píxeles reales por píxel de la página: al moverse, al quedarse quieta y en el lienzo, con un tope de memoria
  const calidad = () => {
    const d = Math.min(devicePixelRatio || 1, 2), cabe = (e, millones) => Math.min(e, Math.sqrt((millones * 1e6) / (W * H)));
    const m = tactil ? 2.2 : 4.6;
    return { lienzo: cabe(d, tactil ? 4.2 : 8.4), mov: cabe(opciones.movil ? Math.min(d, 1.75) : tope(d, 1.25, 1.6), m), fin: cabe(Math.max(1.6, d * 1.12), m) };
  };
  let Q = calidad(); escala = Q.mov;

  function tamano() {
    Q = calidad();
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
    catch { soltar(); return false; }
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
  const primera = modesto || tactil ? 1 : 0; let marcha = primera;
  const vive = () => viva && !document.hidden, ritmo = (ahora) => Math.max(MARCHAS[marcha], ahora - tocada > 360000 ? 83 : ahora - tocada > 120000 ? 50 : 0);
  const nitidez = () => (marcha > 1 ? Math.max(1, escala * 0.8) : escala);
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
    const cada = ritmo(ahora);
    if (cada !== pulso) { pulso = cada; medidos = tardo = 0; }
    if (calma && ult && ahora - ult < cada - 6) { pedido = requestAnimationFrame(cuadro); return; }
    if (calma && ult && ahora - ult < 1000) {
      // si no llega, baja la marcha; si después anda holgada un buen rato, prueba con la anterior, cada vez con más paciencia
      tardo += ahora - ult;
      if (++medidos >= 40) {
        if (tardo / medidos > cada * 1.48) { if (marcha < 3) { marcha++; paciencia *= 2; } bien = 0; }
        else if (marcha > primera && ++bien >= paciencia) { marcha--; bien = 0; }
        medidos = tardo = 0;
      }
    }
    const dt = ult ? Math.min(0.06, (ahora - ult) / 1000) : 0.016;
    const ms = ult ? ahora - ult : 0;
    if (!calma && ms && ms < 1000 && !asentada && ++cuadros && (suma += ms) && cuadros >= 20) {
      // si va lenta dibuja con menos detalle; si así tampoco mejora, el freno es otro (ahorro de batería) y vuelve a la nitidez de antes
      const m = suma / cuadros;
      if (antes && m > antes * 0.9) { escala = Math.min(Q.mov, escala / 0.8); asentada = true; }
      else if (m > 24 && escala > 1) { antes = m; escala = Math.max(1, escala * 0.8); }
      else antes = 0;
      cuadros = suma = 0;
    }
    ult = ahora; mov = 0;
    if (vive()) reloj += Math.min(0.12, ms / 1000 || 0.016);
    const k = 1 - Math.exp(-dt * 7.5), kl = 1 - Math.exp(-dt * 5), ks = 1 - Math.exp(-dt * 3);
    for (const c in meta.cam) est.cam[c] = ir(est.cam[c], meta.cam[c], k);
    est.foco = ir(est.foco, meta.foco, k); est.par = ir(est.par, meta.par, k); est.lineas = ir(est.lineas, meta.lineas, 1 - Math.exp(-dt * 2.2));
    est.corte = meta.corte;
    for (const c of CAMPOS) if (c !== 'nivel') est[c] = ir(est[c], meta[c], kl);
    { const d = meta.nivel - est.nivel, a = Math.abs(d); if (a) { const p = Math.max(a * (1 - Math.exp(-dt * 1.6)), dt * 1.1); est.nivel = p >= a ? meta.nivel : est.nivel + Math.sign(d) * p; mov = Math.max(mov, a); } }
    if (meta.toma === 'noche' && noche < 1) { noche = Math.min(1, noche + dt / CUOTAS); ventanas('noche', noche); mov = 1; }
    puntero.ax = ir(puntero.ax, puntero.x, ks); puntero.ay = ir(puntero.ay, puntero.y, ks);
    for (let i = 0; i < 64; i++) { const d = destino[i] - prendidas[i]; if (d) { mov = Math.max(mov, Math.abs(d)); prendidas[i] = Math.abs(d) < 0.004 ? destino[i] : prendidas[i] + d * (1 - Math.exp(-dt * 6)); } }
    if (!dibujar(calma && !marcha ? Q.fin : nitidez(), calma && !marcha)) return;
    if (mov > 0.004) { calma = false; pedido = requestAnimationFrame(cuadro); }
    else if (vive()) { calma = true; pedido = requestAnimationFrame(cuadro); }
    else { ult = 0; calma = false; clearTimeout(reposo); reposo = setTimeout(() => { if (!pedido && !document.hidden) dibujar(Q.fin); }, 60); }
  }
  const saltar = () => { est = copia(meta); prendidas.set(destino); };
  function pedir(y = scrollY) {
    if (!v) return;
    meta = objetivo(y); tocada = performance.now();
    if (!est || oculta(y)) { saltar(); if (pedido) cancelAnimationFrame(pedido); pedido = ult = 0; calma = false; return; }
    if (!pedido && !document.hidden) { ult = 0; clearTimeout(reposo); pedido = requestAnimationFrame(cuadro); }
  }

  medir(); acomodar(scrollY); tamano(); meta = objetivo(scrollY); saltar();
  // el primer cuadro se dibuja dos veces: algunos teléfonos descartan el que nace junto con el lienzo
  await new Promise((r) => requestAnimationFrame(() => { dibujar(escala, false); requestAnimationFrame(() => { dibujar(Q.fin); r(); }); }));
  if (!v || perdido) throw new Error('sin placa de video');
  raiz.classList.add('con-3d');
  tocada = performance.now(); if (viva) pedir();
  alCambiar = (nuevo, y, salto) => { if (nuevo) tamano(); if (salto) { est = null; pedir(y); } pedir(y); };   // salto: se mudó de sección, no hay de dónde venir

  document.addEventListener('visibilitychange', () => { if (!document.hidden) pedir(); });
  document.addEventListener('hba:respuestas', (e) => { respuestas = e.detail; pedir(); });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) addEventListener('pointermove', (e) => { puntero.x = (e.clientX / innerWidth) * 2 - 1; puntero.y = (e.clientY / innerHeight) * 2 - 1; pedir(); }, { passive: true });
  alLlegar.forEach((_, i) => setTimeout(() => { llegadas = i + 1; pedir(); }, 1400 + i * 1500));

  if (banco) window.HBA = {
    get v() { return v; }, vivir(t) { reloj = t; if (est) dibujar(Q.fin); }, get reloj() { return reloj; }, get viva() { return viva; }, get escala() { return escala; }, get marcha() { return marcha; }, TOMAS, encuadrar, get est() { return est; }, get puntos() { return puntos; }, get paradas() { return paradas; }, get secciones() { return secciones; }, irAlPaso, set suelto(x) { suelto = x; },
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
    raiz.classList.remove('va-3d', 'con-3d');
    for (const x of [escena, velo, titulo, ...pasos]) x.removeAttribute('style');
    if (leido && scrollY > 0) scrollBy({ top: leido.getBoundingClientRect().top - y, behavior: 'instant' });
  };
  const arrancar = () => empezar().catch(rendirse);
  const tranquilo = () => ('requestIdleCallback' in window ? requestIdleCallback(arrancar, { timeout: 1200 }) : setTimeout(arrancar, 200));
  document.readyState === 'complete' ? tranquilo() : addEventListener('load', tranquilo, { once: true });
}
