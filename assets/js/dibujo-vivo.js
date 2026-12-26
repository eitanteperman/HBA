/* La vida de los dibujos en tinta: gente que pasa, árboles con viento, persianas, la puerta, humo y pájaros.
   El plano (taller/plano.py con QUIETO=1) viene sin nada de eso; acá se dibuja encima, en metros del alzado, en un canvas chico por aparición.
   Se engancha solo a cualquier imagen del plano o del portal, esté donde esté y a la escala que esté. Es decorativo. */
(() => {
  const PLANO = { u: -19, z: 32.8, ancho: 38, alto: 34 }, PORTAL = { u: -6.075, z: 8.298, ancho: 10.057, alto: 8.267 }, CUPULA = { u: -2.85, z: 29.6, ancho: 5.7, alto: 7.42 };
  // medidas de taller/vivo.py. Árbol: tronco (tres puntos) y cuatro ramas (medio, punta y tres hijas: punta y mata). Persiana: x, x, arranque, alto del vano, cuánto está baja
  const ARBOLES = [[-7.2,-.03,-6.77,1.33,-6.37,2.68,-5.87,3.16,-5.49,3.68,-5.73,4.61,-5.93,5.08,-4.82,4.4,-4.69,4.88,-5.45,4.39,-5.5,4.87,-6.7,3.21,-6.99,3.81,-7.59,4.56,-7.8,5.03,-6.88,4.75,-6.93,5.23,-6.89,4.39,-6.9,4.83,-6.56,3.34,-6.75,4.02,-7.21,4.79,-7.42,5.26,-6.8,4.96,-6.81,5.48,-7.47,4.69,-7.74,5.13,-5.92,3.23,-5.55,3.83,-5.78,4.78,-5.92,5.28,-5.14,4.33,-4.96,4.64,-4.96,4.6,-4.74,5.11],[-11.61,.09,-11.65,1.67,-11.61,3.23,-11.81,4.03,-11.77,4.85,-12.34,5.79,-12.57,6.4,-11.48,5.87,-11.39,6.48,-11.51,5.79,-11.34,6.34,-11.88,3.87,-12.14,4.58,-13.03,5.19,-13.4,5.67,-12.15,5.48,-12.14,5.94,-12.25,5.66,-12.16,6.26,-11.19,3.75,-10.84,4.38,-10.18,5.22,-10.01,5.8,-10.74,5.45,-10.6,6.04,-10.7,4.9,-10.52,5.28,-11.34,3.97,-11.02,4.73,-10.43,5.62,-10.28,6.18,-10.74,5.62,-10.73,6.07,-11.43,5.74,-11.52,6.35],[-15.53,.2,-15.88,1.57,-16.26,2.93,-16.6,3.4,-16.8,3.92,-16.61,4.87,-16.47,5.35,-17.43,4.64,-17.54,5.13,-16.55,4.61,-16.4,5.09,-15.78,3.45,-15.38,4.06,-14.89,4.83,-14.76,5.31,-15.37,5,-15.33,5.49,-15.14,4.62,-14.97,5.06,-16.21,3.61,-16.12,4.31,-15.84,5.1,-15.71,5.58,-15.95,5.25,-15.87,5.77,-15.43,4.99,-15.17,5.43,-16.76,3.49,-17.18,4.11,-16.91,5.06,-16.71,5.56,-17.86,4.63,-18.13,4.95,-17.67,4.88,-17.84,5.39],[7.48,-.03,7.65,1.45,7.92,2.91,7.72,3.65,7.67,4.42,7.54,5.29,7.51,5.85,7.98,5.37,8.17,5.94,7.3,5.29,7.31,5.81,8.24,3.51,8.47,4.16,8.17,4.72,7.95,5.16,9.01,5.01,9.28,5.44,8.51,5.17,8.59,5.74,8.45,3.41,8.92,4,9.27,4.79,9.36,5.34,9.13,5,9.23,5.55,9.78,4.5,10.14,4.85,7.74,3.6,7.79,4.32,7.84,5.15,7.71,5.67,7.37,5.14,7.03,5.55,7.56,5.25,7.51,5.82],[12.02,.1,12.26,1.66,12.59,3.2,12.73,3.75,12.71,4.35,12.59,5.4,12.53,5.94,13.23,5.17,13.31,5.72,12.16,5.14,11.93,5.69,11.99,3.79,11.49,4.48,11.17,5.32,11.13,5.85,11.36,5.54,11.34,6.09,10.92,5.13,10.61,5.62,12.69,3.95,12.72,4.73,12.65,5.6,12.61,6.13,12.42,5.79,12.27,6.38,12.12,5.48,11.89,5.97,13.08,3.83,13.53,4.53,13.23,5.59,13,6.16,14.46,5.1,14.79,5.45,13.86,5.41,13.97,5.99],[16.33,.22,16.37,1.61,16.32,2.98,16.5,3.67,16.47,4.39,16.96,5.21,17.16,5.75,16.21,5.29,16.13,5.83,16.25,5.2,16.1,5.68,16.54,3.56,16.76,4.18,17.54,4.72,17.87,5.12,16.76,4.98,16.74,5.39,16.86,5.13,16.78,5.65,15.94,3.45,15.63,4.01,15.06,4.75,14.91,5.26,15.54,4.95,15.42,5.46,15.49,4.49,15.33,4.83,16.09,3.62,15.81,4.29,15.3,5.06,15.17,5.54,15.58,5.05,15.58,5.43,16.17,5.17,16.25,5.7]];
  const PERSIANAS = [[-11.92,-11.07,8.78,3.02,],[-9.68,-8.81,8.76,3.02,],[-7.41,-6.53,8.75,3.02,],[-5.12,-4.23,8.73,3.02,],[-11.9,-11.09,12.42,2.72,.4],[-9.66,-8.83,12.43,2.72,.62],[-7.39,-6.55,12.44,2.72,.22],[-5.1,-4.25,12.44,2.72,.62],[4.23,5.12,8.73,3.02,.62],[6.53,7.41,8.75,3.02,.22],[8.81,9.68,8.76,3.02,.22],[11.07,11.92,8.78,3.02,],[4.25,5.1,12.44,2.72,],[6.55,7.39,12.44,2.72,.4],[8.83,9.66,12.43,2.72,.62],[11.09,11.9,12.42,2.72,]];
  const FAROLES = [[-2.332, 0], [2.332, 0]], CHIMENEAS = [[-5.17, 23.45], [8.6, 23.3]];
  const { sin, cos, PI, min, max, abs, hypot, random, floor } = Math, TAU = PI * 2, entre = (x, a, b) => min(b, max(a, x)), azar = (a, b) => a + (b - a) * random(), suave = (t) => t * t * (3 - 2 * t);
  const tinta = (a) => `rgb(29 36 29 / ${a})`;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');

  /* ------------------------------------------------ viento: ráfagas que cruzan la cuadra de izquierda a derecha */
  const viento = (u, t) => .34 + .5 * sin(t * .83 - u * .2) * sin(t * .31 + 1.3) + .3 * sin(t * 1.63 - u * .37 + 2) + .75 * max(0, sin(t * .23 - u * .07)) ** 4;

  /* ------------------------------------------------ hojas: ocho matas ya dibujadas, que después solo se mueven */
  const matas = [], MW = 3.3, MH = 2.5, MK = 72;
  // se preparan de a una, en los ratos libres
  const rato = window.requestIdleCallback || ((f) => setTimeout(f, 60)); let s = 7;
  function follaje() {
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, g = () => (r() + r() + r() + r() - 2) * 1.75;
    const c = document.createElement('canvas'); c.width = MW * MK; c.height = MH * MK; const x = c.getContext('2d'); x.setTransform(MK, 0, 0, MK, c.width / 2, c.height / 2); x.lineJoin = 'round';
    const p = new Path2D(), puntas = [0, 1, 2].map(() => [g() * .36, g() * .2]);
    for (let i = 0; i < 84; i++) { const [a, b] = puntas[i % 3], cx = entre(a + g() * .42, -1.4, 1.4), cy = entre(b + g() * .27, -1, 1), q = .045 + .055 * r(), w = r() * TAU, n = 5; for (let k = 0; k < n; k++) { const e = w + (k / n) * TAU, d = q * (.75 + .5 * r()); p[k ? 'lineTo' : 'moveTo'](cx + cos(e) * d * 1.25, cy + sin(e) * d); } p.closePath(); }
    // la mancha es una sola aunque las hojas se pisen; alrededor queda el borde, como cuando seca la aguada
    x.lineWidth = .11; x.strokeStyle = x.fillStyle = tinta(1); x.stroke(p); x.fill(p); x.globalCompositeOperation = 'destination-out'; const b = document.createElement('canvas'); b.width = c.width; b.height = c.height; const y = b.getContext('2d'); y.setTransform(MK, 0, 0, MK, c.width / 2, c.height / 2); y.lineJoin = 'round'; y.lineWidth = .075; y.stroke(p); y.fill(p);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = .72; x.drawImage(b, 0, 0); matas.push(c); if (matas.length < 8) rato(follaje); else if (quieto.matches) for (const v of vivos) if (v.listo) v.pintar(0);
  }
  function mata(x, m, u, z, giro, esc, K) { const c = cos(giro) * esc, s = sin(giro) * esc; x.setTransform(K.k * c, K.k * s, -K.k * s, K.k * c, (u - K.u) * K.k, (K.z - z) * K.k); const h = matas[m & 7]; if (h) x.drawImage(h, -MW / 2, -MH / 2, MW, MH); }
  const volver = (x, K) => x.setTransform(K.k, 0, 0, K.k, -K.u * K.k, K.z * K.k);
  function tramo(x, a, b, c, d, r0, r1) { const l = hypot(c - a, d - b) || 1, nx = (d - b) / l, ny = -(c - a) / l; x.moveTo(a + nx * r0, b + ny * r0); x.lineTo(c + nx * r1, d + ny * r1); x.lineTo(c - nx * r1, d - ny * r1); x.lineTo(a - nx * r0, b - ny * r0); x.closePath(); }
  function arbol(x, A, i, t, K) {
    const u0 = A[0], v = viento(u0, t), dx = (z) => v * .3 * (max(0, z) / 5) ** 1.8, en = (j, f = 0) => [A[j] + dx(A[j + 1]) + f, -A[j + 1]];
    volver(x, K); x.beginPath(); const a = en(0), b = en(2), c = en(4); tramo(x, ...a, ...b, .17, .125); tramo(x, ...b, ...c, .125, .1); const hojas = [], finas = [];
    for (let r = 0; r < 4; r++) { const j = 6 + r * 16, f = .05 * sin(t * (.9 + r * .13) + i * 2 + r), m = en(j, f * .4), p = en(j + 2, f); tramo(x, ...c, ...m, .085, .07); tramo(x, ...m, ...p, .07, .055);
      for (let h = 0; h < 3; h++) { const q = j + 4 + h * 4, n = i * 12 + r * 3 + h, w = t * (1.25 + (n % 7) * .16) + n * 1.9, g = f * 1.5 + (.045 + .05 * abs(v)) * sin(w), e = en(q, g); finas.push(...p, ...e); hojas.push([n, A[q + 2] + dx(A[q + 3]) + g * 1.4, A[q + 3] + .045 * sin(w * .8 + 1), .05 * v + (.035 + .03 * abs(v)) * sin(w + .7)]); } }
    x.fillStyle = x.strokeStyle = tinta(.2); x.fill(); x.beginPath(); for (let q = 0; q < finas.length; q += 4) { x.moveTo(finas[q], finas[q + 1]); x.lineTo(finas[q + 2], finas[q + 3]); } x.lineWidth = .07; x.lineCap = 'butt'; x.stroke(); x.globalAlpha = .125; for (const [n, u, z, g] of hojas) mata(x, n * 5 + i, u, z, g, n & 1 ? 1 : 1.12, K); x.globalAlpha = 1; volver(x, K);
  }

  /* ------------------------------------------------ figuras: cartulina recortada, con rodillas. El pie apoyado no patina: la zancada sale de lo que avanzó */
  let camino = null; // todo en un solo trazo: primero el borde, después el relleno, y queda una sola silueta
  const poli = (p) => { let s = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; s += p[i] * p[j + 1] - p[j] * p[i + 1]; } const n = p.length / 2; for (let i = 0; i < n; i++) { const k = 2 * (s > 0 ? i : n - 1 - i); camino[i ? 'lineTo' : 'moveTo'](p[k], p[k + 1]); } camino.closePath(); };
  const bola = (a, b, r) => { camino.moveTo(a + r, b); camino.arc(a, b, r, 0, TAU); };
  const hueso = (a, b, c, d, r0, r1) => { const l = hypot(c - a, d - b) || 1, nx = ((d - b) / l), ny = -(c - a) / l; poli([a + nx * r0, b + ny * r0, c + nx * r1, d + ny * r1, c - nx * r1, d - ny * r1, a - nx * r0, b - ny * r0]); bola(a, b, r0); bola(c, d, r1); };
  function pierna(f, hz, m, g0, g1, g2) { // f: fase de 0 a 1; m: largo de la zancada
    const S = m * .6; let px, lev = 0, gi; f -= floor(f);
    if (f < .6) { const q = f / .6; px = S * (.5 - q); gi = q < .15 ? -.3 * (1 - q / .15) : q > .62 ? .75 * ((q - .62) / .38) : 0; } else { const q = (f - .6) / .4; px = S * (suave(q) - .5); lev = .1 * sin(PI * q); gi = .75 - 1.05 * suave(q); }
    const tx = px + (gi > 0 ? .02 * gi : 0), tz = .085 + lev + (gi > 0 ? gi * .13 : 0), L = .452, d = min(hypot(tx, hz - tz), 2 * L - .004), ang = Math.atan2(tx, hz - tz), do_ = Math.acos(d / (2 * L)), kx = L * sin(ang + do_), kz = hz - L * cos(ang + do_), ex = d * sin(ang), ez = hz - d * cos(ang);
    hueso(0, -hz, kx, -kz, g0, g1); hueso(kx, -kz, ex, -ez, g1, g2); const c = cos(gi), s = sin(gi), P = (a, b) => [ex + a * c + b * s, -(ez - a * s + b * c)]; poli([...P(-.075, -.08), ...P(.19, -.08), ...P(.185, -.035), ...P(.05, .03), ...P(-.05, .04)]); return kx;
  }
  function brazo(hz, a, codo, r) { const cx = .28 * sin(a), cz = hz - .28 * cos(a), mx = cx + .27 * sin(a + codo), mz = cz - .27 * cos(a + codo); hueso(0, -hz, cx, -cz, r + .012, r); hueso(cx, -cz, mx, -mz, r, r * .72); return [mx, mz]; }
  function cuerpo(tipo, d) { // d: metros caminados; mira a la derecha
    const m = tipo === 'dama' ? 1.06 : tipo === 'chico' ? 1.1 : 1.16, f = d / m, hz = .945 + .02 * cos(2 * TAU * (f - .3)), sw = cos(TAU * f), dama = tipo === 'dama', y = -(hz - .945), lean = .015; let mano;
    brazo(1.385 - y, -.1 - .42 * sw, .22, dama ? .036 : .047);
    const k1 = pierna(f, hz, m, dama ? .065 : .088, dama ? .05 : .062, dama ? .032 : .047), k2 = pierna(f + .5, hz, m, dama ? .065 : .088, dama ? .05 : .062, dama ? .032 : .047);
    if (dama) { const a = min(k1, k2) * .92 - .085, b = max(k1, k2) * .92 + .085; poli([-.13, y - 1.36, -.1, y - 1.06, -.15, y - .88, a - .02, y - .47, b + .02, y - .47, .15, y - .88, .095, y - 1.06, .125, y - 1.36, .05, y - 1.45, -.05, y - 1.45]); bola(-.095, y - 1.6, .062); }
    else poli([-.17, y - 1.38, -.155, y - 1.1, -.165, y - .76, .15, y - .76, .15, y - 1.1, .165, y - 1.36, .07, y - 1.475, -.07, y - 1.475]);
    poli([-.05, y - 1.42, .05, y - 1.42, .045, y - 1.56, -.045, y - 1.56]); camino.moveTo(lean + .098, y - 1.655); camino.ellipse(lean, y - 1.655, .098, .122, 0, 0, TAU);
    if (tipo === 'sombrero') { poli([-.19, y - 1.71, .2, y - 1.71, .2, y - 1.735, -.19, y - 1.735]); poli([-.1, y - 1.73, .115, y - 1.73, .095, y - 1.84, -.085, y - 1.84]); }
    mano = brazo(1.385 - y, -.02 + .42 * sw * (tipo === 'valija' || tipo === 'perro' ? .35 : 1), tipo === 'perro' ? .7 : .28, dama ? .036 : .047);
    if (tipo === 'valija') poli([mano[0] - .19, -mano[1] + .05, mano[0] + .2, -mano[1] + .05, mano[0] + .2, -mano[1] + .33, mano[0] - .19, -mano[1] + .33]); if (dama) poli([-.24, y - .98, -.06, y - .98, -.05, y - .78, -.25, y - .78]);
    return mano;
  }
  function perro(d, t) { const f = d / .52, b = .012 * sin(TAU * 2 * f), P = (x, z, q) => { const a = .52 * sin(TAU * (f + q)), l = max(0, cos(TAU * (f + q))) * .05; hueso(x, -.27, x + .13 * sin(a) + .02, -.15, .042, .03); hueso(x + .13 * sin(a) + .02, -.15, x + .24 * sin(a), -.02 - l, .03, .024); };
    P(-.2, 0, 0); P(.17, 0, .5); P(-.17, 0, .55); P(.2, 0, .05); hueso(-.2, -.35 - b, .19, -.37 - b, .085, .1); hueso(.2, -.4 - b, .32, -.55 - b, .07, .06); bola(.35, -.58 - b, .078); hueso(.36, -.57 - b, .47, -.54 - b, .05, .034); poli([.27, -.6 - b, .32, -.72 - b, .37, -.62 - b]); const c = .5 * sin(t * 9); hueso(-.26, -.4 - b, -.42 - .03 * c, -.55 - .05 * c, .032, .018); }
  function figura(x, tipo, u, z, dir, alto, d, t, K, alfa = 1) {
    const e = alto / 1.777; x.save(); x.translate(u, -z); x.scale(dir * e, e); camino = new Path2D(); const mano = cuerpo(tipo, d / e);
    x.globalAlpha = alfa; x.lineJoin = 'round'; x.strokeStyle = tinta(.94); x.fillStyle = '#fff'; const pluma = max(.036, 1 / K.k) / e; x.lineWidth = pluma * 1.6; x.stroke(camino); x.fill(camino);
    if (tipo === 'perro') { x.lineWidth = max(.018, .7 / K.k); x.beginPath(); x.moveTo(mano[0], -mano[1]); x.quadraticCurveTo(.62, -.62, 1.02, -.56); x.stroke(); x.translate(.78, 0); camino = new Path2D(); perro(d / e, t); x.lineWidth = pluma * 1.5; x.stroke(camino); x.fill(camino); }
    x.restore();
  }
  // la vereda se ve apenas más alta hacia los costados, donde el edificio se aleja
  const vereda = (u) => max(.035, 11.4 * (abs(u) - 7.14) / 420);
  const ELENCO = [['valija'], ['dama'], ['perro'], ['sombrero'], ['saco'], ['dama', 'saco'], ['dama', 'chico'], ['sombrero', 'dama'], ['saco'], ['dama']];
  const ALTOS = { valija: 1.78, saco: 1.8, sombrero: 1.77, perro: 1.76, dama: 1.68, chico: 1.22 };

  /* ------------------------------------------------ una aparición del edificio */
  const vivos = [];
  function montar(img, lamina) {
    const marco = img.closest('picture') || (img.src ? img.parentElement : img), lienzo = document.createElement('canvas'), x = lienzo.getContext('2d'); lienzo.setAttribute('aria-hidden', 'true');
    lienzo.style.cssText = 'position:absolute;left:0;top:0;margin:0;max-width:none;transform-origin:0 0;pointer-events:none;opacity:0;transition:opacity .8s';
    // la imagen y su vida se mezclan juntas con el papel: así una figura tapa lo que tiene atrás
    const e = getComputedStyle(img); if (e.mixBlendMode !== 'normal') { marco.style.mixBlendMode = e.mixBlendMode; img.style.mixBlendMode = 'normal'; }
    if (e.filter !== 'none') lienzo.style.filter = e.filter;
    marco.append(lienzo);
    let corte = img.parentElement; while (corte && corte !== document.body && getComputedStyle(corte).overflowX === 'visible') corte = corte.parentElement; if (corte === document.body) corte = null;
    const camara = !!img.closest('.lamina'), K = { k: 0, u: 0, z: 0, u1: 0, z0: 0 }, portal = lamina === PORTAL;
    const V = { img, camara, visible: false, listo: false, t: azar(0, 400), cuadro: 0, medir, pintar, gente: [] };

    function medir() {
      const r = img.getBoundingClientRect(), p = lienzo.offsetParent; if (!p || !r.width) return false;
      const q = p.getBoundingClientRect(), esc = q.width / p.offsetWidth || 1, c = corte ? corte.getBoundingClientRect() : r;
      let a = c.left, b = c.top, w = c.width, h = c.height; if (!camara) { a = max(r.left, c.left); b = max(r.top, c.top); w = (min(r.right, c.right) - a) / esc; h = (min(r.bottom, c.bottom) - b) / esc; } if (w < 4 || h < 4) return false;
      const m = r.width / lamina.ancho, s = camara ? 1 : esc; let d = min(devicePixelRatio || 1, 2.5); d = min(d, Math.sqrt(2.4e6 / (w * h))); const pw = Math.round(w * d), ph = Math.round(h * d);
      if (lienzo.width !== pw || lienzo.height !== ph) { lienzo.width = pw; lienzo.height = ph; lienzo.style.width = w + 'px'; lienzo.style.height = h + 'px'; }
      lienzo.style.transform = `translate(${((a - q.left) / esc - p.clientLeft).toFixed(3)}px,${((b - q.top) / esc - p.clientTop).toFixed(3)}px)` + (camara ? ` scale(${(1 / esc).toFixed(5)})` : '');
      K.k = (m / s) * d; K.u = lamina.u + (a - r.left) / m; K.z = lamina.z - (b - r.top) / m; K.u1 = K.u + pw / K.k; K.z0 = K.z - ph / K.k; return true;
    }

    /* ---------------- la gente entra por un costado, cruza y sale por el otro; cada tanto alguien usa la puerta */
    const U0 = max(lamina.u, -17.6), U1 = min(lamina.u + lamina.ancho, 17.6), ancho = () => { const a = camara ? U0 : max(U0, K.u), b = camara ? U1 : min(U1, K.u1); return portal ? [a - .2, b - .6] : [a - .9, b + .9]; };
    const lugares = portal ? 3 : 5; let ultimo = -1;
    function llega(i, repartido) { let n, vez = 0; const otros = V.gente.flatMap((g) => g.quienes); do n = floor(random() * ELENCO.length); while (vez++ < 12 && (n === ultimo || ELENCO[n].some((q) => otros.includes(q)))); ultimo = n; const [a, b] = ancho(), dir = i % 2 ? 1 : -1, g = { quienes: ELENCO[n], dir, v: azar(.95, 1.28), d: azar(0, 9), espera: repartido ? 0 : azar(.5, portal ? 3.5 : 6), carril: i * .02 }; if (g.quienes.includes('chico')) g.v = .92; g.u = repartido ? a + (b - a) * entre((i + azar(.25, .75)) / lugares, .04, .96) : dir > 0 ? a : b; return g; }
    function gente(dt) {
      if (!V.gente.length) for (let i = 0; i < lugares; i++) V.gente.push(llega(i, true)); const [a, b] = ancho();
      V.gente.forEach((g, i) => { if (g.espera > 0) { g.espera -= dt; return; } g.u += g.dir * g.v * dt; g.d += g.v * dt; if ((g.dir > 0 && g.u > b + 1) || (g.dir < 0 && g.u < a - 1)) V.gente[i] = llega(i); });
      for (const g of V.gente) { if (g.espera > 0) continue; g.quienes.forEach((q, j) => { const u = g.u - j * .62 * g.dir; if (u < K.u - 1.6 || u > K.u1 + 1.6) return; const alfa = portal ? 1 : entre((17.7 - abs(u)) / 1.1, 0, 1); if (alfa > 0) figura(x, q, u, vereda(u) + g.carril, g.dir, ALTOS[q], g.d + j * .53, V.t, K, alfa); }); }
    }

    /* ---------------- puerta: la hoja es un recorte del propio dibujo, que se angosta al girar */
    const P = { a: .012, b: .985, z0: .235, z1: 2.79 }; let copia = null, copiaK = 0; const recorte = () => { if (copiaK !== K.k) { copiaK = K.k; copia = document.createElement('canvas'); copia.width = max(1, (P.b - P.a) * K.k); copia.height = max(1, (P.z1 - P.z0) * K.k); copia.getContext('2d').drawImage(img, (lamina.u - P.a) * K.k, (P.z1 - lamina.z) * K.k, lamina.ancho * K.k, lamina.alto * K.k); } return copia; };
    let puerta = { t: 0, sigue: azar(3, 9), hoja: 1 };
    function hoja(dt) {
      if (K.z0 > 3 || K.u > 1 || K.u1 < -1) return; puerta.sigue -= dt; if (puerta.sigue > 0 && !puerta.quien) return;
      if (!puerta.quien) puerta = { quien: ELENCO[floor(random() * ELENCO.length)][0].replace('perro', 'saco'), entra: random() < .5, t: 0, sigue: 0, dir: random() < .5 ? 1 : -1 };
      puerta.t += dt; const T = 5.4, q = puerta.t / T; if (q >= 1) { puerta = { sigue: azar(9, 20) }; return; }
      const ab = suave(entre(q / .24, 0, 1)) * (1 - suave(entre((q - .7) / .28, 0, 1))), c = cos(ab * 1.3);
      x.fillStyle = '#fff'; x.fillRect(P.a, -P.z1, P.b - P.a, P.z1 - P.z0); x.fillStyle = tinta(.5); x.fillRect(P.a, -P.z1, P.b - P.a, P.z1 - P.z0);
      const s = entre((q - .2) / .52, 0, 1), e = puerta.entra ? s : 1 - s; // e: 0 en el umbral, 1 adentro
      if (s > 0 && s < 1) { x.save(); x.beginPath(); x.rect(P.a, -P.z1, P.b - P.a, P.z1 - P.z0); x.clip(); figura(x, puerta.quien, .1 + .32 * suave(e), .245, puerta.entra ? 1 : -1, ALTOS[puerta.quien] * (1 - .05 * e), e * 1.1 + 3, V.t, K); x.fillStyle = tinta(.62 * suave(entre(e * 1.5 - .4, 0, 1))); x.fillRect(P.a, -P.z1, P.b - P.a, P.z1 - P.z0); x.restore(); }
      const w = (P.b - P.a) * c; x.fillStyle = '#fff'; x.fillRect(P.b - w, -P.z1, w, P.z1 - P.z0); x.drawImage(recorte(), P.b - w, -P.z1, w, P.z1 - P.z0);
      x.fillStyle = tinta(.25 * ab); x.fillRect(P.b - w, -P.z1, w, P.z1 - P.z0); x.lineWidth = max(.03, .8 / K.k); x.strokeStyle = tinta(.9); x.strokeRect(P.b - w, -P.z1, w, P.z1 - P.z0);
    }

    /* ---------------- persianas: siempre hay alguien subiendo o bajando una */
    const pers = PERSIANAS.map((p) => ({ x0: p[0], x1: p[1], z: p[2], h: p[3], c: p[4], va: p[4], de: p[4], q: 1, dura: 1 })); let otra = .4;
    function persianas(dt) {
      if (K.z < 6 || K.z0 > 12.4) return; const a = pers.filter((p) => p.x1 > K.u && p.x0 < K.u1 && p.z - .5 < K.z && p.z - p.h * .3 > K.z0);
      if ((otra -= dt) < 0 && a.length) { const p = a[floor(random() * a.length)]; if (p.q >= 1) { p.de = p.c; const meta = [0, .16, .3, .45, .62]; do p.va = meta[floor(random() * 5)]; while (abs(p.va - p.de) < .14); p.q = 0; p.dura = 1.2 + abs(p.va - p.de) * azar(5, 8); } otra = azar(1.1, 4.2); }
      for (const p of a) { if (p.q < 1) { p.q = min(1, p.q + dt / p.dura); p.c = p.de + (p.va - p.de) * entre(p.q - .035 * sin(p.q * PI * 6), 0, 1); } // con la mano en la cinta: a tironcitos
        const h = p.h * p.c, w = p.x1 - p.x0; if (h < .03) continue; x.fillStyle = '#fff'; x.fillRect(p.x0, -p.z, w, h); x.fillStyle = tinta(p.x0 > 0 ? .27 : .15); x.fillRect(p.x0, -p.z, w, h);
        x.beginPath(); const y1 = -p.z + h, paso = K.k > 26 ? .085 : .17; for (let y = y1 - paso; y > -p.z + .02; y -= paso) { x.moveTo(p.x0, y); x.lineTo(p.x1, y); } x.strokeStyle = tinta(.42); x.lineWidth = max(.016, .55 / K.k); x.stroke();
        x.beginPath(); x.moveTo(p.x0, y1); x.lineTo(p.x1, y1); x.strokeStyle = tinta(.95); x.lineWidth = max(.04, .9 / K.k); x.stroke(); }
    }

    /* ---------------- arriba: hilos de humo en dos chimeneas y palomas que dan vueltas a la cúpula */
    function humo() {
      if (K.z < 24) return; const t = V.t; x.lineCap = 'round';
      CHIMENEAS.forEach(([u, z], c) => { const vivo = .62 + .38 * sin(t * .11 + c * 2.4), v = .55 + .4 * viento(u, t * .6); for (let h = 0; h < 3; h++) { const N = 22, pt = (i) => { const s = i / N, l = s * (3.6 + .7 * h); return [u + (h - 1) * .05 + v * 1.7 * s ** 1.7 + (.05 + .42 * s) * sin(s * 7.5 - t * 1.15 + h * 1.3 + c * 2) * s ** .6 + (h - 1) * .22 * s, -(z + l)]; };
        for (let b = 0; b < 5; b++) { x.beginPath(); for (let i = floor(b * N / 5); i <= floor((b + 1) * N / 5); i++) x[i === floor(b * N / 5) ? 'moveTo' : 'lineTo'](...pt(i)); x.strokeStyle = tinta(((.55 - .1 * b) * vivo * (h === 1 ? 1 : .7)).toFixed(3)); x.lineWidth = max(.035 + .012 * b, .85 / K.k); x.stroke(); } } });
    }
    const palomas = Array.from({ length: 6 }, (_, i) => ({ f: i * .17 + azar(0, .09), r: azar(-.5, .6), z: azar(-.55, .6), a: azar(0, 6), v: azar(7.5, 9.5) })), cerca = lamina === CUPULA;
    const cupula = (z) => z > 29.5 ? 0 : z > 28 ? .2 : z > 26.1 ? .8 : z > 22 ? 2.5 * Math.sqrt(1 - ((z - 22) / 4.8) ** 2) : 3;
    function pajaros() {
      if (K.z < 25) return; const t = V.t; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = tinta(.85);
      for (const p of palomas) { const w = t * .36 + .5 * sin(t * .09) - p.f, R = cerca ? 2.05 : 4.6 + 1.5 * sin(t * .071), u = (R + p.r) * cos(w) + .8 * sin(t * .13), z = (cerca ? 26.7 + p.z : min(29.7, K.z - 1.7) + p.z * .8) + (cerca ? 1.15 : .8) * sin(w * 1.7 + t * .05) + .1 * sin(t * 2 + p.a); if (sin(w) > 0 && abs(u) < cupula(z)) continue;
        const plane = sin(t * .7 + p.a) > .45, ala = plane ? .16 + .05 * sin(t * 2 + p.a) : .1 + .75 * sin(t * p.v + p.a), giro = -sin(w), lado = .55 + .45 * abs(sin(w)), l = max(.34, 3.4 / K.k) * (1 + .12 * sin(w)); // de frente se abre, de costado se angosta
        x.lineWidth = max(.05, 1.05 / K.k); x.beginPath(); x.moveTo(u - l * lado, -z - l * ala); x.quadraticCurveTo(u - l * .4 * lado, -z - l * (.12 + ala * .55), u, -z); x.quadraticCurveTo(u + l * .4 * lado, -z - l * (.12 + ala * .55), u + l * lado, -z - l * ala); x.stroke(); x.beginPath(); x.moveTo(u - giro * l * .22, -z + l * .02); x.lineTo(u + giro * l * .24, -z - l * .03); x.lineWidth = max(.085, 1.6 / K.k); x.stroke(); }
    }

    /* ---------------- el portal, de cerca: luz en los faroles y una rama del plátano que entra por arriba */
    function detalles() {
      const t = V.t; for (const [u, f] of [[-2.33, 0], [2.33, 3.7]]) { const b = .2 + .1 * sin(t * 1.9 + f) * sin(t * .83 + f) + .05 * sin(t * 7.3 + f); x.fillStyle = `rgb(236 173 82 / ${max(0, b).toFixed(3)})`; x.beginPath(); x.moveTo(u - .2, -3.62); x.lineTo(u + .2, -3.62); x.lineTo(u + .1, -3.2); x.lineTo(u - .1, -3.2); x.closePath(); x.fill(); }
      const v = viento(-5, t), dx = (s) => v * .2 * s * s, r = [[-6.3, 6.35], [-5.3, 6.3], [-4.35, 6.45], [-3.6, 6.35]], p = r.map(([a, z], i) => [a + dx(i / 3) * .5, -(z + dx(i / 3) * .35 + .03 * sin(t * 1.1 + i))]); x.beginPath(); for (let i = 0; i < 3; i++) tramo(x, ...p[i], ...p[i + 1], .1 - .026 * i, .074 - .026 * i); tramo(x, ...p[1], p[1][0] + .8, p[1][1] + .6, .045, .02); tramo(x, ...p[2], p[2][0] + .5, p[2][1] - .55, .035, .02); x.fillStyle = tinta(.2); x.fill(); x.globalAlpha = .125;
      [[-5.9, 6.75], [-5.3, 6.55], [-5.5, 6], [-4.7, 6.75], [-4.5, 5.85], [-4.1, 6.6], [-3.75, 6.95], [-3.5, 6.25], [-5.95, 5.75], [-4.95, 6.2]].forEach(([a, z], i) => { const s = (a + 6.4) / 3, w = t * (1.2 + (i % 5) * .21) + i * 1.7; mata(x, i * 3 + 1, a + dx(s) * .6 + .05 * sin(w), z + dx(s) * .35 + .055 * sin(w * .8 + 1), .06 * v + .06 * sin(w + .6), 1.05, K); }); x.globalAlpha = 1; volver(x, K);
    }

    function pintar(dt) {
      if (!K.k || camara || V.cuadro++ % 45 === 0) if (!medir()) return; V.t += dt; if (camara) x.restore(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, lienzo.width, lienzo.height); volver(x, K); if (camara) { x.save(); x.beginPath(); x.rect(lamina.u, -lamina.z, lamina.ancho, lamina.alto); x.clip(); } // el lienzo de la guía es más grande que el dibujo
      if (cerca) { pajaros(); return; } if (!portal) { humo(); pajaros(); persianas(dt); } hoja(dt);
      if (K.z0 < 2) { gente(dt); x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; for (const [u] of FAROLES) { x.beginPath(); x.moveTo(u - .22, 0); for (const [r, z] of FAROL) x.lineTo(u - r, -z); for (const [r, z] of [...FAROL].reverse()) x.lineTo(u + r, -z); x.closePath(); x.fill(); } x.globalCompositeOperation = 'source-over'; } // los faroles van delante de la gente
      if (portal) detalles(); else if (K.z0 < 7) ARBOLES.forEach((A, i) => { if (A[0] + 4.4 > K.u && A[0] - 4 < K.u1) arbol(x, A, i, V.t, K); });
    }
    const mostrar = () => { V.listo = true; lienzo.style.opacity = 1; if (quieto.matches) pintar(0); andar(); }; if (!img.src || (img.complete && img.naturalWidth)) mostrar(); else img.addEventListener('load', mostrar, { once: true });
    new ResizeObserver(() => { K.k = 0; if (quieto.matches && V.listo) pintar(0); }).observe(img); const foco = camara ? corte : img; foco.vivo = V; mira.observe(foco); vivos.push(V);
  }
  const FAROL = [[.21, 0], [.21, .1], [.15, .16], [.15, .4], [.18, .5], [.1, .6], [.07, .75], [.065, 3], [.1, 3.05], [.1, 3.2], [.15, 3.25], [.24, 3.6], [.24, 3.68], [.1, 3.85], [.03, 3.98]];

  /* ------------------------------------------------ un solo reloj para todas: 30 cuadros por segundo, y nada si no se ve */
  let andando = 0, antes = 0;
  const mira = new IntersectionObserver((es) => { for (const e of es) if (e.target.vivo) e.target.vivo.visible = e.isIntersecting; andar(); }, { rootMargin: '60px' });
  const hay = () => !document.hidden && !quieto.matches && vivos.some((v) => v.visible && v.listo);
  function andar() { if (!andando && hay()) { antes = performance.now(); andando = requestAnimationFrame(cuadro); } }
  function cuadro(ahora) { if (!hay()) { andando = 0; return; } andando = requestAnimationFrame(cuadro); const d = ahora - antes; if (d < 30) return; antes = ahora; for (const v of vivos) if (v.visible && v.listo) v.pintar(min(.1, d / 1000)); }
  document.addEventListener('visibilitychange', andar); quieto.addEventListener('change', () => { andar(); for (const v of vivos) if (v.listo) v.pintar(0); });

  // quieto y todo, en la guía la lámina sigue a la lectura: se vuelve a dibujar donde haya quedado
  addEventListener('scroll', () => { if (quieto.matches) requestAnimationFrame(() => requestAnimationFrame(() => { for (const v of vivos) if (v.camara && v.visible && v.listo) v.pintar(0); })); }, { passive: true });

  function empezar() {
    for (const i of document.querySelectorAll('img[src*="/plano-"]')) montar(i, PLANO); for (const i of document.querySelectorAll('img[src*="/portal."]')) montar(i, PORTAL);
    // en la escritura, la cúpula del membrete es un fondo de CSS: el lienzo va en su mismo recuadro
    const h = document.querySelector('.legales .documento h2'); if (h) { const m = document.createElement('span'); m.className = 'membrete'; h.append(m); montar(m, CUPULA); }
  }
  empezar(); if (vivos.length) rato(follaje);
})();
