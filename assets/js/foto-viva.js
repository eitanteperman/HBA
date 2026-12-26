/*
 * Foto viva: las fotos de la maqueta también tienen viento, gente y ventanas que cambian.
 *
 * Encima de la foto va un lienzo transparente que solo pinta lo que se mueve, y la foto misma es la textura: las copas se
 * corren unos píxeles sobre un fondo sin copas, y la gente son las siluetas de la maqueta vistas con la misma cámara.
 * Las capas (assets/img/viva-*) salen de taller/viva.py. Sin WebGL, o si se pidió menos movimiento, queda la foto.
 */
const VERSION = 1, DATOS = 2;                             // de las láminas y de los .json
// milisegundos entre cuadros, densidad y cuántos píxeles como mucho: un equipo lento baja de escalón, pero la foto nunca queda quieta
const ESCALONES = [[34, 3, devicePixelRatio > 2.5 ? 9e5 : 3.2e6], [50, 2, 1.2e6], [84, 1.25, 7e5], [100, 1, 4e5]];
const parametros = new URLSearchParams(location.search), banco = parametros.has('banco'), aMano = banco && parametros.get('banco') !== 'vivo';
const FOTOS = /\/(dinero-ancha|dinero|guia-esquina-telefono|guia-esquina|guia-noche)(-\d+)?\.(avif|webp)/;

const tope = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (t) => t * t * (3 - 2 * t);
const azar = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

/* ------------------------------------------------ un reloj por página, compartido con dibujo-vivo.js: el que llega primero lo pone: todos dibujan en el mismo cuadro, unas 30 veces por segundo, y hay pausa mientras el dedo pasa rápido */
const latido = window.latido || (window.latido = (() => {
  const quienes = new Set(); let pedido = 0, espera = 0, antes = 13, citado = false, apuro = 0, y = scrollY, ty = 0;
  addEventListener('scroll', () => { const t = performance.now(), dt = t - ty; if (dt < 12) return; if (dt < 160 && Math.abs(scrollY - y) / dt > 1.2) apuro = t + 110; y = scrollY; ty = t; }, { passive: true });
  const falta = (q, t) => q.ult + (t < apuro ? 260 : q.cada) - t;
  // entre dibujo y dibujo no se piden cuadros: el navegador descansa
  function seguir() { if (pedido || !quienes.size) return; clearTimeout(espera); const t = performance.now(); let m = 1e9; for (const q of quienes) m = Math.min(m, falta(q, t)); if (m > 9) espera = setTimeout(() => { citado = true; pedir(); }, Math.max(0, m - antes)); else pedir(); }
  function pedir() { if (!pedido && quienes.size) pedido = requestAnimationFrame(cuadro); }
  function cuadro() {
    pedido = 0; const t = performance.now(); let caben = 3, menos = 5; while (caben--) { let toca = null; for (const q of quienes) { const f = falta(q, t); if (f < menos) { toca = q; menos = f; } } if (!toca) { if (menos === 5 && citado && t > apuro) antes = 3; break; } // después de un rato libre, Chrome da el cuadro en el acto y Safari en el refresco siguiente: se pide con lo justo para cada uno
      menos = 16; const dt = t - toca.ult; // los que están por tocar van en el mismo cuadro: una sola pasada para todos
      toca.ult = t; toca.dibujar(Math.min(.12, dt / 1000), dt); }
    citado = false; seguir();
  }
  return { poner(q) { if (!quienes.has(q)) { q.ult = performance.now() - q.cada; quienes.add(q); } clearTimeout(espera); pedir(); }, sacar(q) { quienes.delete(q); } };
})());

const COMUN = `#version 300 es
precision highp float;
uniform sampler2D u_foto, u_capas;
uniform vec4 u_encuadre;                                // píxeles del lienzo por píxel de foto, dónde empieza, y alto del lienzo
uniform vec4 u_recorte, u_corte, u_copas, u_s1, u_s2;   // recorte de la foto en su textura; franja con capas; dónde está cada capa en la lámina
uniform vec2 u_lamina, u_suave, u_viento;               // tiempo y fuerza
uniform float u_metro;
`;
const MIRAR = COMUN + `vec3 foto(vec2 p) { return texture(u_foto, (p - u_recorte.xy) * u_recorte.zw, -.5).rgb; }
vec3 fondo(vec2 p) { return texture(u_capas, (clamp(p, u_corte.xy + 1., u_corte.zw - 1.) - u_corte.xy) / u_lamina, -.5).rgb; }
float dentro(vec2 p) { return any(lessThan(p, u_corte.xy)) || any(greaterThan(p, u_corte.zw)) ? 0. : 1.; }
float copa(vec2 p) {
  if (dentro(p) < .5) return 0.;
  vec2 q = u_copas.xy + clamp((p - u_corte.xy) / (u_corte.zw - u_corte.xy) * u_copas.zw, vec2(1.), u_copas.zw - 1.);
  return clamp(texture(u_capas, q / u_lamina, -.5).g * 1.07 - .035, 0., 1.);
}
float capa(vec2 donde, vec2 p) { return textureLod(u_capas, (donde + clamp((p - u_corte.xy) / (u_corte.zw - u_corte.xy) * u_suave, vec2(.5), u_suave - .5)) / u_lamina, 0.).g; }
// cuánto se corre lo que se ve en p: la racha que cruza la cuadra, el vaivén de cada copa (más en la punta) y el temblor de las hojas
vec2 mece(vec2 p) {
  float w = capa(u_s1.zw, p), q = capa(u_s2.xy, p) * 8., t = u_viento.x;
  float racha = .55 + .45 * sin(t * .43 - q * .6), va = sin(t * 1.25 - q) * .6 + sin(t * 2.1 - q * 1.7 + w * 2.) * .4;
  vec2 m = p / u_metro, d = w * racha * vec2(.21 * va + .06, .045 * sin(t * 1.7 + q * 2.));
  float hojas = smoothstep(0., .3, w) * (.35 + .65 * racha);
  d += hojas * .034 * vec2(sin(m.y * 3.7 + t * 2.3 + q) + sin(m.x * 2.9 - t * 1.7), sin(m.x * 4.1 + t * 2.9) + .7 * sin(m.y * 3.1 - t * 2.1 + q));
  d += hojas * .013 * vec2(sin(m.x * 17. + m.y * 9. + t * 5.3), sin(m.y * 19. - m.x * 7. + t * 4.7));
  return p - d * u_viento.y * u_metro;
}
`;
const PLANO = COMUN + `
uniform vec4 u_caja; uniform float u_suelo;
out vec2 v;
void main() { v = mix(u_caja.xy, u_caja.zw, vec2(gl_VertexID & 1, gl_VertexID >> 1)); vec2 q = v * u_encuadre.x - u_encuadre.yz; gl_Position = vec4(q.x / u_encuadre.w * 2. - 1., 1. - q.y / u_suelo * 2., 0., 1.); }`;
// lo mismo, con los rectángulos donde hay hojas (taller/hojas.py): el resto de la franja es la foto tal cual y no hace falta recorrerlo
const HOJAS = PLANO.replace('out vec2 v;', 'layout(location=0) in vec2 a_p; out vec2 v;').replace(/v = mix\(.*?\)\); /, 'v = a_p; ');

const F_COPAS = MIRAR + `
in vec2 v; out vec4 o;
void main() {
  float z = capa(u_s1.xy, v); if (z < .006) discard;
  vec2 p = mece(v);
  float a = copa(v), b = copa(p);
  vec3 f = fondo(v), c = foto(v);
  // la hoja sola: lo que queda de la foto al sacarle el fondo que se cuela
  vec3 aca = clamp(c - (1. - a) * f, 0., 1.) * step(.001, a), alla = clamp(foto(p) - (1. - b) * fondo(p), 0., 1.) * step(.001, b);
  aca = min(aca, vec3(a)); alla = min(alla, vec3(b));
  vec2 m = v / u_metro; alla *= 1. + .1 * u_viento.y * sin(m.x * 5.3 + u_viento.x * 1.9) * sin(m.y * 6.1 - u_viento.x * 2.3);
  vec3 nueva = alla + (1. - b) * f;
  // quieta da exactamente la foto; donde había alguien parado manda el fondo
  o = vec4(clamp(mix(c + nueva - aca - (1. - a) * f, nueva, capa(u_s2.zw, v)), 0., 1.), 1.) * z;
}`;

const F_VENTANA = MIRAR + `
uniform vec4 u_caja, u_filo; uniform vec2 u_lugar, u_como;   // filo de la persiana; cuánto cambió y esfumado del borde
in vec2 v; out vec4 o;
void main() {
  vec2 d = min(v - u_caja.xy, u_caja.zw - v);
  float a = smoothstep(0., u_como.y, d.x) * smoothstep(0., u_como.y, d.y);
  if (u_filo.w > .5) a *= smoothstep(-.7, .7, v.y - (u_filo.x + u_filo.y * v.x + u_filo.z)); else a *= u_como.x;
  o = vec4(texture(u_capas, (v - u_caja.xy + u_lugar) / u_lamina, -.5).rgb, 1.) * a;
}`;

/* la gente: siluetas de cartulina con su base. Mismo andar que en el visor: las piernas se abren y se cierran, y al llegar da la vuelta */
const V_GENTE = COMUN + `
layout(location=0) in vec4 a_p;                         // a lo largo, alto, espesor y tono
uniform vec3 u_ojo; uniform vec2 u_eje; uniform vec3 u_lente; uniform vec3 u_sol;
uniform vec4 u_pos;                                     // dónde está, cuánto sube y cuánto se abren las piernas
uniform vec3 u_rumbo;                                   // hacia dónde camina, cuánto giró y si va espejado
uniform float u_modo, u_suelo, u_alto;                  // 0 figura · 1 sombra en el piso · 2 sombra en la pared · 3 raya de sombra
out vec2 v; out float v_z, v_t, v_c;
void main() {
  v_z = a_p.y; v_t = a_p.w; v_c = 1.;
  float a = a_p.x * u_rumbo.z, g = u_rumbo.x + u_rumbo.y;
  a *= 1. + (u_pos.w - 1.) * clamp((.92 - a_p.y) * 1.6, 0., 1.) * step(.016, a_p.y);
  vec3 p = vec3(u_pos.xy + vec2(cos(g), sin(g)) * a + vec2(-sin(g), cos(g)) * a_p.z, a_p.y + (a_p.y > .016 ? u_pos.z : 0.));
  if (u_modo > 2.5) {                                   // de canto al sol: una raya que se esfuma
    vec2 h = -normalize(u_sol.xy); p = vec3(u_pos.xy + h * a_p.x * u_alto * length(u_sol.xy) / u_sol.z + vec2(-h.y, h.x) * a_p.y * (.09 + .12 * a_p.x), .01);
    v_z = a_p.x * u_alto; v_t = a_p.y; v_c = max(-p.x, -p.y);
  }
  else if (u_modo > 1.5) { p -= u_sol * (p.x / u_sol.x); v_c = p.z; p.x = -.01; }
  else if (u_modo > .5) { p -= u_sol * (p.z / u_sol.z); p.z = .01; v_c = max(-p.x, -p.y); }
  vec3 d = p - u_ojo; float h = dot(d.xy, u_eje);
  v = vec2(u_lente.y + u_lente.x * (d.x * u_eje.y - d.y * u_eje.x) / h, u_lente.z - u_lente.x * d.z / h);
  vec2 q = v * u_encuadre.x - u_encuadre.yz; gl_Position = vec4(q.x / u_encuadre.w * 2. - 1., 1. - q.y / u_suelo * 2., 0., 1.);
}`;
const F_GENTE = MIRAR + `
uniform vec3 u_abajo, u_arriba; uniform float u_modo, u_alto, u_canto; uniform vec4 u_sombra;
in vec2 v; in float v_z, v_t, v_c; out vec4 o;
void main() {
  float libre = 1. - copa(mece(v));                     // los árboles quedan adelante
  if (u_modo < .5) { o = vec4(mix(u_abajo, u_arriba, clamp((v_z / u_alto - .35) * 2.2, 0., 1.)) * (v_t < .9 ? u_canto : v_t), 1.) * libre; return; }
  if (v_c < 0.) discard;
  // la sombra se nota donde da el sol, y se afloja al alejarse de los pies
  vec3 c = mix(foto(v), fondo(v), dentro(v) * capa(u_s2.zw, v)); float l = dot(c, vec3(.3, .6, .1));
  float s = u_sombra.w * (u_modo > 2.5 ? .75 * (1. - v_t * v_t) * (1. - v_z / u_alto) : 1.) * smoothstep(u_sombra.x, u_sombra.y, l) * mix(1., .55, clamp(v_z / u_alto, 0., 1.)) * libre;
  o = vec4(c * u_sombra.z, 1.) * s;
}`;

const pasa = document.createElement.bind(document);
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const vivas = [];

// lo que llegó queda guardado comprimido: al volver a la sección no hay que pedirlo de nuevo
const guardado = new Map();
const pedir = (url, como) => guardado.get(url) || guardado.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r[como](); }).catch((x) => { guardado.delete(url); throw x; })).get(url);
const respiro = () => new Promise((r) => setTimeout(r, 0));                               // un paso por vez, para no trabar el dedo

async function revivir(img, perdida) {
  const nombre = (FOTOS.exec(img.currentSrc) || [])[1];
  if (!nombre) return null;
  const [D, capas, archivo] = await Promise.all([pedir(`/assets/img/viva-${nombre}.json?v=${DATOS}`, 'json'), pedir(`/assets/img/viva-${nombre}.webp?v=${VERSION}`, 'blob'), pedir(img.currentSrc, 'blob')]);

  // ---- qué parte de la foto hace falta: las copas, las ventanas y por donde camina la gente
  const [ox, oy, oz, ex, ey, f, cx, cy] = D.cam;
  const ver = (x, y, z) => { const h = (x - ox) * ex + (y - oy) * ey; return [cx + (f * ((x - ox) * ey - (y - oy) * ex)) / h, cy - (f * (z - oz)) / h]; };
  const R = [...D.corte];
  const sumar = (x, y) => { R[0] = Math.min(R[0], x); R[1] = Math.min(R[1], y); R[2] = Math.max(R[2], x); R[3] = Math.max(R[3], y); };
  for (const [, r] of D.ventanas) { sumar(r[0], r[1]); sumar(r[2], r[3]); }
  for (const g of D.gente) for (const s of [-g.ruta[1] - 0.6, g.ruta[0] + 0.6]) for (const z of [-0.3, 2]) sumar(...ver(g.x + s * g.mira * Math.cos(g.a), g.y + s * g.mira * Math.sin(g.a), z));
  R[0] = Math.max(0, Math.floor(R[0])); R[1] = Math.max(0, Math.floor(R[1])); R[2] = Math.min(D.w, Math.ceil(R[2])); R[3] = Math.min(D.h, Math.ceil(R[3]));
  const e = img.naturalWidth && /-\d+\./.test(img.currentSrc) ? +/-(\d+)\./.exec(img.currentSrc)[1] / D.w : 1, F = [Math.floor(R[0] * e), Math.floor(R[1] * e)];
  const [lamina, recorte] = await Promise.all([createImageBitmap(capas), createImageBitmap(archivo, F[0], F[1], Math.ceil(R[2] * e) - F[0], Math.ceil(R[3] * e) - F[1])]);

  const lienzo = pasa('canvas');
  lienzo.setAttribute('aria-hidden', 'true');
  lienzo.style.cssText = 'position:absolute;pointer-events:none;max-width:none;opacity:0;transition:opacity .6s';
  const gl = lienzo.getContext('webgl2', { alpha: true, antialias: true, depth: false, stencil: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: !banco, preserveDrawingBuffer: banco });
  if (!gl) throw new Error('sin WebGL2');

  const par = gl.getExtension('KHR_parallel_shader_compile');
  const armar = (a, b) => {
    const p = gl.createProgram();
    [a, b].forEach((x, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, x); gl.compileShader(s); gl.attachShader(p, s); });
    gl.linkProgram(p);
    return { p, u: {} };
  };
  const P = { copas: armar(HOJAS, F_COPAS), ventana: armar(PLANO, F_VENTANA), gente: armar(V_GENTE, F_GENTE) };
  for (const k in P) {
    const { p, u } = P[k];
    if (par) while (!gl.isContextLost() && !gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 16));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(k + ': ' + gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join('\n'));
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  }
  for (const [i, im] of [recorte, lamina].entries()) {
    await respiro();
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
    if (i) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);                      // las capas comparten la lámina: pocos niveles, para que no se mezclen
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  const TF = [recorte.width, recorte.height]; recorte.close(); lamina.close(); await respiro();

  // ---- siluetas: base, cara de atrás (algo más oscura: es el canto) y cara de adelante
  const v = [], formas = {};
  for (const n in D.siluetas) {
    const { v: q, t } = D.siluetas[n], i0 = v.length / 4;
    for (let i = 0; i < 14; i++) for (const k of [-1, i, i + 1]) v.push(k < 0 ? 0 : 0.17 * Math.cos(k * Math.PI / 7), 0.012, k < 0 ? 0 : 0.17 * Math.sin(k * Math.PI / 7), 0.93);
    const base = v.length / 4 - i0;
    const caras = [1, -1].map((lado) => { const c0 = v.length / 4; for (const [s, tono] of [[-lado, 0.8], [lado, 1]]) for (const k of t) v.push(q[k][0], q[k][1], s * 0.022, tono); return c0; });
    formas[n] = { i0, base, caras, n: t.length };
  }
  const raya = v.length / 4; v.push(0, -1, 0, 0, 0, 1, 0, 0, 1, -1, 0, 0, 1, 1, 0, 0);
  const va = gl.createVertexArray(), vacio = gl.createVertexArray(), vh = gl.createVertexArray();
  const hojas = new Float32Array(D.hojas.flatMap(([a, b, c, d]) => [a, b, c, b, a, d, a, d, c, b, c, d]));
  gl.bindVertexArray(vh); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, hojas, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);

  // ---- el lienzo calza sobre la foto, píxel a píxel, con el mismo object-fit y object-position
  let ancho = 0, alto = 0, brio = 1, escalon = 0, lugar = '';
  function calzar() {
    const caja = img.parentElement, c = caja.getBoundingClientRect(), r = img.getBoundingClientRect(), s = getComputedStyle(img);
    if (!r.width || !r.height) return;
    const cubre = s.objectFit === 'cover' ? Math.max(r.width / D.w, r.height / D.h) : s.objectFit === 'contain' ? Math.min(r.width / D.w, r.height / D.h) : r.width / D.w;
    const sobra = [r.width - D.w * cubre, r.height - D.h * cubre], [px, py] = s.objectPosition.split(' ').map((x, i) => (x.endsWith('%') ? sobra[i] * parseFloat(x) / 100 : parseFloat(x)));
    const x0 = r.left - c.left + px, y0 = r.top - c.top + py;                              // la punta de la foto entera, en la caja
    // solo lo que se ve de la franja, llevado a píxeles enteros
    const izq = Math.max(x0 + R[0] * cubre, r.left - c.left), arr = Math.max(y0 + R[1] * cubre, r.top - c.top);
    const der = Math.min(x0 + R[2] * cubre, r.right - c.left), aba = Math.min(y0 + R[3] * cubre, r.bottom - c.top);
    if (der - izq < 4 || aba - arr < 4) { lienzo.style.display = 'none'; ancho = 0; return; }
    const real = devicePixelRatio || 1, dpr = Math.min(real, ESCALONES[escalon][1], Math.sqrt(ESCALONES[escalon][2] / ((der - izq) * (aba - arr)))), entero = (x, d) => Math.floor((x + d) * real) / real - d;
    const l = entero(izq, c.left), t = entero(arr, c.top + scrollY), w = Math.ceil((der - l) * dpr), h = Math.ceil((aba - t) * dpr);
    lienzo.style.display = ''; lienzo.style.left = l - caja.clientLeft + 'px'; lienzo.style.top = t - caja.clientTop + 'px'; lienzo.style.width = w / dpr + 'px'; lienzo.style.height = h / dpr + 'px';
    if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
    ancho = w; alto = h; { const a = img.getBoundingClientRect(), b = lienzo.getBoundingClientRect(); lugar = `${(b.left - a.left).toFixed(1)} ${(b.top - a.top).toFixed(1)}`; }
    const k = cubre * dpr;
    brio = tope(16 / (D.metro * cubre), 1, 2.3);                                          // en una foto chica el mismo viento no se vería
    for (const { p, u } of Object.values(P)) {
      gl.useProgram(p);
      gl.uniform1i(u.u_foto, 0); gl.uniform1i(u.u_capas, 1);
      gl.uniform4f(u.u_encuadre, k, (l - x0) * dpr, (t - y0) * dpr, w); gl.uniform1f(u.u_suelo, h);
      gl.uniform4f(u.u_recorte, F[0] / e, F[1] / e, e / TF[0], e / TF[1]); gl.uniform4fv(u.u_corte, D.corte); gl.uniform4fv(u.u_copas, D.copas);
      gl.uniform4f(u.u_s1, ...D.suaves[0], ...D.suaves[1]); gl.uniform4f(u.u_s2, ...D.suaves[2], ...D.suaves[3]); gl.uniform2fv(u.u_lamina, D.lamina); gl.uniform2fv(u.u_suave, D.suave);
      gl.uniform1f(u.u_metro, D.metro); gl.uniform3f(u.u_ojo, ox, oy, oz); gl.uniform2f(u.u_eje, ex, ey); gl.uniform3f(u.u_lente, f, cx, cy); gl.uniform3fv(u.u_sol, D.sol);
    }
  }

  // ---- vida
  let reloj = 0;
  // cada ventana decide cada tanto cómo quedarse, y cambia despacio
  const ciclo = (i, cada, tarda, valor) => { const t = reloj / cada + azar(i, 1) - 1, k = Math.floor(t), d = (n) => (n < 1 ? 0 : valor(azar(i, n + 2))); return d(k) + (d(k + 1) - d(k)) * suave(tope(((t - k) * cada) / tarda)); };
  function andar({ ruta: [ad, at], paso }) {
    const vel = paso ? 0.85 : 0.8, tramo = (ad + at) / vel, giro = 1.6;
    let t = (reloj + at / vel) % (2 * (tramo + giro));
    const vuelve = t > tramo + giro; if (vuelve) t -= tramo + giro;
    const s = Math.min(t, tramo) * vel;
    return [vuelve ? ad - s : s - at, Math.PI * (suave(tope((t - tramo) / giro)) + vuelve)];
  }
  function dibujar() {
    if (!ancho) return;
    gl.viewport(0, 0, ancho, alto); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(vh);
    const fuerza = suave(tope(reloj / 4)) * brio, tiempo = reloj;
    let { p, u } = P.copas; gl.useProgram(p);
    gl.uniform2f(u.u_viento, tiempo, fuerza); gl.drawArrays(gl.TRIANGLES, 0, hojas.length / 2);
    ({ p, u } = P.ventana); gl.useProgram(p); gl.bindVertexArray(vacio);
    D.ventanas.forEach(([persiana, r, lugar, xa, ya, xb, yb, suba], i) => {
      const k = persiana ? ciclo(i, 9 + 7 * azar(i, 0), 3.2, (x) => tope(x * 1.5 - 0.25)) : ciclo(i, 10 + 12 * azar(i, 0), 1.3, (x) => +(x > 0.5));
      if (k < 0.004) return;
      const m = persiana ? (yb - ya) / (xb - xa || 1) : 0;
      gl.uniform4fv(u.u_caja, r); gl.uniform2fv(u.u_lugar, lugar); gl.uniform2f(u.u_como, k, persiana ? 1.5 : 0.24 * D.metro);
      gl.uniform4f(u.u_filo, persiana ? ya - m * xa : 0, m, persiana ? suba * k : 0, persiana); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
    if (!D.gente.length) return;
    ({ p, u } = P.gente); gl.useProgram(p); gl.bindVertexArray(va); gl.uniform2f(u.u_viento, tiempo, fuerza);
    const estan = D.gente.map((g) => {
      const [s, giro] = andar(g), x = g.x + s * g.mira * Math.cos(g.a), y = g.y + s * g.mira * Math.sin(g.a);
      return { g, s, giro, x, y, lejos: (x - ox) * ex + (y - oy) * ey };
    }).sort((a, b) => b.lejos - a.lejos);
    for (const sombra of [true, false]) for (const { g, s, giro, x, y } of estan) {
      const F_ = formas[g.s], paso = (s / 0.62) * Math.PI, rumbo = g.a + giro, cara = F_.caras[(ox - x) * -Math.sin(rumbo) + (oy - y) * Math.cos(rumbo) > 0 ? 0 : 1];
      gl.uniform4f(u.u_pos, x, y, 0.03 * Math.abs(Math.sin(paso)), g.paso ? 0.25 + 0.75 * Math.abs(Math.cos(paso)) : 1);
      gl.uniform3f(u.u_rumbo, g.a, giro, g.mira); gl.uniform1f(u.u_alto, g.alto);
      if (sombra) {
        gl.uniform4f(u.u_sombra, ...(D.noche ? [0.12, 0.4, 0.84, 0.5] : [0.42, 0.62, 0.7, 0.92]));
        if (Math.abs(Math.cos(rumbo) * D.sol[0] + Math.sin(rumbo) * D.sol[1]) > 0.75 * Math.hypot(D.sol[0], D.sol[1])) { gl.uniform1f(u.u_modo, 3); gl.drawArrays(gl.TRIANGLE_STRIP, raya, 4); continue; }
        for (const modo of x < 0 && D.sol[0] < 0 ? [1, 2] : [1]) { gl.uniform1f(u.u_modo, modo); gl.drawArrays(gl.TRIANGLES, F_.caras[0], F_.n); }
        continue;
      }
      const l = g.luz, q = tope((s + g.ruta[1]) / (g.ruta[0] + g.ruta[1])) * (l.length - 1), i = Math.min(Math.floor(q), l.length - 2), c = l[i].map((a, k) => ((a + (l[i + 1][k] - a) * (q - i)) / 255) * (D.noche || x < 0 ? 1 : 1.07));
      gl.uniform3f(u.u_abajo, c[0], c[1], c[2]); gl.uniform3f(u.u_arriba, c[3], c[4], c[5]); gl.uniform1f(u.u_modo, 0); gl.uniform1f(u.u_canto, D.noche || x < 0 ? 0.88 : 1.28);
      gl.drawArrays(gl.TRIANGLES, F_.i0, F_.base); gl.drawArrays(gl.TRIANGLES, cara, F_.n * 2);
    }
  }

  // ---- reloj: 30 cuadros por segundo, solo a la vista. Si el equipo no llega, menos cuadros y menos nitidez
  let visible = false, muerta = false, medidos = 0, tardo = 0, bien = 0, otraVez = 2, cuando = 0;
  const vida = { cada: ESCALONES[0][0], ult: 0, dibujar(dt, tarda) {
    if (tarda < 220) { tardo += tarda; if (++medidos >= 30) { const v = tardo / medidos / ESCALONES[escalon][0], era = escalon; medidos = tardo = 0; bien = v < 1.25 ? bien + 1 : 0;
      // un tropezón al cargar no lo deja lento para siempre: si después anda holgado, vuelve a subir, dos veces a lo sumo
      if (v > 1.7 && escalon < ESCALONES.length - 1) escalon++; else if (bien > 2 && escalon && otraVez-- > 0) escalon--;
      if (era !== escalon) { bien = 0; vida.cada = ESCALONES[escalon][0]; calzar(); } } }
    reloj += dt; if ((cuando += dt) > 2) { cuando = 0; const r = img.getBoundingClientRect(), l = lienzo.getBoundingClientRect(), n = `${(l.left - r.left).toFixed(1)} ${(l.top - r.top).toFixed(1)}`; if (n !== lugar) calzar(); }   // por si la foto se mudó
    dibujar();
  } };
  function seguir() { if (visible && !document.hidden && !muerta && !aMano) { medidos = tardo = 0; latido.poner(vida); } else latido.sacar(vida); }
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) calzar(); if (visible && !muerta) dibujar(); seguir(); }, { rootMargin: '-1px 0px' });      // apoyada justo en el borde no se ve
  const ro = new ResizeObserver(() => { if (muerta) return; calzar(); dibujar(); });
  const oculta = () => seguir();
  function soltar(conSuavidad = true) {
    if (muerta) return; muerta = true; seguir(); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', oculta);
    lienzo.style.opacity = 0;
    const fin = () => { lienzo.remove(); lienzo.width = lienzo.height = 0; const x = gl.getExtension('WEBGL_lose_context'); if (x && !gl.isContextLost()) x.loseContext(); };
    conSuavidad ? setTimeout(fin, 650) : fin();
  }
  lienzo.addEventListener('webglcontextlost', () => { if (!muerta) { soltar(false); perdida(); } });
  document.addEventListener('visibilitychange', oculta);

  calzar(); dibujar(); img.after(lienzo); ro.observe(img); io.observe(img);
  requestAnimationFrame(() => requestAnimationFrame(() => { lienzo.style.opacity = 1; }));
  return { nombre, lienzo, soltar, poner(t) { reloj = t; calzar(); dibujar(); }, get reloj() { return reloj; }, dibujar };
}

function cuidar(img) {
  let viva = null, turno = 0, cerca = false, fallas = 0;
  function quitar(suave_) { if (viva) { viva.soltar(suave_); vivas.splice(vivas.indexOf(viva), 1); viva = null; } }
  async function poner() {
    const n = ++turno;
    quitar(false);
    if (!cerca || fallas > 2 || quieto.matches || !img.complete || !img.naturalWidth) return;
    try {
      // el teléfono puede quedarse con la placa: se vuelve a armar más tarde
      const otra = await revivir(img, () => { fallas++; quitar(false); setTimeout(() => { if (!viva) poner(); }, 1500); });
      if (!otra) return;
      if (n !== turno) return otra.soltar(false);
      viva = otra; vivas.push(viva);
    } catch (x) { fallas = 9; if (banco) console.warn('foto viva', x); }                    // queda la foto
  }
  img.addEventListener('load', poner);                                                    // al girar el teléfono cambia de foto
  quieto.addEventListener('change', poner);
  const acercar = () => { if (!cerca) { cerca = true; poner(); } };
  if (img.closest('.requisitos')) document.addEventListener('hba:sigue', acercar);         // historia.js: en los últimos pasos se arma con la página quieta
  // se arma con una pantalla de margen; lejos suelta la placa y la memoria
  new IntersectionObserver((es) => { if (es.some((q) => q.isIntersecting)) acercar(); }, { rootMargin: '100% 0px' }).observe(img);
  new IntersectionObserver((es) => { if (!es[es.length - 1].isIntersecting && cerca) { cerca = false; turno++; quitar(false); } }, { rootMargin: '130% 0px' }).observe(img);
}

const empezar = () => document.querySelectorAll('.requisitos__foto img, .entrada__foto img, .salida__foto img').forEach(cuidar);
if ('IntersectionObserver' in window && 'ResizeObserver' in window && 'createImageBitmap' in window) document.readyState === 'complete' ? empezar() : addEventListener('load', () => setTimeout(empezar, 150));
if (banco) window.VIVAS = vivas;
