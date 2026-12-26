/*
 * Lee maqueta.bin fuera del hilo principal: descomprime, deshace las diferencias
 * y arma los buffers tal como los espera la placa de video.
 * El formato lo escribe taller/exportar.py
 *
 * También abre las imágenes de los mapas de luz (S, A y W).
 */
'use strict';

const LARGO = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };
const TIPO = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array };

function abrir(buf) {
  const largo = new DataView(buf).getUint32(0, true);
  const cab = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, largo)));
  const b = new Uint8Array(buf, 4 + largo);
  const p = {};
  let o = 0;
  for (const nombre of cab.orden) {
    const { t, n, c, d } = cab.planos[nombre];
    const w = LARGO[t];
    const T = TIPO[t];
    const comp = [];
    for (let k = 0; k < c; k++) {
      const a = new T(n);
      if (d) {
        // diferencias en zigzag, un plano por byte: un lazo por largo, que es lo que más tarda de toda la lectura
        const o1 = o + n, o2 = o1 + n, o3 = o2 + n;
        let x = 0, z = 0;
        if (w === 1) for (let i = 0; i < n; i++) { z = b[o + i]; a[i] = x += z & 1 ? -(z >>> 1) - 1 : z >>> 1; }
        else if (w === 2) for (let i = 0; i < n; i++) { z = b[o + i] | (b[o1 + i] << 8); a[i] = x += z & 1 ? -(z >>> 1) - 1 : z >>> 1; }
        else for (let i = 0; i < n; i++) { z = b[o + i] | (b[o1 + i] << 8) | (b[o2 + i] << 16) | (b[o3 + i] << 24); a[i] = x += z & 1 ? -(z >>> 1) - 1 : z >>> 1; }
      } else {
        new Uint8Array(a.buffer).set(b.subarray(o, o + n * w));
      }
      o += n * w;
      comp.push(a);
    }
    p[nombre] = comp;
  }
  return { cab, p };
}

/* mulberry32: el mismo generador que usa edificio.py, así cada hoja cae igual que cuando se calculó su luz */
function azar(n) {
  let a = (n * 7919 + 13) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function escama(i, s) {
  const r = azar(i);
  const u = r(), t = r(), w = r(), e = (0.045 + 0.05 * r()) * s;
  let nz = -0.35 + 1.35 * u;
  const h = Math.sqrt(Math.max(0, 1 - Math.min(1, nz * nz)));
  let nx = h * Math.cos(6.2832 * t), ny = h * Math.sin(6.2832 * t);
  let l = Math.hypot(nx, ny, nz);
  nx /= l; ny /= l; nz /= l;
  let ax, ay, az;
  if (Math.abs(nz) > 0.8) { ax = 0; ay = -nz; az = ny; } else { ax = -ny; ay = nx; az = 0; }
  l = Math.hypot(ax, ay, az);
  ax /= l; ay /= l; az /= l;
  const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax;
  const c = Math.cos(6.2832 * w), q = Math.sin(6.2832 * w);
  const A = [(ax * c + bx * q) * e, (ay * c + by * q) * e, (az * c + bz * q) * e];
  const B = [(bx * c - ax * q) * e, (by * c - ay * q) * e, (bz * c - az * q) * e];
  return [A, B];
}

/* los toldos salieron de la luz sin grupo propio: se los reconoce por su lugar. Llevan el 32, el primero libre después de los de exportar.py */
const TOLDOS = [[1, 8.9, 11], [0, 5.6, 7.7], [0, 15.5, 17.6]];
function toldo(m, x, y, z) {
  if ((m !== 19 && m !== 3) || z < 1130 || z > 1520) return false;
  return TOLDOS.some(([deY, a, b]) => { const largo = (deY ? y : x) * 0.002, sale = (deY ? x : y) * -0.002; return sale > 0.03 && sale < 1.2 && largo > a - 0.08 && largo < b + 0.08; });
}

const PUNTAS = [[-1, -0.7], [0.8, -1], [1, 0.7], [-0.7, 1]];

self.onmessage = async ({ data: { cual, archivo } }) => {
  try {
    if (cual !== 'bin') { const im = await createImageBitmap(archivo, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); return self.postMessage({ cual, im }, [im]); }
    const buf = await new Response(new Response(archivo).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const { cab, p } = abrir(buf);

    // piezas chicas: 16 bytes por vértice
    const nV = p.Vp[0].length;
    const V = new ArrayBuffer(nV * 16);
    {
      const i16 = new Int16Array(V), u8 = new Uint8Array(V), i8 = new Int8Array(V);
      const [x, y, z] = p.Vp, [s, a, w] = p.Vl, m = p.Vm[0], b = p.Vb[0], t = p.Vt[0], g = p.Vg[0];
      for (let i = 0; i < nV; i++) {
        const h = i * 8, k = i * 16;
        i16[h] = x[i]; i16[h + 1] = y[i]; i16[h + 2] = z[i];
        u8[k + 8] = s[i]; u8[k + 9] = a[i]; u8[k + 10] = w[i]; i8[k + 11] = t[i];
        u8[k + 12] = m[i]; u8[k + 13] = b[i]; u8[k + 14] = g[i] || (toldo(m[i], x[i], y[i], z[i]) ? 32 : 0);
        // qué lo mueve el viento: 1 a 6, la madera de cada árbol; 7, las cortinas
        let n = m[i] === 11 ? 7 : 0;
        if (m[i] === 13) { let d = 1e9; cab.arboles.forEach(([tx, ty], j) => { const e = (x[i] - tx * 500) ** 2 + (y[i] - ty * 500) ** 2; if (e < d) { d = e; n = j + 1; } }); }
        u8[k + 15] = n;
      }
    }

    // paños grandes: 20 bytes por vértice
    const nL = p.Lp[0].length;
    const L = new ArrayBuffer(nL * 20);
    {
      const i16 = new Int16Array(L), u16 = new Uint16Array(L), u8 = new Uint8Array(L), i8 = new Int8Array(L);
      const [x, y, z] = p.Lp, [u, v] = p.Lu, [q, r] = p.Lq, m = p.Lm[0], b = p.Lb[0], t = p.Lt[0], g = p.Lg[0];
      for (let i = 0; i < nL; i++) {
        const h = i * 10, k = i * 20;
        i16[h] = x[i]; i16[h + 1] = y[i]; i16[h + 2] = z[i];
        u8[k + 6] = m[i]; u8[k + 7] = b[i];
        u16[h + 4] = u[i]; u16[h + 5] = v[i];
        i16[h + 6] = q[i]; i16[h + 7] = r[i];
        i8[k + 16] = t[i]; u8[k + 17] = g[i] || (toldo(m[i], x[i], y[i], z[i]) ? 32 : 0);
      }
    }

    // follaje: una escama = cuatro vértices, con la luz de cada cara
    let nH = 0;
    for (const a of cab.arboles) nH += a[5];
    const H = new ArrayBuffer(nH * 4 * 16);
    const Hi = new Uint32Array(nH * 6);
    {
      const i16 = new Int16Array(H), u8 = new Uint8Array(H);
      const E = cab.esc, hojas = [];
      let n = 0;
      cab.arboles.forEach(([tx, ty, sc, giro, modelo, cuantas], arbol) => {
        const [cx, cy, cz] = p['c' + modelo];
        const l = p['h' + arbol];
        const cg = Math.cos(giro), sg = Math.sin(giro);
        for (let i = 0; i < cuantas; i++, n++) {
          const [A, B] = hojas[i] || (hojas[i] = escama(i, E));       // la hoja i es igual en todos los árboles
          for (let j = 0; j < 4; j++) {
            const [a, b] = PUNTAS[j];
            const x = (cx[i] + A[0] * a + B[0] * b) * sc;
            const y = (cy[i] + A[1] * a + B[1] * b) * sc;
            const z = (cz[i] + A[2] * a + B[2] * b) * sc;
            const o = n * 4 + j, h = o * 8, k = o * 16;
            i16[h] = x * cg - y * sg + tx * E;
            i16[h + 1] = x * sg + y * cg + ty * E;
            i16[h + 2] = z;
            u8[k + 6] = arbol + 1;
            for (let c = 0; c < 3; c++) { u8[k + 8 + c] = l[c][i]; u8[k + 12 + c] = l[c + 3][i]; }
            u8[k + 11] = (i * 37) & 255;
          }
          const o = n * 4, q = n * 6;
          Hi[q] = o; Hi[q + 1] = o + 1; Hi[q + 2] = o + 2; Hi[q + 3] = o; Hi[q + 4] = o + 2; Hi[q + 5] = o + 3;
        }
      });
    }

    // vidrios
    const nG = p.Gp[0].length;
    const G = new ArrayBuffer(nG * 8);
    {
      const i16 = new Int16Array(G), u8 = new Uint8Array(G);
      for (let i = 0; i < nG; i++) {
        i16[i * 4] = p.Gp[0][i]; i16[i * 4 + 1] = p.Gp[1][i]; i16[i * 4 + 2] = p.Gp[2][i];
        u8[i * 8 + 6] = p.Gb[0][i];
      }
      // número de paño: ninguna hoja cierra perfectamente a plomo, cada una devuelve la luz con otro ángulo
      const t = p.Gi[0];
      for (let k = 0, hoja = 0; k < t.length; k += 3) { if (k && t[k] !== t[k - 3]) hoja++; u8[t[k] * 8 + 7] = u8[t[k + 1] * 8 + 7] = u8[t[k + 2] * 8 + 7] = hoja; }
    }

    const Vi = p.Vi[0], Li = p.Li[0], Gi = p.Gi[0];
    self.postMessage(
      { cual, info: { sol: cab.sol, grupos: cab.grupos, arboles: cab.arboles, esc: cab.esc, k: cab.k, vanos: cab.vanos, puerta: cab.puerta, farol: cab.farol, altura: cab.altura, colores: cab.colores }, V, Vi, L, Li, H, Hi, G, Gi },
      [V, Vi.buffer, L, Li.buffer, H, Hi.buffer, G, Gi.buffer]
    );
  } catch (e) {
    self.postMessage({ cual, error: String(e) });
  }
};
