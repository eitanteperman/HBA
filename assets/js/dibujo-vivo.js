/* La vida de los dibujos en tinta: gente que pasa, árboles con viento, persianas, la puerta, humo, pájaros y, en el de noche, ventanas que se prenden.
   El plano (taller/plano.py con QUIETO=1) viene sin nada de eso; acá se le pone encima, en metros del alzado.
   Se engancha solo a cualquier imagen del plano o del portal, esté donde esté y a la escala que esté. Es decorativo.
   Para que en el teléfono no pese, nada se mezcla ni se filtra en vivo (los archivos ya son tinta sobre transparente) y hay dos clases de movimiento:
   el viento son recortes chicos que mueve solo el compositor, sin pasar por este código, y sigue aunque la página esté ocupada;
   la gente, el humo y lo demás se dibujan en franjas del alto justo, y esperan cuando el dedo pasa rápido. */
(() => {
  const PLANO = { u: -19, z: 32.8, ancho: 38, alto: 34 }, PORTAL = { u: -6.075, z: 8.298, ancho: 10.057, alto: 8.267 }, CUPULA = { u: -2.85, z: 29.6, ancho: 5.7, alto: 7.42 };
  // medidas de taller/vivo.py. Árbol: tronco (tres puntos) y cuatro ramas (medio, punta y tres hijas: punta y mata). Persiana: x, x, arranque, alto del vano, cuánto está baja
  const ARBOLES = [[-7.2,-.03,-6.77,1.33,-6.37,2.68,-5.87,3.16,-5.49,3.68,-5.73,4.61,-5.93,5.08,-4.82,4.4,-4.69,4.88,-5.45,4.39,-5.5,4.87,-6.7,3.21,-6.99,3.81,-7.59,4.56,-7.8,5.03,-6.88,4.75,-6.93,5.23,-6.89,4.39,-6.9,4.83,-6.56,3.34,-6.75,4.02,-7.21,4.79,-7.42,5.26,-6.8,4.96,-6.81,5.48,-7.47,4.69,-7.74,5.13,-5.92,3.23,-5.55,3.83,-5.78,4.78,-5.92,5.28,-5.14,4.33,-4.96,4.64,-4.96,4.6,-4.74,5.11],[-11.61,.09,-11.65,1.67,-11.61,3.23,-11.81,4.03,-11.77,4.85,-12.34,5.79,-12.57,6.4,-11.48,5.87,-11.39,6.48,-11.51,5.79,-11.34,6.34,-11.88,3.87,-12.14,4.58,-13.03,5.19,-13.4,5.67,-12.15,5.48,-12.14,5.94,-12.25,5.66,-12.16,6.26,-11.19,3.75,-10.84,4.38,-10.18,5.22,-10.01,5.8,-10.74,5.45,-10.6,6.04,-10.7,4.9,-10.52,5.28,-11.34,3.97,-11.02,4.73,-10.43,5.62,-10.28,6.18,-10.74,5.62,-10.73,6.07,-11.43,5.74,-11.52,6.35],[-15.53,.2,-15.88,1.57,-16.26,2.93,-16.6,3.4,-16.8,3.92,-16.61,4.87,-16.47,5.35,-17.43,4.64,-17.54,5.13,-16.55,4.61,-16.4,5.09,-15.78,3.45,-15.38,4.06,-14.89,4.83,-14.76,5.31,-15.37,5,-15.33,5.49,-15.14,4.62,-14.97,5.06,-16.21,3.61,-16.12,4.31,-15.84,5.1,-15.71,5.58,-15.95,5.25,-15.87,5.77,-15.43,4.99,-15.17,5.43,-16.76,3.49,-17.18,4.11,-16.91,5.06,-16.71,5.56,-17.86,4.63,-18.13,4.95,-17.67,4.88,-17.84,5.39],[7.48,-.03,7.65,1.45,7.92,2.91,7.72,3.65,7.67,4.42,7.54,5.29,7.51,5.85,7.98,5.37,8.17,5.94,7.3,5.29,7.31,5.81,8.24,3.51,8.47,4.16,8.17,4.72,7.95,5.16,9.01,5.01,9.28,5.44,8.51,5.17,8.59,5.74,8.45,3.41,8.92,4,9.27,4.79,9.36,5.34,9.13,5,9.23,5.55,9.78,4.5,10.14,4.85,7.74,3.6,7.79,4.32,7.84,5.15,7.71,5.67,7.37,5.14,7.03,5.55,7.56,5.25,7.51,5.82],[12.02,.1,12.26,1.66,12.59,3.2,12.73,3.75,12.71,4.35,12.59,5.4,12.53,5.94,13.23,5.17,13.31,5.72,12.16,5.14,11.93,5.69,11.99,3.79,11.49,4.48,11.17,5.32,11.13,5.85,11.36,5.54,11.34,6.09,10.92,5.13,10.61,5.62,12.69,3.95,12.72,4.73,12.65,5.6,12.61,6.13,12.42,5.79,12.27,6.38,12.12,5.48,11.89,5.97,13.08,3.83,13.53,4.53,13.23,5.59,13,6.16,14.46,5.1,14.79,5.45,13.86,5.41,13.97,5.99],[16.33,.22,16.37,1.61,16.32,2.98,16.5,3.67,16.47,4.39,16.96,5.21,17.16,5.75,16.21,5.29,16.13,5.83,16.25,5.2,16.1,5.68,16.54,3.56,16.76,4.18,17.54,4.72,17.87,5.12,16.76,4.98,16.74,5.39,16.86,5.13,16.78,5.65,15.94,3.45,15.63,4.01,15.06,4.75,14.91,5.26,15.54,4.95,15.42,5.46,15.49,4.49,15.33,4.83,16.09,3.62,15.81,4.29,15.3,5.06,15.17,5.54,15.58,5.05,15.58,5.43,16.17,5.17,16.25,5.7]];
  const PERSIANAS = [[-11.92,-11.07,8.78,3.02,],[-9.68,-8.81,8.76,3.02,],[-7.41,-6.53,8.75,3.02,],[-5.12,-4.23,8.73,3.02,],[-11.9,-11.09,12.42,2.72,.4],[-9.66,-8.83,12.43,2.72,.62],[-7.39,-6.55,12.44,2.72,.22],[-5.1,-4.25,12.44,2.72,.62],[4.23,5.12,8.73,3.02,.62],[6.53,7.41,8.75,3.02,.22],[8.81,9.68,8.76,3.02,.22],[11.07,11.92,8.78,3.02,],[4.25,5.1,12.44,2.72,],[6.55,7.39,12.44,2.72,.4],[8.83,9.66,12.43,2.72,.62],[11.09,11.9,12.42,2.72,]];
  const FAROLES = [-2.332, 2.332], CHIMENEAS = [[-5.17, 23.45], [8.6, 23.3]];
  // ventanas del dibujo de noche, de abajo a arriba: medio ancho, antepecho y dintel; en los costados, los ejes son los mismos en todos los pisos
  const EJES = [4.73, 7.03, 9.3, 11.55], PISOS = [[.47, 5.78, 8.72], [.455, 9.76, 12.4], [.43, 13.44, 15.78], [.265, 19.1, 20.27]], OCHAVA = [[.79, 5.72, 7.95], [.74, 9.74, 12.2], [.69, 13.46, 15.88], [.49, 19.43, 20.82]];
  const { sin, cos, PI, min, max, abs, hypot, random, floor, round, ceil } = Math, TAU = PI * 2, entre = (x, a, b) => min(b, max(a, x)), azar = (a, b) => a + (b - a) * random(), suave = (t) => t * t * (3 - 2 * t);
  const quieto = matchMedia('(prefers-reduced-motion: reduce)'), nuevo = document.createElement.bind(document);
  // la tinta del día y la de la noche, y el papel que tapa lo que queda detrás de una figura
  const DIA = '28 34 27', NOCHE = '228 218 205'; let color = DIA, papel = '#f5f2ed'; const tinta = (a) => `rgb(${color} / ${a})`;

  /* ------------------------------------------------ un reloj por página, compartido con foto-viva.js: todos dibujan en el mismo cuadro, unas 30 veces por segundo, y hay pausa mientras el dedo pasa rápido */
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

  /* ------------------------------------------------ lo que hay que preparar se hace de a poco, en los ratos libres */
  const cola = []; let trabajando = false; const rato = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 250 }) : (f) => setTimeout(f, 12);
  function faena(f) { cola.push(f); if (!trabajando) { trabajando = true; rato(seguir); } }
  function seguir() { const t = performance.now(); do cola.shift()(); while (cola.length && performance.now() - t < 4); if (cola.length) rato(seguir); else trabajando = false; }

  /* ------------------------------------------------ viento: ráfagas que cruzan la cuadra de izquierda a derecha. Da la vuelta entera cada 36 segundos, para que el lazo no se note */
  const LAZO = 36, W = TAU / LAZO, viento = (u, t) => .34 + .5 * sin(5 * W * t - u * .2) * sin(2 * W * t + 1.3) + .3 * sin(9 * W * t - u * .37 + 2) + .75 * max(0, sin(2 * W * t - u * .07)) ** 4;
  const vuelta = (f) => round(f / W) * W, PASOS = 96;
  function mover(el, f, t0) { if (quieto.matches || !el.animate) { Object.assign(el.style, f(0)); return null; } const k = []; for (let i = 0; i <= PASOS; i++) k.push(f(i / PASOS * LAZO)); const a = el.animate(k, { duration: LAZO * 1000, iterations: Infinity }); a.pause(); a.currentTime = t0; return a; }

  /* ------------------------------------------------ hojas: ocho matas, en metros; se pintan a la medida justa de cada dibujo */
  const MW = 3.3, MH = 2.5, trazos = []; let s = 7;
  function trazo(n) {
    while (trazos.length <= n) {
      const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, g = () => (r() + r() + r() + r() - 2) * 1.75, p = new Path2D(), puntas = [0, 1, 2].map(() => [g() * .36, g() * .2]);
      for (let i = 0; i < 84; i++) { const [a, b] = puntas[i % 3], cx = entre(a + g() * .42, -1.4, 1.4), cy = entre(b + g() * .27, -1, 1), q = .045 + .055 * r(), w = r() * TAU, n = 5; for (let k = 0; k < n; k++) { const e = w + (k / n) * TAU, d = q * (.75 + .5 * r()); p[k ? 'lineTo' : 'moveTo'](cx + cos(e) * d * 1.25, cy + sin(e) * d); } p.closePath(); }
      trazos.push(p);
    } return trazos[n];
  }
  // la mancha es una sola aunque las hojas se pisen; alrededor queda el borde, como cuando seca la aguada
  function mata(n, k) {
    const hoja = (borde) => { const c = nuevo('canvas'); c.width = ceil(MW * k); c.height = ceil(MH * k); const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, c.width / 2, c.height / 2); x.lineJoin = 'round'; x.lineWidth = borde; x.strokeStyle = x.fillStyle = tinta(1); x.stroke(trazo(n)); x.fill(trazo(n)); return [c, x]; };
    const [c, x] = hoja(.11), [b] = hoja(.075); x.globalCompositeOperation = 'destination-out'; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = .72; x.drawImage(b, 0, 0); return c;
  }
  function tramo(x, a, b, c, d, r0, r1) { const l = hypot(c - a, d - b) || 1, nx = (d - b) / l, ny = -(c - a) / l; x.moveTo(a + nx * r0, b + ny * r0); x.lineTo(c + nx * r1, d + ny * r1); x.lineTo(c - nx * r1, d - ny * r1); x.lineTo(a - nx * r0, b - ny * r0); x.closePath(); }

  /* ------------------------------------------------ figuras: cartulina recortada, con rodillas. El pie apoyado no patina: la zancada sale de lo que avanzó */
  let camino = null, gordo = 0; // la silueta va dos veces, rellena: una engordada, de tinta, y otra justa, de papel. Queda un solo contorno, y cuesta la mitad que trazarlo
  const cerrar = (p) => { for (let i = 0; i < p.length; i += 2) camino[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); camino.closePath(); };
  const poli = (p) => {
    let s = 0; const n = p.length, o = []; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; s += p[i] * p[j + 1] - p[j] * p[i + 1]; } s = s > 0 ? 1 : -1;
    for (let q = 0; q < n; q += 2) { const i = s > 0 ? q : n - 2 - q, h = (i + n - 2) % n, j = (i + 2) % n; let ax = p[i + 1] - p[h + 1], ay = p[h] - p[i], bx = p[j + 1] - p[i + 1], by = p[i] - p[j]; const a = hypot(ax, ay) || 1, b = hypot(bx, by) || 1; ax /= a; ay /= a; bx /= b; by /= b; const m = s * gordo / max(.35, 1 + ax * bx + ay * by); o.push(p[i] + (ax + bx) * m, p[i + 1] + (ay + by) * m); }
    cerrar(o);
  };
  const bola = (a, b, r) => { r += gordo; camino.moveTo(a + r, b); camino.arc(a, b, r, 0, TAU); };
  const hueso = (a, b, c, d, r0, r1) => { const l = hypot(c - a, d - b) || 1, nx = -(d - b) / l, ny = (c - a) / l, q = r0 + gordo, w = r1 + gordo; cerrar([a + nx * q, b + ny * q, a - nx * q, b - ny * q, c - nx * w, d - ny * w, c + nx * w, d + ny * w]); bola(a, b, r0); bola(c, d, r1); };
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
    poli([-.05, y - 1.42, .05, y - 1.42, .045, y - 1.56, -.045, y - 1.56]); camino.moveTo(lean + .098 + gordo, y - 1.655); camino.ellipse(lean, y - 1.655, .098 + gordo, .122 + gordo, 0, 0, TAU);
    if (tipo === 'sombrero') { poli([-.19, y - 1.71, .2, y - 1.71, .2, y - 1.735, -.19, y - 1.735]); poli([-.1, y - 1.73, .115, y - 1.73, .095, y - 1.84, -.085, y - 1.84]); }
    mano = brazo(1.385 - y, -.02 + .42 * sw * (tipo === 'valija' || tipo === 'perro' ? .35 : 1), tipo === 'perro' ? .7 : .28, dama ? .036 : .047);
    if (tipo === 'valija') poli([mano[0] - .19, -mano[1] + .05, mano[0] + .2, -mano[1] + .05, mano[0] + .2, -mano[1] + .33, mano[0] - .19, -mano[1] + .33]); if (dama) poli([-.24, y - .98, -.06, y - .98, -.05, y - .78, -.25, y - .78]);
    return mano;
  }
  function perro(d, t) { const f = d / .52, b = .012 * sin(TAU * 2 * f), P = (x, z, q) => { const a = .52 * sin(TAU * (f + q)), l = max(0, cos(TAU * (f + q))) * .05; hueso(x, -.27, x + .13 * sin(a) + .02, -.15, .042, .03); hueso(x + .13 * sin(a) + .02, -.15, x + .24 * sin(a), -.02 - l, .03, .024); };
    P(-.2, 0, 0); P(.17, 0, .5); P(-.17, 0, .55); P(.2, 0, .05); hueso(-.2, -.35 - b, .19, -.37 - b, .085, .1); hueso(.2, -.4 - b, .32, -.55 - b, .07, .06); bola(.35, -.58 - b, .078); hueso(.36, -.57 - b, .47, -.54 - b, .05, .034); poli([.27, -.6 - b, .32, -.72 - b, .37, -.62 - b]); const c = .5 * sin(t * 9); hueso(-.26, -.4 - b, -.42 - .03 * c, -.55 - .05 * c, .032, .018); }
  // nitida: cuánto de tinta (se aflojan hacia los bordes); llena: de noche y en chico, la silueta va entera de tinta, que si no se pierde
  function figura(x, tipo, u, z, dir, alto, d, t, K, nitida = 1, llena = false) {
    const e = alto / 1.777, borde = tinta(.94 * nitida), pluma = max(.036, K.f) / e; x.save(); x.translate(u, -z); x.scale(dir * e, e); let mano;
    const dosVeces = (f, g) => { gordo = llena ? g * .3 : g; camino = new Path2D(); f(); x.fillStyle = borde; x.fill(camino); if (llena) return; gordo = 0; camino = new Path2D(); f(); x.fillStyle = papel; x.fill(camino); };
    dosVeces(() => { mano = cuerpo(tipo, d / e); }, pluma * .8);
    if (tipo === 'perro') { x.strokeStyle = borde; x.lineWidth = max(.018, .7 * K.f); x.beginPath(); x.moveTo(mano[0], -mano[1]); x.quadraticCurveTo(.62, -.62, 1.02, -.56); x.stroke(); x.translate(.78, 0); dosVeces(() => perro(d / e, t), pluma * .75); }
    x.restore();
  }
  // la vereda se ve apenas más alta hacia los costados, donde el edificio se aleja
  const vereda = (u) => max(.035, 11.4 * (abs(u) - 7.14) / 420);
  const ELENCO = [['valija'], ['dama'], ['perro'], ['sombrero'], ['saco'], ['dama', 'saco'], ['dama', 'chico'], ['sombrero', 'dama'], ['saco'], ['dama']];
  const ALTOS = { valija: 1.78, saco: 1.8, sombrero: 1.77, perro: 1.76, dama: 1.68, chico: 1.22 };

  const FAROL = [[.21, 0], [.21, .1], [.15, .16], [.15, .4], [.18, .5], [.1, .6], [.07, .75], [.065, 3], [.1, 3.05], [.1, 3.2], [.15, 3.25], [.24, 3.6], [.24, 3.68], [.1, 3.85], [.03, 3.98]];
  const postes = new Path2D(); for (const u of FAROLES) { postes.moveTo(u - .22, 0); for (const [r, z] of FAROL) postes.lineTo(u - r, -z); for (const [r, z] of [...FAROL].reverse()) postes.lineTo(u + r, -z); postes.closePath(); }
  const hojaPuerta = new Image(); // la hoja que gira, recortada del dibujo; se pide recién cuando alguien va a usar la puerta

  /* ------------------------------------------------ una aparición del edificio */
  const vivos = [];
  function montar(img, L) {
    const noche = /plano-noche/.test(img.src || ''), portal = L === PORTAL, cerca = L === CUPULA, camara = !!img.closest('.lamina'), marco = img.closest('picture') || (img.src ? img.parentElement : img);
    const vida = nuevo('div'); vida.setAttribute('aria-hidden', 'true'); vida.style.cssText = 'position:absolute;left:0;top:0;margin:0;pointer-events:none;opacity:0;transition:opacity .8s'; marco.append(vida); const detras = noche ? vida.cloneNode() : null; if (detras) { detras.style.zIndex = -1; marco.append(detras); } // lo que va detrás de la tinta
    let corte = null, fondo = ''; // qué lo recorta y sobre qué color cae. Se mira cada vez que se arma: al crearlo, la hoja de estilos puede no haber llegado
    const mirarFondo = () => { corte = img.parentElement; while (corte && corte !== document.body && getComputedStyle(corte).overflowX === 'visible') corte = corte.parentElement; if (corte === document.body) corte = null;
      fondo = noche ? '#1c251e' : '#f5f2ed'; for (let e = marco; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor, q = c.match(/[\d.]+/g) || []; if (q.length > 2 && (q[3] === undefined || +q[3] > .5)) { fondo = `rgb(${q.slice(0, 3).join(' ')})`; break; } } };
    const V = { cada: 34, ult: 0, t: azar(0, 400), listo: false, armado: false, cerca: false, a: false, dibujar };
    let k = 0, dpr = 1, esc = 1, kFranja = 0, caja = '', vista = { u0: 0, u1: 0, z0: 0, z1: 0 }, anima = [], hojas = [], franjas = {}, turnoArbol = 0, revisado = 0, x = null, K = null;

    /* ---------------- dónde cae el dibujo dentro de la imagen, con su object-fit y su object-position; k: píxeles de pantalla por metro */
    function medir() {
      const p = vida.offsetParent, r = img.getBoundingClientRect(); if (!p || r.width < 4 || r.height < 4) { k = 0; return false; }
      const q = p.getBoundingClientRect(); const an = parseFloat(getComputedStyle(p).width); esc = q.width / (abs(an - p.offsetWidth) < .6 ? an : p.offsetWidth) || 1; if (abs(esc - 1) < .004) esc = 1; // offsetWidth viene redondeado
      let w = r.width / esc, h = r.height / esc, a = (r.left - q.left) / esc - p.clientLeft, b = (r.top - q.top) / esc - p.clientTop; const st = getComputedStyle(img), rec = [w, h]; let fuera = '';
      if (img.src && /cover|contain/.test(st.objectFit)) { const m = Math[st.objectFit === 'cover' ? 'max' : 'min'](w / L.ancho, h / L.alto), [px, py] = st.objectPosition.split(' ').map((v, i) => v.endsWith('%') ? (rec[i] - m * (i ? L.alto : L.ancho)) * parseFloat(v) / 100 : parseFloat(v)); a += px; b += py; w = m * L.ancho; h = m * L.alto; if (st.objectFit === 'cover') fuera = `inset(${-py}px ${w + px - rec[0]}px ${h + py - rec[1]}px ${-px}px)`; }
      const n = `left:${a.toFixed(2)}px;top:${b.toFixed(2)}px;width:${w.toFixed(2)}px;height:${h.toFixed(2)}px;clip-path:${fuera || 'none'}`; if (n !== caja) { caja = n; for (const e of [vida, detras]) if (e) Object.assign(e.style, { left: a + 'px', top: b + 'px', width: w + 'px', height: h + 'px', clipPath: fuera }); }
      dpr = min(devicePixelRatio || 1, 3); k = w * esc / L.ancho; V.cada = k * dpr > 46 || k > 15 ? 34 : 50; mirar(r); return true;
    }
    // qué parte se ve, en metros
    function mirar(r = img.getBoundingClientRect()) {
      const c = corte ? corte.getBoundingClientRect() : null, m = r.width / L.ancho; if (camara) { k = m; dpr = min(devicePixelRatio || 1, 2.5); }
      vista = c && r.width && img.src ? { u0: max(L.u, L.u + (c.left - r.left) / m), u1: min(L.u + L.ancho, L.u + (c.right - r.left) / m), z1: min(L.z, L.z - (c.top - r.top) / m), z0: max(L.z - L.alto, L.z - (c.bottom - r.top) / m) } : { u0: L.u, u1: L.u + L.ancho, z1: L.z, z0: L.z - L.alto };
    }
    const seVe = (u0, z0, u1, z1) => u1 > vista.u0 && u0 < vista.u1 && z1 > vista.z0 && z0 < vista.z1;

    /* ---------------- franjas: un lienzo del alto justo para la gente, otro para el cielo, otro para las persianas. Los píxeles caen sobre los de la pantalla */
    function franja(n, u0, z0, u1, z1, tope = 1.3e6) {
      const F = franjas[n] || (franjas[n] = { c: nuevo('canvas'), K: {} }); if (!F.x) { F.x = F.c.getContext('2d'); F.c.style.cssText = 'position:absolute;margin:0;max-width:none'; vida.insertBefore(F.c, n === 'puerta' ? vida.firstChild : bosque); }
      if (!camara) { u0 = max(u0, vista.u0 - .4); u1 = min(u1, vista.u1 + .4); z0 = max(z0, vista.z0 - .4); z1 = min(z1, vista.z1 + .4); } const css = k / esc, d = min(dpr * esc, Math.sqrt(tope / ((u1 - u0) * (z1 - z0))) / css);
      if (u1 <= u0 || z1 <= z0) { F.vacia = true; F.c.width = F.c.height = 0; return F; } F.vacia = false;
      const r = esc === 1 && k ? vida.getBoundingClientRect() : { left: 0, top: 0 }, cae = (v, o) => esc === 1 ? (floor((v + o) * dpr) / dpr - o) : v, l = cae((u0 - L.u) * css, r.left), t = cae((L.z - z1) * css, r.top + (esc === 1 ? scrollY : 0));
      const w = ceil((u1 - u0) * css * d), h = ceil((z1 - z0) * css * d); if (F.c.width !== w || F.c.height !== h) { F.c.width = w; F.c.height = h; } F.c.style.left = l + 'px'; F.c.style.top = t + 'px'; F.c.style.width = w / d + 'px'; F.c.style.height = h / d + 'px';
      const e = F.K; e.k = css * d; e.u = L.u + l / css; e.z = L.z - t / css; e.u1 = e.u + w / e.k; e.z0 = e.z - h / e.k; e.f = (dpr > 1 ? dpr ** -.42 : 1) / k; return F; // f: un trazo fino, en metros; con más densidad puede ser más fino, pero no invisible
    }
    function usar(F) { x = F.x; K = F.K; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, F.c.width, F.c.height); x.setTransform(K.k, 0, 0, K.k, -K.u * K.k, K.z * K.k); }
    function franjear() {
      kFranja = k; color = noche ? NOCHE : DIA; papel = fondo;
      if (cerca) { franja('cielo', L.u, L.z - L.alto, L.u + L.ancho, L.z); return; }
      if (!portal) { franja('cielo', -8.6, 23.2, 12.3, 32.75, 1.5e6); franja('fachada', -12, 5.7, 12, 12.5); franja('vereda', -18, -.12, 18, 2.2); } else franja('vereda', L.u, L.z - L.alto, L.u + L.ancho, 2.25);
      if (franjas.puerta) franja('puerta', -.06, .2, 1.06, 2.85); if (!cerca && !portal && !franjas.fachada.vacia) { usar(franjas.fachada); for (const p of pers) persiana(p); }
    }

    /* ---------------- un recorte quieto que mueve el compositor: ubicado en porcentajes, así sigue a la imagen aunque cambie de tamaño */
    function recorte(u0, z0, u1, z1, d, dibujar_) {
      const c = nuevo('canvas'); c.width = ceil((u1 - u0) * d); c.height = ceil((z1 - z0) * d); const y = c.getContext('2d'); color = noche ? NOCHE : DIA; y.setTransform(d, 0, 0, d, -u0 * d, z1 * d); dibujar_(y);
      c.style.cssText = `position:absolute;margin:0;max-width:none;left:${(u0 - L.u) / L.ancho * 100}%;top:${(L.z - z1) / L.alto * 100}%;width:${c.width / d / L.ancho * 100}%;height:${c.height / d / L.alto * 100}%`;
      const giro = (u, z) => { c.style.transformOrigin = `${(u - u0) / (c.width / d) * 100}% ${(z1 - z) / (c.height / d) * 100}%`; }, corre = (m) => (m / (c.width / d) * 100).toFixed(3) + '%', sube = (m) => (-m / (c.height / d) * 100).toFixed(3) + '%'; return { c, y, giro, corre, sube };
    }
    const bosque = nuevo('div'); bosque.style.cssText = 'position:absolute;inset:0;opacity:0;transition:opacity .7s'; vida.append(bosque);
    const sumar = (R, f) => { hojas.push(R.c); bosque.append(R.c); const a = mover(R.c, f, V.t % LAZO * 1000); if (a) { anima.push(a); if (V.a && (!camara || ramasVan)) a.play(); } };
    /* ---------------- árboles: el tronco se inclina desde la vereda y cada rama gira desde su nacimiento, con sus hojas. En chico el mismo viento no se vería: sopla más */
    const fuerza = () => portal ? entre(56 / k, 1, 1.7) : entre(17 / k, 1, 2);
    function plantar() {
      const turno = ++turnoArbol, dens = camara ? 56 : min(k * dpr, 72), F = fuerza(), matas = [], fino = k > 14, junta = k < 8, lista = portal ? [] : ARBOLES.map((A, i) => [A, i]).filter(([A]) => camara || seVe(A[0] - 4.6, 0, A[0] + 4.6, 7));
      const va = (f) => faena(() => { if (turno === turnoArbol && V.armado) { color = noche ? NOCHE : DIA; f(); } }), hoja = (y, n, u, z, giro = 0, e = 1) => { y.save(); y.translate(u, -z); y.rotate(giro); y.scale(e, e); y.drawImage(matas[n & 7], -MW / 2, -MH / 2, MW, MH); y.restore(); };
      if (!lista.length && !(portal && seVe(-6.4, 4.4, -2, 8.2))) { bosque.style.opacity = 1; return; } for (let n = 0; n < 8; n++) va(() => { matas[n] = mata(n, dens); });
      const chicotazo = (z) => .3 * (max(0, z) / 5) ** 1.8;
      for (const [A, i] of lista) {
        const u0 = A[0], z0 = A[1], S = (t) => F * viento(u0, t) * chicotazo(3.5) / 3.5, medios = [0, 1, 2, 3].map((r) => [A[6 + r * 16], A[7 + r * 16]]), us = [A[0], A[2], A[4], ...medios.map((m) => m[0])];
        va(() => { const R = recorte(min(...us) - .3, z0 - .05, max(...us) + .3, max(...medios.map((m) => m[1])) + .12, dens, (y) => { y.beginPath(); tramo(y, A[0], -A[1], A[2], -A[3], .17, .125); tramo(y, A[2], -A[3], A[4], -A[5], .125, .1); for (const [a, b] of medios) tramo(y, A[4], -A[5], a, -b, .085, .07); y.fillStyle = tinta(.2); y.fill(); }); R.giro(u0, z0); sumar(R, (t) => ({ transform: `skewX(${(-Math.atan(S(t))).toFixed(4)}rad)` })); });
        if (junta) { va(() => { const H = []; for (let q = 10; q < A.length; q += (q - 6) % 16 === 12 ? 8 : 4) H.push([A[q + 2], A[q + 3]]); const R = recorte(min(...H.map((h) => h[0])) - 1.86, A[5] - .1, max(...H.map((h) => h[0])) + 1.86, max(...H.map((h) => h[1])) + 1.45, dens, (y) => { y.beginPath(); medios.forEach(([a, b], r) => { const j = 8 + r * 16; tramo(y, a, -b, A[j], -A[j + 1], .07, .055); }); y.fillStyle = tinta(.2); y.fill(); y.globalAlpha = .125; H.forEach(([u, z], h) => hoja(y, h * 5 + i, u, z, 0, h & 1 ? 1 : 1.12)); }); R.giro(A[4], A[5]);
          sumar(R, (t) => { const v = viento(u0, t), sj = S(t) * A[5]; return { transform: `translateX(${R.corre(sj)}) rotate(${((F * v * chicotazo(5.6) - sj) / (5.6 - A[5]) * 1.1 + F * (.03 * sin(vuelta(1.05) * t + i * 2) + .022 * sin(vuelta(1.9) * t + i))).toFixed(4)}rad)` }; }); }); continue; }
        medios.forEach(([a, b], r) => { const j = 8 + r * 16, H = [0, 1, 2].map((h) => { const q = j + 2 + h * 4; return [A[q], A[q + 1], A[q + 2], A[q + 3], i * 12 + r * 3 + h]; }), alto = max(...H.map((h) => h[3])) - b;
          for (const parte of fino ? [0, 1] : [2]) va(() => { const G = parte === 2 ? H : parte ? H.slice(1) : H.slice(0, 1), todos = [a, A[j], ...(parte === 1 ? [] : H.map((h) => h[0]))], zs = [b, A[j + 1]], R = recorte(min(...todos.map((u) => u - .1), ...G.map((h) => h[2] - 1.86)), min(...zs.map((z) => z - .1), ...G.map((h) => h[3] - 1.45)), max(...todos.map((u) => u + .1), ...G.map((h) => h[2] + 1.86)), max(...G.map((h) => h[3] + 1.45)), dens, (y) => {
            if (parte !== 1) { y.beginPath(); tramo(y, a, -b, A[j], -A[j + 1], .07, .055); y.fillStyle = tinta(.2); y.fill(); y.beginPath(); for (const h of H) { y.moveTo(A[j], -A[j + 1]); y.lineTo(h[0], -h[1]); } y.strokeStyle = tinta(.2); y.lineWidth = .07; y.stroke(); }
            y.globalAlpha = .125; for (const h of G) hoja(y, h[4] * 5 + i, h[2], h[3], 0, h[4] & 1 ? 1 : 1.12); });
            const n = i * 5 + r * 2 + parte, w1 = vuelta(.95 + r * .13), w2 = vuelta(1.35 + (n % 5) * .2), g = parte === 1 ? 1.25 : 1; R.giro(a, b);
            sumar(R, (t) => { const v = viento(u0, t), sj = S(t) * b, gira = (F * v * chicotazo(b + alto) - sj) / alto * 1.1 + g * F * (.03 * sin(w1 * t + i * 2 + r) + (.022 + .026 * abs(v)) * sin(w2 * t + n * 1.9)); return { transform: `translateX(${R.corre(sj)}) rotate(${gira.toFixed(4)}rad)` }; }); }); });
      }
      if (portal) { // la rama del plátano que entra por arriba; el dibujo se esfuma hacia el borde y ella también
        const dx = (s, v) => F * v * .2 * s * s, P = [[-6.3, 6.35], [-5.3, 6.3], [-4.35, 6.45], [-3.6, 6.35]], esfuma = (y) => { y.globalAlpha = 1; y.globalCompositeOperation = 'destination-in'; const g = y.createLinearGradient(0, -L.z, 0, -L.z + L.alto * .24); g.addColorStop(0, 'transparent'); g.addColorStop(1, '#000'); y.fillStyle = g; y.fillRect(-9, -11, 12, 12); };
        va(() => { const R = recorte(-6.5, 5.7, -2.9, 7.2, dens, (y) => { y.beginPath(); for (let i = 0; i < 3; i++) tramo(y, P[i][0], -P[i][1], P[i + 1][0], -P[i + 1][1], .1 - .026 * i, .074 - .026 * i); tramo(y, P[1][0], -P[1][1], P[1][0] + .8, -P[1][1] - .6, .045, .02); tramo(y, P[2][0], -P[2][1], P[2][0] + .5, -P[2][1] + .55, .035, .02); y.fillStyle = tinta(.2); y.fill(); esfuma(y); }); R.giro(-6.9, 6.2); sumar(R, (t) => ({ transform: `rotate(${(-F * (.028 * viento(-5, t) + .008 * sin(vuelta(1.1) * t))).toFixed(4)}rad)` })); });
        [[-5.9, 6.75], [-5.3, 6.55], [-5.5, 6], [-4.7, 6.75], [-4.5, 5.85], [-4.1, 6.6], [-3.75, 6.95], [-3.5, 6.25], [-5.95, 5.75], [-4.95, 6.2]].forEach(([a, z], i) => va(() => { const R = recorte(a - 1.78, z - 1.36, a + 1.78, z + 1.36, dens, (y) => { y.globalAlpha = .125; hoja(y, i * 3 + 1, a, z, 0, 1.05); esfuma(y); }), s = (a + 6.4) / 3, w = vuelta(1.2 + (i % 5) * .21), w2 = vuelta((1.2 + (i % 5) * .21) * .8), f = i * 1.7; R.giro(a, z);
          sumar(R, (t) => { const v = viento(-5, t); return { transform: `translate(${R.corre(dx(s, v) * .6 + F * .05 * sin(w * t + f))},${R.sube(dx(s, v) * .35 + F * .055 * sin(w2 * t + f * .8 + 1))}) rotate(${(-F * (.06 * v + .06 * sin(w * t + f + .6))).toFixed(4)}rad)` }; }); }));
      }
      va(() => { bosque.style.opacity = 1; }); // la arboleda se muestra junta, cuando está la última hoja
    }

    /* ---------------- luces: los faroles del portal titilan; de noche, las ventanas se prenden y se apagan de a una, detrás de la tinta */
    let ventanas = [], faltaLuz = 0;
    function luces() {
      if (portal) for (const [u, f] of [[-2.33, 0], [2.33, 3.7]]) { const R = recorte(u - .72, 2.7, u + .72, 4.15, min(k * dpr, 96), (y) => { const g = y.createRadialGradient(u, -3.42, .05, u, -3.42, .7); g.addColorStop(0, 'rgb(240 176 84 / .34)'); g.addColorStop(1, 'rgb(240 176 84 / 0)'); y.fillStyle = g; y.fillRect(u - .72, -4.2, 1.44, 1.6); y.fillStyle = 'rgb(236 173 82 / .72)'; y.beginPath(); y.moveTo(u - .2, -3.62); y.lineTo(u + .2, -3.62); y.lineTo(u + .1, -3.2); y.lineTo(u - .1, -3.2); y.fill(); }); sumar(R, (t) => ({ opacity: entre(.42 + .2 * sin(vuelta(1.9) * t + f) * sin(vuelta(.83) * t + f) + .13 * sin(vuelta(7.3) * t + f), .08, 1).toFixed(3) })); }
      if (!noche) return; ventanas = [];
      const caja_ = (u, w, z0, z1, a) => { const e = nuevo('i'); e.style.cssText = `position:absolute;left:${(u - w - L.u) / L.ancho * 100}%;top:${(L.z - z1) / L.alto * 100}%;width:${w * 2 / L.ancho * 100}%;height:${(z1 - z0) / L.alto * 100}%;background:rgb(244 190 108 / ${a});opacity:${random() < .5 ? 1 : 0};transition:opacity ${azar(.5, 1.1).toFixed(2)}s`; detras.append(e); hojas.push(e); ventanas.push(e); };
      PISOS.forEach(([w, a, b], p) => EJES.forEach((u) => { caja_(-u, w, a, b, p ? .62 : .5); caja_(u, w, a, b, p ? .62 : .5); })); OCHAVA.forEach(([w, a, b]) => caja_(0, w, a, b, .66));
      const f = nuevo('i'); f.style.cssText = `position:absolute;left:${(-.62 - L.u) / L.ancho * 100}%;top:${(L.z - 27.5) / L.alto * 100}%;width:${1.24 / L.ancho * 100}%;height:${1.9 / L.alto * 100}%;background:rgb(246 200 124 / .8)`; detras.append(f); hojas.push(f); const a = mover(f, (t) => ({ opacity: (.66 + .2 * sin(vuelta(.7) * t) + .1 * sin(vuelta(2.3) * t + 1)).toFixed(3) }), V.t % LAZO * 1000); if (a) { anima.push(a); if (V.a) a.play(); }
    }
    function prender(dt) { if ((faltaLuz -= dt) > 0 || !ventanas.length) return; faltaLuz = azar(.5, 1.7); const v = ventanas[floor(random() * ventanas.length)], n = ventanas.filter((e) => e.style.opacity === '1').length / ventanas.length; v.style.opacity = v.style.opacity === '1' ? (n > .34 ? 0 : 1) : (n < .7 ? 1 : 0); }

    /* ---------------- la gente entra por un costado, cruza y sale por el otro; cada tanto alguien usa la puerta */
    const U0 = max(L.u, -17.6), U1 = min(L.u + L.ancho, 17.6), ancho = () => { const a = camara ? U0 : max(U0, vista.u0), b = camara ? U1 : min(U1, vista.u1); return portal ? [a - .2, b - .6] : [a - .9, b + .9]; };
    const lugares = portal ? 3 : 5; let ultimo = -1, gente = [];
    function llega(i, repartido) { let n, vez = 0; const otros = gente.flatMap((g) => g.quienes); do n = floor(random() * ELENCO.length); while (vez++ < 12 && (n === ultimo || ELENCO[n].some((q) => otros.includes(q)))); ultimo = n; const [a, b] = ancho(), dir = i % 2 ? 1 : -1, g = { quienes: ELENCO[n], dir, v: azar(.95, 1.28), d: azar(0, 9), espera: repartido ? 0 : azar(.3, portal ? 2.4 : 5), carril: i * .02 }; if (g.quienes.includes('chico')) g.v = .92; g.u = repartido ? a + (b - a) * entre((i + azar(.25, .75)) / lugares, .04, .96) : dir > 0 ? a : b; return g; }
    function caminar(dt) {
      if (!gente.length) for (let i = 0; i < lugares; i++) gente.push(llega(i, true)); const [a, b] = ancho(), crece = entre(1 + (11 - k) * .035, 1, 1.24), llena = noche && k < 11;
      gente.forEach((g, i) => { if (g.espera > 0) { g.espera -= dt; return; } g.u += g.dir * g.v * dt; g.d += g.v * dt; if ((g.dir > 0 && g.u > b + 1) || (g.dir < 0 && g.u < a - 1)) gente[i] = llega(i); });
      for (const g of gente) { if (g.espera > 0) continue; g.quienes.forEach((q, j) => { const u = g.u - j * .62 * crece * g.dir; if (u < K.u - 1.6 || u > K.u1 + 1.6) return; const n = portal ? entre((L.u + L.ancho - u) / (L.ancho * .26), 0, 1) : entre((17.7 - abs(u)) / 1.1, 0, 1); if (n > 0) figura(x, q, u, vereda(u) + g.carril, g.dir, ALTOS[q] * crece, g.d + j * .53, V.t, K, n, llena); }); }
      x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; x.fill(postes); x.globalCompositeOperation = 'source-over'; // los faroles van delante de la gente
    }

    /* ---------------- puerta: la hoja es un recorte del propio dibujo, que se angosta al girar */
    const P = { a: .012, b: .985, z0: .235, z1: 2.79 }; let puerta = { sigue: portal ? azar(1.5, 4) : azar(3, 9) };
    function abrir(dt) {
      puerta.sigue -= dt; if (!puerta.quien) {
        if (puerta.sigue > 1.5) return; if (!hojaPuerta.src) { hojaPuerta.onerror = () => { hojaPuerta.onerror = null; hojaPuerta.src = '/assets/img/puerta-viva.webp?v=1'; }; hojaPuerta.src = '/assets/img/puerta-viva.avif?v=1'; }
        if (puerta.sigue > 0 || !hojaPuerta.complete || !hojaPuerta.naturalWidth) return; puerta = { quien: ELENCO[floor(random() * ELENCO.length)][0].replace('perro', 'saco'), entra: random() < .5, t: 0 }; franja('puerta', -.06, .2, 1.06, 2.85).c.style.display = '';
      }
      puerta.t += dt; const T = 5.4, q = puerta.t / T, F = franjas.puerta; if (q >= 1) { F.c.style.display = 'none'; puerta = { sigue: portal ? azar(5, 11) : azar(9, 20) }; return; } if (F.vacia) return;
      usar(F); const ab = suave(entre(q / .24, 0, 1)) * (1 - suave(entre((q - .7) / .28, 0, 1))), c = cos(ab * 1.3), vano = (f) => { x.fillStyle = f; x.fillRect(P.a, -P.z1, P.b - P.a, P.z1 - P.z0); };
      vano(papel); vano(noche ? 'rgb(244 190 108 / .8)' : tinta(.5)); const s = entre((q - .2) / .52, 0, 1), e = puerta.entra ? s : 1 - s; // e: 0 en el umbral, 1 adentro
      if (s > 0 && s < 1) { x.save(); x.beginPath(); x.rect(P.a, -P.z1, P.b - P.a, P.z1 - P.z0); x.clip(); figura(x, puerta.quien, .1 + .32 * suave(e), .245, puerta.entra ? 1 : -1, ALTOS[puerta.quien] * (1 - .05 * e), e * 1.1 + 3, V.t, K); if (!noche) vano(tinta(.62 * suave(entre(e * 1.5 - .4, 0, 1)))); x.restore(); }
      const w = (P.b - P.a) * c; x.fillStyle = papel; x.fillRect(P.b - w, -P.z1, w, P.z1 - P.z0); x.save(); if (noche) { x.fillStyle = tinta(.3); x.fillRect(P.b - w, -P.z1, w, P.z1 - P.z0); } else x.drawImage(hojaPuerta, P.b - w, -P.z1, w, P.z1 - P.z0); x.restore();
      x.fillStyle = tinta(.25 * ab); x.fillRect(P.b - w, -P.z1, w, P.z1 - P.z0); x.lineWidth = max(.03, .8 * K.f); x.strokeStyle = tinta(.9 * min(1, ab * 6)); x.strokeRect(P.b - w, -P.z1, w, P.z1 - P.z0);
    }

    /* ---------------- persianas: siempre hay alguien subiendo o bajando una; solo se vuelve a dibujar esa */
    const pers = PERSIANAS.map((p) => ({ x0: p[0], x1: p[1], z: p[2], h: p[3], c: p[4] || 0, va: p[4] || 0, de: p[4] || 0, q: 1, dura: 1 })); let otra = .4;
    function persiana(p) {
      const h = p.h * p.c, w = p.x1 - p.x0; x.clearRect(p.x0 - .06, -p.z - .06, w + .12, p.h * .7 + .12); if (h < .03) return; x.fillStyle = papel; x.fillRect(p.x0, -p.z, w, h); x.fillStyle = tinta(p.x0 > 0 ? .27 : .15); x.fillRect(p.x0, -p.z, w, h);
      x.beginPath(); const y1 = -p.z + h, paso = K.k > 60 || k > 26 ? .085 : k > 7 ? .17 : .34; for (let y = y1 - paso; y > -p.z + .02; y -= paso) { x.moveTo(p.x0, y); x.lineTo(p.x1, y); } x.strokeStyle = tinta(.42); x.lineWidth = max(.016, .55 * K.f); x.stroke();
      x.beginPath(); x.moveTo(p.x0, y1); x.lineTo(p.x1, y1); x.strokeStyle = tinta(.95); x.lineWidth = max(.04, .9 * K.f); x.stroke();
    }
    function persianas(dt) {
      const a = pers.filter((p) => seVe(p.x0, p.z - p.h * .3, p.x1, p.z - .5)); if ((otra -= dt) < 0 && a.length) { const p = a[floor(random() * a.length)]; if (p.q >= 1) { p.de = p.c; const meta = [0, .16, .3, .45, .62]; do p.va = meta[floor(random() * 5)]; while (abs(p.va - p.de) < (k < 14 ? .28 : .14)); p.q = 0; p.dura = 1.2 + abs(p.va - p.de) * azar(5, 8); } otra = azar(1, 3.4); }
      const F = franjas.fachada; for (const p of pers) if (p.q < 1) { p.q = min(1, p.q + dt / p.dura); p.c = p.de + (p.va - p.de) * entre(p.q - .035 * sin(p.q * PI * 6), 0, 1); x = F.x; K = F.K; x.setTransform(K.k, 0, 0, K.k, -K.u * K.k, K.z * K.k); persiana(p); } // con la mano en la cinta: a tironcitos
    }

    /* ---------------- arriba: hilos de humo en dos chimeneas y palomas que dan vueltas a la cúpula */
    function humo() {
      const t = V.t; x.lineCap = 'round';
      CHIMENEAS.forEach(([u, z], c) => { if (!seVe(u - 1, z, u + 3, z + 4.5)) return; const vivo = .62 + .38 * sin(t * .11 + c * 2.4), v = .55 + .4 * viento(u, t * .6); for (let h = 0; h < 3; h++) { const N = 22, pt = (i) => { const s = i / N, l = s * (3.6 + .7 * h); return [u + (h - 1) * .05 + v * 1.7 * s ** 1.7 + (.05 + .42 * s) * sin(s * 7.5 - t * 1.15 + h * 1.3 + c * 2) * s ** .6 + (h - 1) * .22 * s, -(z + l)]; };
        for (let b = 0; b < 5; b++) { x.beginPath(); for (let i = floor(b * N / 5); i <= floor((b + 1) * N / 5); i++) x[i === floor(b * N / 5) ? 'moveTo' : 'lineTo'](...pt(i)); x.strokeStyle = tinta(((.55 - .1 * b) * vivo * (h === 1 ? 1 : .7)).toFixed(3)); x.lineWidth = max(.035 + .012 * b, .85 * K.f); x.stroke(); } } });
    }
    // el borde de la cúpula y su aguja, medido sobre el dibujo: medio ancho y altura, de arriba abajo; después, las chimeneas que asoman del techo
    const BORDE = [[.02, 29.42], [.06, 28.5], [.17, 28.3], [.17, 28.06], [.1, 28], [.34, 27.9], [.6, 27.6], [.66, 27.4], [.78, 27.3], [.78, 27.16], [.61, 26.95], [.6, 26.2], [.8, 26], [1.17, 25.8], [1.47, 25.5], [1.85, 25], [2.08, 24.6], [2.24, 24.2], [2.4, 23.7], [2.5, 23.2], [2.5, 22]];
    const mole = new Path2D(); BORDE.forEach(([u, z], i) => mole[i ? 'lineTo' : 'moveTo'](u, -z)); for (const [u, z] of [...BORDE].reverse()) mole.lineTo(-u, -z); mole.closePath(); for (const [u, z] of [[-5.13, 23.48], [5.36, 23.48], [-8.62, 23.35], [8.62, 23.35]]) mole.rect(u - .27, -z, .54, 1.5);
    const borde = (z) => { let i = 0; while (i < BORDE.length - 1 && BORDE[i][1] > z) i++; return z > 29.42 ? 0 : BORDE[i][0]; };
    const palomas = Array.from({ length: 6 }, (_, i) => ({ f: i * .17 + azar(0, .09), r: azar(-.5, .6), z: azar(-.55, .6), a: azar(0, 6), v: azar(7.5, 9.5) }));
    /* Las que van por detrás se dibujan primero y el edificio las tapa con su silueta, así salen de a poco por el otro lado; después, el humo y las que van por delante.
       Una paloma cambia de lado solo cuando está en cielo abierto, y las que sobran o se quedan sin lugar arriba se van borrando: nunca aparecen ni desaparecen de golpe */
    function cielo() {
      const t = V.t, techo = min(L.z, vista.z1), abre = max(1, 6.8 / k), queda = entre((techo - 25.2) / 1.6, 0, 1), l0 = max(.34, 3.2 / k), van = []; // en chico van más separadas, que si no se empastan
      if (queda) palomas.forEach((p, i) => {
        const o = queda * (i < 4 ? 1 : entre(k - 5.5, 0, 1)); if (!o) return;
        const w = t * .36 + .5 * sin(t * .09) - p.f * abre, s = sin(w), R = cerca ? 1.95 : 4.6 + 1.5 * sin(t * .071), u = (R + p.r * (cerca ? .5 : abre)) * cos(w) + (cerca ? .22 : .8) * sin(t * .13), l = l0 * (1 + .12 * s), lado = .55 + .45 * abs(s); // de frente se abre, de costado se angosta
        const z = (cerca ? 26.7 + p.z : min(29.7 - .9 * entre((16 - k) / 5, 0, 1), techo - .9 - .48 * min(abre, 1.6) - l0 * .85) + p.z * .8 * min(abre, 1.6)) + (cerca ? 1.15 : .8) * sin(w * 1.7 + t * .05) + .1 * sin(t * 2 + p.a), atras = s > 0;
        if (p.atras === undefined || (p.atras !== atras && abs(u) - l * lado - .15 > max(borde(z), borde(z - .3)))) p.atras = atras;
        const plane = suave(entre((sin(t * .7 + p.a) - .3) * 3.3, 0, 1)), ala = (.1 + .75 * sin(t * p.v + p.a)) * (1 - plane) + (.16 + .05 * sin(t * 2 + p.a)) * plane; van.push([p.atras, u, z, l, lado, ala, -s, o]);
      });
      if (van.some((v) => v[0])) { for (const v of van) if (v[0]) paloma(...v); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; x.fill(mole); x.globalCompositeOperation = 'source-over'; }
      if (!cerca) humo(); for (const v of van) if (!v[0]) paloma(...v); x.globalAlpha = 1;
    }
    function paloma(_, u, z, l, lado, ala, giro, o) {
      x.globalAlpha = o; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = tinta(.85); x.lineWidth = max(.05, 1.05 * K.f); x.beginPath(); x.moveTo(u - l * lado, -z - l * ala); x.quadraticCurveTo(u - l * .4 * lado, -z - l * (.12 + ala * .55), u, -z); x.quadraticCurveTo(u + l * .4 * lado, -z - l * (.12 + ala * .55), u + l * lado, -z - l * ala); x.stroke();
      x.beginPath(); x.moveTo(u - giro * l * .22, -z + l * .02); x.lineTo(u + giro * l * .24, -z - l * .03); x.lineWidth = max(.085, 1.6 * K.f); x.stroke();
    }

    function dibujar(dt) {
      if (!V.armado) return; V.t += dt; color = noche ? NOCHE : DIA; papel = fondo;
      if (camara) { mirar(); const f = k / kFranja; if (f < .8 || f > 1.25) { esc = k * L.ancho / img.offsetWidth; franjear(); } else for (const n in franjas) franjas[n].K.f = (dpr > 1 ? dpr ** -.42 : 1) / k; ramear(); }
      else if ((revisado += dt) > 2) { revisado = 0; const antes = k; medir(); if (abs(k / antes - 1) > .12) { franjear(); if (k / arbolado > 1.35 || k / arbolado < .6) replantar(); } }
      const C = franjas.cielo; if (C && !C.vacia && seVe(-8, 23.4, 12, 32)) { usar(C); cielo(); } if (cerca) return;
      if (!portal && !franjas.fachada.vacia) persianas(dt); if (noche) prender(dt); if (seVe(0, .3, 1, 2.7)) abrir(dt); const S = franjas.vereda; if (!S.vacia && seVe(-18, 0, 18, 2)) { usar(S); caminar(dt); }
    }

    /* ---------------- se arma al acercarse, anda mientras se ve y suelta la memoria al alejarse */
    let arbolado = 0; const replantar = () => { bosque.style.opacity = 0; for (const a of anima) a.cancel(); for (const h of hojas) { if (h.width) h.width = 0; h.remove(); } anima = []; hojas = []; arbolado = k; if (!cerca) { luces(); plantar(); } };
    V.camara = camara; V.asomar = (si) => { for (const e of [vida, detras]) if (e) e.style.visibility = si ? '' : 'hidden'; }; V.armar = () => { if (V.armado || !V.listo || !V.cerca) return; mirarFondo(); if (!medir()) return; V.armado = true; color = noche ? NOCHE : DIA; papel = fondo; franjear(); replantar(); dibujar(0); requestAnimationFrame(() => { if (V.armado) vida.style.opacity = 1; if (V.armado && detras) detras.style.opacity = 1; }); V.andar(); };
    V.soltar = () => { if (!V.armado) return; V.armado = false; turnoArbol++; V.andar(); for (const a of anima) a.cancel(); for (const h of hojas) { if (h.width) h.width = 0; h.remove(); } for (const n in franjas) { franjas[n].c.width = 0; franjas[n].c.remove(); } anima = []; hojas = []; franjas = {}; ventanas = []; if (puerta.quien) puerta = { sigue: 4 }; vida.style.opacity = 0; if (detras) detras.style.opacity = 0; };
    V.andar = () => { const va = V.armado && V.visible && !quieto.matches && !document.hidden; if (va === V.a) return; V.a = va; for (const a of anima) va && (!camara || ramasVan) ? a.play() : a.pause(); if (va) latido.poner(V); else latido.sacar(V); }; let ramasVan = true; const ramear = () => { const ve = seVe(-18, 0, 18, 7.6); if (ve !== ramasVan) { ramasVan = ve; bosque.style.display = ve ? '' : 'none'; for (const a of anima) ve && V.a ? a.play() : a.pause(); } };
    V.otraVez = () => { if (V.armado) { V.soltar(); V.armar(); } };
    const cargo = () => { V.listo = true; V.armar(); }; if (!img.src || (img.complete && img.naturalWidth)) cargo(); else img.addEventListener('load', cargo, { once: true });
    let espera = 0; new ResizeObserver(() => { if (!V.armado) { V.armar(); return; } if (!medir()) { V.soltar(); return; } if (camara) return; franjear(); dibujar(0); clearTimeout(espera); espera = setTimeout(() => { if (V.armado && abs(k / arbolado - 1) > .06) replantar(); }, 200); }).observe(img);
    const foco = img.closest?.('.lamina') || img; foco.vivo = V; V.primero = !!foco.closest('.calco'); for (const o of [mira, asoma, llega_, seVa]) o.observe(foco); vivos.push(V);
  }

  const mira = new IntersectionObserver((es) => { for (const e of es) { e.target.vivo.visible = e.isIntersecting; e.target.vivo.andar(); } }, { rootMargin: '-1px 0px' });
  // lo que está armado pero lejos ni se compone: cada capa cuenta
  const asoma = new IntersectionObserver((es) => { for (const e of es) e.target.vivo.asomar(e.isIntersecting); }, { rootMargin: '40% 0px' });
  // de a uno por vez y en un hueco: armar un dibujo son unos cuantos milisegundos, y suele tocar con el dedo en movimiento
  const porArmar = [], enUnHueco = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 350 }) : (f) => setTimeout(f, 40);
  const vaciar = () => { if (porArmar.length) enUnHueco(() => { porArmar.shift().armar(); vaciar(); }); }, armarLuego = (V) => { if (V.armado || porArmar.includes(V)) return; if (V.visible) V.armar(); else if (porArmar.push(V) === 1) vaciar(); };
  document.addEventListener('hba:sigue', () => { for (const V of vivos) if (V.primero) { V.cerca = true; armarLuego(V); } });
  // se arma con una pantalla de margen y se suelta a las dos: así no se arma y desarma en el borde
  const llega_ = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.vivo.cerca = true; armarLuego(e.target.vivo); } }, { rootMargin: '100% 0px' });
  const seVa = new IntersectionObserver((es) => { for (const e of es) if (!e.isIntersecting) { e.target.vivo.cerca = false; e.target.vivo.soltar(); } }, { rootMargin: '200% 0px' });
  document.addEventListener('visibilitychange', () => { for (const v of vivos) v.andar(); }); quieto.addEventListener('change', () => { for (const v of vivos) { v.andar(); v.otraVez(); } });

  addEventListener('resize', () => { if (quieto.matches) requestAnimationFrame(() => { for (const v of vivos) if (v.camara && v.armado) v.dibujar(0); }); }); // quieto y todo, la lámina de la guía cambia de tamaño con la ventana

  function empezar() {
    for (const i of document.querySelectorAll('img[src*="/plano-"]')) montar(i, PLANO); for (const i of document.querySelectorAll('img[src*="/portal."]')) montar(i, PORTAL);
    // en la escritura, la cúpula del membrete es un fondo de CSS: la vida va en su mismo recuadro
    const h = document.querySelector('.legales .documento h2'); if (h) { const m = nuevo('span'); m.className = 'membrete'; h.append(m); montar(m, CUPULA); }
  }
  empezar();
})();
