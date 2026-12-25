/*
 * La historia de la maqueta: qué se ve en cada tramo de la página.
 * Es decorativa. Si no hay WebGL2, si se pidió menos movimiento o si la conexión es de ahorro,
 * <html> no lleva la clase va-3d, este archivo no hace nada y la página muestra fotos de la misma escena.
 */
const raiz = document.documentElement;
const uno = (s) => document.querySelector(s);
const escena = uno('.escena');
const angosto = matchMedia('(max-width: 1023px) and (min-height: 501px)');  // la maqueta arriba, en una banda
const banco = new URLSearchParams(location.search).has('banco');            // para las fotos del taller: dibuja aunque no haya placa de video

/* ------------------------------------------------ medidas del edificio (las mismas de taller/edificio.py) */
const C = 4.4, L = 18.84, ALTO = 29.4, NIVEL = 13.23, PISOS = [5.15, 9.72, 13.42, 16.9, 18.5, 21.75], EJES = [5.02, 8.32, 11.62, 14.92, 18.22];
const BLANCO = [4, 4, 11.4];
const TODO = [[-7.75, -7.75, -1.55], [-7.75, 24.79, -1.55], [25.59, -7.75, -1.55], [-7.75, -7.75, -0.2], [4.36, 4.36, ALTO]];
const CASA = [[-1, L, 0], [L, -1, 0], [-3, -3, 0], [4.36, 4.36, ALTO]];
const PUERTA = [[-2.6, 5.6, -0.2], [5.6, -2.6, -0.2], [0, C, 6.1], [C, 0, 6.1]];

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
  esquina: { az: 233, el: 15, d: 90, caja: CASA, luz: TARDE, foco: 0.02, par: 1 },
  lote: { az: 226, el: 38, d: 110, caja: [...TODO, [L, L, 22], [0, L, 22], [L, 0, 22]], luz: CLARA, lineas: [1, 0, 0, 0, 1], foco: 0, velo: 0.8, par: 0.6 },
  medidas: { az: 219, el: 12, d: 110, caja: [...CASA, [-6, 20, 0], [20, -6, 0], [-2.4, 22.2, 0], [-0.9, 20.4, 30]], luz: CLARA, lineas: [0, 1, 1, 0, 0], foco: 0, par: 0.5 },
  nivel: { az: 225, el: 7, d: 120, caja: [...CASA, [-2.4, 23.4, 0], [-1.2, 21.4, 30]], luz: CORTE, lineas: [0, 0, 0, 1, 0], foco: 0, par: 0.5 },
  puerta: { az: 225, el: 3.5, d: 62, caja: PUERTA, luz: FIRMA, foco: 0.05, velo: 1, par: 0.5 },
  noche: { az: 217, el: 11, d: 96, caja: TODO, luz: NOCHE, foco: 0.014, par: 0.8 },
  frente: { az: 225, el: 0, d: 420, luz: NOCHE, foco: 0, par: 0 },
  cierre: { az: 213, el: 9, d: 92, caja: TODO, luz: NOCHE, foco: 0.016, par: 1 },
};
const SIN = [0, 0, 0, 0, 0];

/* ------------------------------------------------ líneas de plano: [a, b, grupo, inicio, fin, grosor]
   grosor negativo: lo que queda tapado se ve igual, en línea de trazos */
function plano() {
  const s = [], z = 0.03, o = -4.7, n = -Math.SQRT1_2;
  const linea = (a, b, g, i = 0, f = 1, w = 1) => s.push([...a, ...b, g, i, f, w]);
  const cadena = (v, g, i, f, w) => { const l = v.slice(1).map((p, k) => Math.hypot(...p.map((x, j) => x - v[k][j]))), T = l.reduce((a, b) => a + b); let k = 0; v.slice(1).forEach((p, j) => { linea(v[j], p, g, i + ((f - i) * k) / T, i + ((f - i) * (k + l[j])) / T, w); k += l[j]; }); };
  // 0 · el lote, como lo describe la escritura
  const v = [[0, L], [0, C], [C, 0], [L, 0], [L, L], [0, L]].map(([x, y]) => [x - (x === 0 ? 0.14 : 0), y - (y === 0 ? 0.14 : 0), z]);
  cadena(v, 0, 0.1, 1, -2.6);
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
  const h = [-0.9, 20.4];
  linea([...h, 0], [...h, ALTO], 2, 0.1, 0.85);
  for (const nz of [0, ...PISOS, ALTO]) {
    const t = 0.1 + (0.75 * nz) / ALTO;
    marca([...h, nz], [0.14, -0.2, 0.22], 2, t);
    if (nz !== ALTO) linea([-0.2, L - 0.1, nz], [h[0] - 0.12, h[1] + 0.3, nz], 2, t, t + 0.12, 0.7);
  }
  linea([4.36, 4.36, ALTO], [h[0] - 0.12, h[1] + 0.3, ALTO], 2, 0.8, 1, 0.7);
  // 3 · el 45 %
  const e = [-1.2, 21.4];
  linea([...e, 0], [...e, ALTO], 3, 0, 1, 0.7);
  linea([...e, 0], [...e, NIVEL], 3, 0, 1, 3.4);
  linea([-0.2, L, NIVEL], [e[0] - 0.3, e[1] + 0.9, NIVEL], 3, 0.7, 1, 1);
  for (const nz of [0, ALTO]) linea([e[0], e[1] - 0.45, nz], [e[0], e[1] + 0.45, nz], 3, nz ? 0.9 : 0, nz ? 1 : 0.1, 1);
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
const ROTULOS = [
  ['Frente', [-5.7, 11.6, 0], 1, 0.4], ['Frente', [11.6, -5.7, 0], 1, 0.4], ['Ochava', [-2.1, -2.1, 0], 1, 0.75],
  ['Altura', [-1.1, 21.1, 11.6], 2, 0.6, 'alto'], ['45%', [-1.2, 21.4, NIVEL], 3, 0.85, 'grande'],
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
const borde = uno('.escena-borde'), velo = uno('.escena__velo');
const sonda = document.createElement('div');
let W = 0, H = 0, puntos = [], tapado = [], v = null, alCambiar = () => {};

function medir() {
  const chico = angosto.matches, y = scrollY;
  const caja = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top + y, w: r.width, h: r.height }; };
  W = escena.offsetWidth; H = escena.offsetHeight;
  const vh = H, banda = sonda.offsetHeight, barra = uno('.barra__in').offsetHeight;
  const lado = chico ? { x: -W * 0.03, y: barra * 0.86, w: W * 1.06, h: banda - barra * 0.86 - 18 } : { x: W * 0.36, y: barra + 14, w: W * 0.62, h: H - barra - 44 };
  puntos = [];
  const poner = (id, desde, hasta, cam, corte = 0) => puntos.push({ id, desde, hasta: Math.max(desde, hasta), cam, corte });
  const f = caja(uno('.portada__marco img')), k = f.w / FOTO.lado, folio = caja(uno('#consultar'));
  poner('portada', 0, chico ? folio.y : 0, camara(TOMAS.portada, FOTO.px * k, f.x + FOTO.cx * k, f.y + FOTO.cy * k));
  const corte = chico ? H - banda : 0;
  for (const e of document.querySelectorAll('[data-toma]')) {
    const id = e.dataset.toma; if (id === 'portada') continue;
    const T = TOMAS[id], r = caja(e);
    if (id === 'frente') {
      const d = uno('.calco__dibujo'), px = d.offsetWidth / LAMINA.ancho;
      poner(id, r.y - vh * (chico ? 0.8 : 1.04), r.y + vh * 0.2, camara(T, px, d.offsetLeft + d.offsetWidth / 2, d.offsetTop + LAMINA.arriba * px), corte);
    } else if (id === 'cierre') poner(id, r.y - vh, 1e7, encuadrar(T, chico ? { ...lado, h: banda } : lado));
    else if (!chico) {
      const c = r.y + r.h / 2 - vh / 2;
      if (id === 'noche') poner(id, r.y - vh * 0.06, r.y + r.h - vh * 1.72, encuadrar(T, lado));
      else poner(id, c - vh * 0.17, c + vh * 0.17, encuadrar(T, lado));
    } else if (id === 'inicio-pasos') poner(id, folio.y + 1, r.y + r.h - banda * 1.15, encuadrar(T, lado), corte);
    else {
      const texto = e.querySelector('.paso__texto'), margen = parseFloat(getComputedStyle(texto).marginBottom);
      const hasta = id === 'noche' ? caja(uno('.calco')).y - vh * 1.3 : r.y + r.h - margen - texto.offsetHeight - banda;
      poner(id, r.y - banda - vh * 0.1, hasta, encuadrar(T, lado), corte);
    }
  }
  const calco = caja(uno('.calco')), papeles = caja(uno('.papeles'));
  tapado = [[calco.y, papeles.y + papeles.h - vh]];
  if (chico) tapado.push([folio.y + 4, folio.y + folio.h - vh]);
}

function tramo(y) {
  let i = 0; while (i < puntos.length - 1 && y > puntos[i].hasta) i++;
  const b = puntos[i];
  if (y >= b.desde || !i) return [b, b, 0];
  const a = puntos[i - 1];
  return [a, b, suave(tope((y - a.hasta) / Math.max(1, b.desde - a.hasta)))];
}
const oculta = (y) => tapado.some(([a, b]) => y >= a && y <= b);

/* lo que tiene que acompañar al dedo sin retraso: el recorte del teléfono y el velo detrás del texto */
let ultCorte = -1, ultVelo = -1, ultBorde = -1;
function acomodar(y) {
  const [a, b, t] = tramo(y);
  const c = Math.round(mezclar(a.corte, b.corte, t));
  if (c !== ultCorte) { ultCorte = c; escena.style.clipPath = c ? `inset(0 0 ${c}px 0)` : 'none'; borde.style.transform = `translateY(${H - c - 1}px)`; }
  const o = c > 4 ? 1 : 0;
  if (o !== ultBorde) borde.style.opacity = ultBorde = o;
  const ve = +mezclar(TOMAS[a.id].velo || 0, TOMAS[b.id].velo || 0, t).toFixed(2);
  if (ve !== ultVelo) velo.style.opacity = ultVelo = ve;
}

/* ------------------------------------------------ la maqueta */
const CAMPOS = ['sol', 'cie', 'cS', 'cA', 'cW', 'fondo', 'exp', 'brillo', 'vin', 'nivel', 'linea'];

async function empezar() {
  const { crearVisor } = await import('./visor.js');
  const canvas = escena.querySelector('canvas'), rotulos = escena.querySelector('.cotas');
  const red = navigator.connection || {}, modesto = (navigator.deviceMemory || 8) <= 3 || red.effectiveType === '3g';
  const tactil = matchMedia('(pointer: coarse)').matches;
  const opciones = { base: escena.dataset.base || '/assets/maqueta/', lado: modesto ? 1024 : 2048, movil: tactil || angosto.matches, sinPlaca: banco };
  let est = null, meta = null, ult = 0, pedido = 0, escala = 1, cuadros = 0, suma = 0, antes = 0, fijo = false, reposo = 0;

  /* El teléfono puede quitarle la placa de video a la página cuando pasa a otra aplicación, por ejemplo al abrir WhatsApp.
     Mientras no vuelve queda la foto fija; cuando vuelve, la maqueta se arma de nuevo donde estaba. */
  let perdido = false, vueltas = 0;
  const soltar = () => { v = null; if (pedido) cancelAnimationFrame(pedido); pedido = 0; clearTimeout(reposo); raiz.classList.remove('con-3d'); };
  canvas.addEventListener('webglcontextlost', (e) => { if (vueltas < 2) e.preventDefault(); perdido = true; soltar(); });
  canvas.addEventListener('webglcontextrestored', async () => {
    if (!raiz.classList.contains('va-3d')) return;
    vueltas++; perdido = false;
    try {
      const nuevo = await crearVisor(canvas, opciones);
      if (perdido) return;
      nuevo.lineas(plano()); v = nuevo; tamano(); meta = objetivo(scrollY); saltar();
      if (dibujar(Q.fin) && !perdido) raiz.classList.add('con-3d');
    } catch { soltar(); }
  });

  v = await crearVisor(canvas, opciones);
  v.lineas(plano());
  const letreros = ROTULOS.map(([texto, p, g, t, clase]) => { const s = document.createElement('span'); s.textContent = texto; if (clase) s.className = clase; rotulos.append(s); return { s, p, g, t, o: 0 }; });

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
  function objetivo(y) {
    const [a, b, t] = tramo(y), A = TOMAS[a.id], B = TOMAS[b.id], cam = {};
    for (const k of ['az', 'el', 'd', 'x', 'y', 'z', 'cx', 'cy']) cam[k] = mezclar(a.cam[k], b.cam[k], t);
    // al pasar a la lámina la distancia salta de 96 a 420 m: se interpola su inversa para que no se dispare
    cam.d = 1 / mezclar(1 / a.cam.d, 1 / b.cam.d, t);
    cam.px = Math.exp(mezclar(Math.log(a.cam.px), Math.log(b.cam.px), t));
    const e = { cam, foco: mezclar(A.foco, B.foco, t), par: mezclar(A.par, B.par, t), lineas: mezclar(A.lineas || SIN, B.lineas || SIN, t), corte: Math.min(a.corte, b.corte) };
    for (const k of CAMPOS) e[k] = mezclar(A.luz[k], B.luz[k], t);
    const cerca = t > 0.5 ? b : a;
    ventanas(cerca.id, cerca.id === 'noche' ? tope((y - cerca.desde) / Math.max(1, cerca.hasta - cerca.desde)) : 0);
    return e;
  }

  const puntero = { x: 0, y: 0, ax: 0, ay: 0 };
  // píxeles reales por píxel de la página: al moverse, al quedarse quieta y en el lienzo, con un tope de memoria
  const calidad = () => {
    const d = Math.min(devicePixelRatio || 1, 2), cabe = (e, millones) => Math.min(e, Math.sqrt((millones * 1e6) / (W * H)));
    const m = tactil ? 2.2 : 6;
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
    v.on.set(prendidas);
    Object.assign(EST.camV, est.cam);
    EST.camV.az += puntero.ax * 2.4 * est.par; EST.camV.el = Math.max(0, est.cam.el - puntero.ay * 1.1 * est.par);
    EST.focoV[1] = est.foco; EST.trazo.set(est.lineas);
    const lineas = Math.max(...est.lineas) > 0.004 ? 1 : 0;
    try { v.dibujar({ ...est, ...EST, cam: EST.camV, foco: EST.focoV, lineas, recorte: 1 - est.corte / H }, W, H, esc, quieta); }
    catch { soltar(); return false; }
    for (const l of letreros) {
      const o = tope((est.lineas[l.g] - l.t) / 0.2);
      if (o || l.o) { l.s.style.opacity = o; const [x, y] = v.proyectar(l.p); l.s.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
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
  function cuadro(ahora) {
    pedido = 0;
    const dt = ult ? Math.min(0.06, (ahora - ult) / 1000) : 0.016;
    const ms = ult ? ahora - ult : 0;
    if (ms && ms < 1000 && !fijo && ++cuadros && (suma += ms) && cuadros >= 20) {
      // si va lenta dibuja con menos detalle; si así tampoco mejora, el freno es otro (ahorro de batería) y vuelve a la nitidez de antes
      const m = suma / cuadros;
      if (antes && m > antes * 0.9) { escala = Math.min(Q.mov, escala / 0.8); fijo = true; }
      else if (m > 24 && escala > 1) { antes = m; escala = Math.max(1, escala * 0.8); }
      else antes = 0;
      cuadros = suma = 0;
    }
    ult = ahora; mov = 0;
    const k = 1 - Math.exp(-dt * 7.5), kl = 1 - Math.exp(-dt * 5), ks = 1 - Math.exp(-dt * 3);
    for (const c in meta.cam) est.cam[c] = ir(est.cam[c], meta.cam[c], k);
    est.foco = ir(est.foco, meta.foco, k); est.par = ir(est.par, meta.par, k); est.lineas = ir(est.lineas, meta.lineas, 1 - Math.exp(-dt * 2.2));
    est.corte = meta.corte;
    for (const c of CAMPOS) if (c !== 'nivel') est[c] = ir(est[c], meta[c], kl);
    { const d = meta.nivel - est.nivel, a = Math.abs(d); if (a) { const p = Math.max(a * (1 - Math.exp(-dt * 1.6)), dt * 1.1); est.nivel = p >= a ? meta.nivel : est.nivel + Math.sign(d) * p; mov = Math.max(mov, a); } }
    puntero.ax = ir(puntero.ax, puntero.x, ks); puntero.ay = ir(puntero.ay, puntero.y, ks);
    for (let i = 0; i < 64; i++) { const d = destino[i] - prendidas[i]; if (d) { mov = Math.max(mov, Math.abs(d)); prendidas[i] = Math.abs(d) < 0.004 ? destino[i] : prendidas[i] + d * (1 - Math.exp(-dt * 6)); } }
    if (!dibujar(escala, false)) return;
    if (mov > 0.004) pedido = requestAnimationFrame(cuadro);
    else { ult = 0; clearTimeout(reposo); reposo = setTimeout(() => { if (!pedido && !document.hidden) dibujar(Q.fin); }, 60); }
  }
  const saltar = () => { est = copia(meta); prendidas.set(destino); };
  function pedir() {
    if (!v) return;
    meta = objetivo(scrollY);
    if (!est || oculta(scrollY)) { saltar(); if (pedido) cancelAnimationFrame(pedido); pedido = ult = 0; return; }
    if (!pedido && !document.hidden) { ult = 0; clearTimeout(reposo); pedido = requestAnimationFrame(cuadro); }
  }

  medir(); acomodar(scrollY); tamano(); meta = objetivo(scrollY); saltar();
  // el primer cuadro se dibuja dos veces: algunos teléfonos descartan el que nace junto con el lienzo
  await new Promise((r) => requestAnimationFrame(() => { dibujar(Q.fin); requestAnimationFrame(() => { dibujar(Q.fin); r(); }); }));
  if (!v || perdido) throw new Error('sin placa de video');
  raiz.classList.add('con-3d');
  alCambiar = (nuevo) => { if (nuevo) tamano(); pedir(); };

  document.addEventListener('visibilitychange', () => { if (!document.hidden) pedir(); });
  document.addEventListener('hba:respuestas', (e) => { respuestas = e.detail; pedir(); });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) addEventListener('pointermove', (e) => { puntero.x = (e.clientX / innerWidth) * 2 - 1; puntero.y = (e.clientY / innerHeight) * 2 - 1; pedir(); }, { passive: true });
  alLlegar.forEach((_, i) => setTimeout(() => { llegadas = i + 1; pedir(); }, 1400 + i * 1500));

  if (banco) window.HBA = {
    get v() { return v; }, get escala() { return escala; }, TOMAS, encuadrar, get est() { return est; }, get puntos() { return puntos; },
    ir(y) { scrollTo({ top: y, behavior: 'instant' }); meta = objetivo(y); saltar(); acomodar(y); dibujar(Q.fin); },
    foto(id, w, h, cam, esc = 2, avance = 1) { W = w; H = h; canvas.width = w; canvas.height = h; const T = TOMAS[id]; ventanas(id, avance); prendidas.set(destino); est = { ...copia(T.luz), cam: cam.w ? encuadrar({ ...T, ...cam }, cam) : camara({ ...T, ...cam }, cam.px, cam.cx, cam.cy), foco: T.foco, par: 0, corte: 0, lineas: T.lineas || SIN }; dibujar(esc); return canvas.toDataURL('image/png'); },
  };
}

if (escena && raiz.classList.contains('va-3d')) {
  sonda.style.cssText = 'position:absolute;visibility:hidden;width:0;height:var(--banda,0)';
  escena.append(sonda);
  const seguir = () => { acomodar(scrollY); alCambiar(false); };
  const reacomodar = () => { medir(); ultCorte = -1; acomodar(scrollY); alCambiar(true); };
  medir(); acomodar(scrollY);
  addEventListener('scroll', seguir, { passive: true });
  let espera = 0, ancho = innerWidth, alto = innerHeight;
  const luego = () => { clearTimeout(espera); espera = setTimeout(reacomodar, 90); };
  new ResizeObserver(luego).observe(document.body);
  // en el teléfono la barra del navegador aparece y desaparece todo el tiempo: eso no cambia la escena
  addEventListener('resize', () => { if (angosto.matches && innerWidth === ancho && Math.abs(innerHeight - alto) < 140) return; ancho = innerWidth; alto = innerHeight; luego(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(luego);

  const arrancar = () => empezar().catch((e) => { console.info('Maqueta fija:', e && (e.message || e.type)); raiz.classList.remove('va-3d', 'con-3d'); escena.style.clipPath = ''; });
  const tranquilo = () => ('requestIdleCallback' in window ? requestIdleCallback(arrancar, { timeout: 1200 }) : setTimeout(arrancar, 200));
  document.readyState === 'complete' ? tranquilo() : addEventListener('load', tranquilo, { once: true });
}
