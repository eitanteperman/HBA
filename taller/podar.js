/*
 * Saca de maqueta.bin los triángulos que no se ven nunca: el revés de cada moldura y de cada barrote, lo que quedó adentro
 * de otra pieza, las paredes que dan al fondo. Es uno de cada cuatro, y el teléfono los procesaba en cada cuadro.
 *
 *   node podar.js ../assets/maqueta/maqueta.bin [salida.bin]
 *
 * Mira la maqueta desde unas doscientas cámaras, todas las que puede usar la página y bastante más (azimut 206 a 243°, altura −1 a 45°,
 * de 45 a 420 m), con los postigos, las cortinas y las copas en cualquier posición, y se queda con lo que apareció alguna vez.
 * Las hojas de los árboles quedan todas: con el viento, cualquiera asoma.
 * Si se agrega una toma por fuera de eso, hay que volver a exportar y ampliar `camaras`. No necesita nada instalado; tarda unos tres minutos.
 */
const fs = require('fs');
const vm = require('vm');
const zlib = require('zlib');

const [, , entrada = __dirname + '/../assets/maqueta/maqueta.bin', salida = entrada] = process.argv;
const LARGO = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 }, TIPO = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array };

function leer(archivo) {
  const buf = zlib.gunzipSync(fs.readFileSync(archivo)), largo = buf.readUInt32LE(0), cab = JSON.parse(buf.subarray(4, 4 + largo)), p = {};
  let o = 4 + largo;
  for (const nombre of cab.orden) {
    const { t, n, c, d } = cab.planos[nombre], w = LARGO[t];
    p[nombre] = [];
    for (let k = 0; k < c; k++) {
      const a = new TIPO[t](n);
      if (d) for (let i = 0, x = 0; i < n; i++) { let z = 0; for (let j = 0; j < w; j++) z += buf[o + j * n + i] * 2 ** (8 * j); x += z % 2 ? -(z + 1) / 2 : z / 2; a[i] = x; }
      else new Uint8Array(a.buffer).set(buf.subarray(o, o + n * w));
      o += n * w; p[nombre].push(a);
    }
  }
  return { cab, p };
}
function escribir(archivo, cab, p) {                     // igual que Planos, en exportar.py
  const partes = [];
  for (const nombre of cab.orden) {
    const m = cab.planos[nombre], w = LARGO[m.t], medio = 2 ** (8 * w - 1);
    m.n = p[nombre][0].length;
    for (const a of p[nombre]) {
      if (!m.d) { partes.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); continue; }
      const b = Buffer.alloc(m.n * w);
      for (let i = 0, antes = 0; i < m.n; i++) { let s = a[i] - antes; antes = a[i]; if (s >= medio) s -= 2 * medio; if (s < -medio) s += 2 * medio; const z = s >= 0 ? s * 2 : -s * 2 - 1; for (let j = 0; j < w; j++) b[j * m.n + i] = Math.floor(z / 2 ** (8 * j)) & 255; }
      partes.push(b);
    }
  }
  const j = Buffer.from(JSON.stringify(cab)), l = Buffer.alloc(4);
  l.writeUInt32LE(j.length);
  fs.writeFileSync(archivo, zlib.gzipSync(Buffer.concat([l, j, ...partes]), { level: 9 }));
}

const { cab, p } = leer(entrada);
const nV = p.Vp[0].length, nL = p.Lp[0].length, tV = p.Vi[0].length / 3, N = tV + p.Li[0].length / 3, U = 1 / cab.esc;
const base = new Float32Array((nV + nL) * 3), I = new Uint32Array(N * 3);
for (let k = 0; k < 3; k++) { for (let i = 0; i < nV; i++) base[i * 3 + k] = p.Vp[k][i] * U; for (let i = 0; i < nL; i++) base[(nV + i) * 3 + k] = p.Lp[k][i] * U; }
I.set(p.Vi[0]); for (let i = 0; i < p.Li[0].length; i++) I[tV * 3 + i] = p.Li[0][i] + nV;

// qué es cada triángulo: 0 quieto, 1 se mueve pero de a poco (postigo, cortina, rama), 2 anda por todos lados y no se toca (gente, toldos, persianas)
const CORTINA = 11, MADERA = 13, clase = new Uint8Array(N), grupo = new Uint8Array(nV + nL), rama = new Uint8Array(nV);
grupo.set(p.Vg[0]); grupo.set(p.Lg[0], nV);
const toldo = vm.runInNewContext(fs.readFileSync(__dirname + '/../assets/js/maqueta-datos.js', 'utf8') + ';toldo', { self: {} });
for (const [k, n, desde] of [['V', nV, 0], ['L', nL, nV]]) for (let i = 0; i < n; i++) if (!grupo[desde + i] && toldo(p[k + 'm'][0][i], p[k + 'p'][0][i], p[k + 'p'][1][i], p[k + 'p'][2][i])) grupo[desde + i] = 255;   // sin grupo en el archivo: por su lugar
for (let i = 0; i < nV; i++) if (p.Vm[0][i] === MADERA) rama[i] = 1 + cab.arboles.map(([x, y], j) => [(base[i * 3] - x) ** 2 + (base[i * 3 + 1] - y) ** 2, j]).sort((a, b) => a[0] - b[0])[0][1];
for (let t = 0; t < N; t++) { const v = I[t * 3], q = cab.grupos[grupo[v]]; clase[t] = grupo[v] ? (q && q.t === 'hoja' ? 1 : 2) : t < tV && (rama[v] || p.Vm[0][v] === CORTINA) ? 1 : 0; }

let semilla = 7;
const azar = (a = 0, b = 1) => { semilla = (semilla * 48271) % 2147483647; return a + ((b - a) * semilla) / 2147483647; };
const camaras = [];
for (let az = 206; az <= 243; az += 2.65) for (const [el, d] of [[-1, 420], [0, 52], [5, 47], [3, 66], [7, 80], [9, 122], [13, 96], [17, 74], [20, 104], [28, 108], [36, 112], [43, 90]]) camaras.push([az + azar(-1.7, 1.7), el + azar(-1, 1), d * azar(0.94, 1.06)]);

const PXM = 140, W = 36 * PXM, H = 37 * PXM, Z = new Float32Array(W * H), X = new Float32Array(nV + nL), Y = new Float32Array(nV + nL), Q = new Float32Array(nV + nL), P = new Float32Array(base.length), visto = new Uint32Array(N);
// primero la profundidad; después (cuenta) se vuelve a pasar y se anota lo que quedó adelante. A dos caras pegadas, con menos de 0,3 mm entre una y otra, se las cuenta a las dos:
// cuál gana depende del orden en que se dibujan
function pintar(cual, cuenta) {
  for (let t = 0; t < N; t++) {
    if (clase[t] !== cual || (cuenta && visto[t] > 3)) continue;
    const A = I[t * 3]; let B = I[t * 3 + 1], C = I[t * 3 + 2], area = (X[B] - X[A]) * (Y[C] - Y[A]) - (X[C] - X[A]) * (Y[B] - Y[A]);
    if (!area) continue;
    const xa = Math.max(0, Math.ceil(Math.min(X[A], X[B], X[C]) - 0.5)), xb = Math.min(W - 1, Math.floor(Math.max(X[A], X[B], X[C]) - 0.5)), ya = Math.max(0, Math.ceil(Math.min(Y[A], Y[B], Y[C]) - 0.5)), yb = Math.min(H - 1, Math.floor(Math.max(Y[A], Y[B], Y[C]) - 0.5));
    if (xa > xb || ya > yb) continue;
    if (area < 0) { [B, C] = [C, B]; area = -area; }
    const ux = (Y[B] - Y[C]) / area, uy = (X[C] - X[B]) / area, vx = (Y[C] - Y[A]) / area, vy = (X[A] - X[C]) / area;
    for (let y = ya; y <= yb; y++) {
      let u = ux * (xa + 0.5 - X[B]) + uy * (y + 0.5 - Y[B]), v = vx * (xa + 0.5 - X[C]) + vy * (y + 0.5 - Y[C]);
      for (let x = xa, o = y * W + xa; x <= xb; x++, o++, u += ux, v += vx) { const w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue; const z = u * Q[A] + v * Q[B] + w * Q[C]; if (cuenta) { if (z >= Z[o] - z * z * 0.0003) visto[t]++; } else if (z > Z[o]) Z[o] = z; }
    }
  }
}

camaras.forEach(([az, el, d], n) => {
  P.set(base);
  // una pose cualquiera
  const giro = cab.grupos.map((q) => (q && q.t === 'hoja' ? q.a * azar(-0.05, 1.15) : 0)), corre = azar(-0.036, 0.036), dobla = cab.arboles.map(() => [azar(-0.6, 0.6), azar(-0.6, 0.6)]);
  for (let i = 0; i < nV + nL; i++) {
    const g = grupo[i], o = i * 3;
    if (giro[g]) { const q = cab.grupos[g], c = Math.cos(giro[g]), s = Math.sin(giro[g]), x = P[o] - q.x, y = P[o + 1] - q.y; P[o] = c * x - s * y + q.x; P[o + 1] = s * x + c * y + q.y; }
    if (i < nV && rama[i]) { const h = Math.min(1.05, Math.max(0, P[o + 2] / 7)) ** 2, [a, b] = dobla[rama[i] - 1]; P[o] += a * h; P[o + 1] += b * h; }
    else if (i < nV && p.Vm[0][i] === CORTINA) { P[o] += corre; P[o + 1] -= corre; }
  }
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, dh = d * Math.cos(e), ox = 4 + Math.cos(a) * dh, oy = 4 + Math.sin(a) * dh, oz = 11.4 + d * Math.sin(e), fx = -Math.cos(a), fy = -Math.sin(a);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < nV + nL; i++) {
    const dx = P[i * 3] - ox, dy = P[i * 3 + 1] - oy, w = dx * fx + dy * fy;
    X[i] = (dh * (dx * fy - dy * fx)) / w; Y[i] = (dh * (P[i * 3 + 2] - oz)) / w; Q[i] = 1 / w;
    if (Math.abs(P[i * 3]) < 27 && Math.abs(P[i * 3 + 1]) < 27) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]); }
  }
  const s = Math.min(W / (x1 - x0), H / (y1 - y0));
  for (let i = 0; i < nV + nL; i++) { X[i] = (X[i] - x0) * s; Y[i] = (Y[i] - y0) * s; }
  Z.fill(0); for (const cual of [0, 1]) { pintar(cual, false); pintar(cual, true); }
  if (n % 20 === 0) console.log(`${n + 1} de ${camaras.length} cámaras`);
});

for (const [malla, planos, desde, hasta, vertices] of [['V', ['Vp', 'Vl', 'Vg', 'Vm', 'Vb', 'Vt'], 0, tV, nV], ['L', ['Lp', 'Lu', 'Lq', 'Lg', 'Lm', 'Lb', 'Lt'], tV, N, nL]]) {
  const viejo = p[malla + 'i'][0], queda = [], nuevo = new Int32Array(vertices).fill(-1), usados = [];
  for (let t = desde; t < hasta; t++) if (clase[t] === 2 || visto[t] > 3) for (let j = 0; j < 3; j++) queda.push(viejo[(t - desde) * 3 + j]);
  for (const v of queda) if (nuevo[v] < 0) nuevo[v] = 0;
  for (let v = 0; v < vertices; v++) if (!nuevo[v]) { nuevo[v] = usados.length; usados.push(v); }     // en el mismo orden en que estaban: así las diferencias siguen siendo chicas
  p[malla + 'i'] = [Uint32Array.from(queda, (v) => nuevo[v])];
  for (const k of planos) p[k] = p[k].map((a) => a.constructor.from(usados, (v) => a[v]));
  console.log(`${malla}: triángulos ${hasta - desde} → ${queda.length / 3}, vértices ${vertices} → ${usados.length}`);
}
const antes = fs.statSync(entrada).size;
escribir(salida, cab, p);
console.log(`${Math.round(antes / 1024)} KB → ${Math.round(fs.statSync(salida).size / 1024)} KB`);
