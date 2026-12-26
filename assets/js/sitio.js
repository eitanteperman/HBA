/* Comportamiento común del sitio: formulario, menú, preguntas y barra. */
'use strict';

const WA_NUMBER = '5491178229764';

function buildWAUrl(text) {
  return 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(text);
}

/* ── Google Ads: la consulta se registra en el momento de continuar por WhatsApp ── */
const ADS_ID = 'AW-18464154836';
const ADS_LEAD_LABEL = 'u4BhCOLqs4gdENTJsuRE';
function trackLead(source, channel) {
  if (typeof gtag !== 'function') return;
  gtag('event', 'generate_lead', { lead_source: source, method: channel });
  if (ADS_LEAD_LABEL) gtag('event', 'conversion', { send_to: ADS_ID + '/' + ADS_LEAD_LABEL });
}

const uno = (s, r = document) => r.querySelector(s);
const todos = (s, r = document) => [...r.querySelectorAll(s)];

/* ── Formulario ── */
function goToLoanForm() {
  const hoja = uno('#consultar'), lejos = Math.abs(hoja.getBoundingClientRect().top) > innerHeight * 3;
  hoja.scrollIntoView({ block: 'start', behavior: lejos ? 'instant' : 'auto' });
  uno('#loan-form-heading').focus({ preventScroll: true });
}

function formulario() {
  const form = uno('#form-prestamo');
  if (!form) return;
  const f = form.elements;
  const otro = uno('#campo-otro');
  const aviso = uno('#aviso-garantia');
  const botones = todos('[data-wa]');

  const sinGarantia = () => f.garantia.value === 'No tengo';

  function estado() {
    const sin = sinGarantia();
    aviso.hidden = !sin;
    for (const b of botones) {
      b.disabled = sin;
      if (b.dataset.wa !== 'enviar') sin ? (b.title = 'Solo préstamos con propiedad como garantía') : b.removeAttribute('title');
    }
    const esOtro = f.localidad.value === 'Otro';
    otro.hidden = !esOtro;
    f.localidadOtro.required = esOtro;
    // la maqueta prende una ventana por cada dato que ya está
    const listas = [f.monto.value, f.garantia.value && !sin, f.localidad.value, f.nombre.value.trim(), f.telefono.value.trim()].map(Boolean);
    document.dispatchEvent(new CustomEvent('hba:respuestas', { detail: listas }));
  }

  function zona() {
    return f.localidad.value === 'Otro' ? 'Otro: ' + (f.localidadOtro.value.trim() || '-') : f.localidad.value || '-';
  }

  function mensaje() {
    return [
      'Hola, consulto desde la web de Hipotecas Buenos Aires:',
      '• Monto: ' + (f.monto.value || '-'),
      '• Garantía: ' + (f.garantia.value || '-'),
      '• Zona: ' + zona(),
      '• Nombre: ' + (f.nombre.value || '-'),
      '• Teléfono: ' + (f.telefono.value || '-'),
    ].join('\n');
  }

  form.addEventListener('change', (e) => {
    estado();
    if (e.target.name === 'localidad' && e.target.value === 'Otro') f.localidadOtro.focus();
  });
  form.addEventListener('input', estado);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (sinGarantia() || !form.reportValidity()) return;
    trackLead('hero', 'whatsapp');
    window.open(buildWAUrl(mensaje()), '_blank', 'noopener');
  });
  for (const b of botones) if (b.dataset.wa !== 'enviar') b.addEventListener('click', () => { menu(false); goToLoanForm(); });
  estado();
  window.addEventListener('pageshow', estado);
}

/* ── El deslizador del teléfono: una perilla dibujada que va pegada al dedo. La barra de verdad queda debajo, para el teclado y el lector.
   Se agarra de cualquier punto del renglón (en Safari la original solo se deja mover desde la perilla), y en cada movimiento nada cambia de tamaño: solo se corre ── */
function deslizador(barra) {
  const caja = barra.parentElement, angosto = matchMedia('(max-width: 1023px)'), BORDE = 17;   // BORDE: medio ancho de la perilla
  caja.insertAdjacentHTML('beforeend', '<i class="deslizador__riel"><i></i></i><i class="deslizador__carro"><i></i></i>');
  const lleno = uno('.deslizador__riel i', caja), carro = uno('.deslizador__carro', caja);
  const poner = (p) => { p = p.toFixed(4); barra.style.setProperty('--p', p); carro.style.transform = `translateX(calc(${p} * (100% - 34px)))`; lleno.style.transform = `translateX(calc(${p} * (100% - 34px) + 17px - 100%))`; }, correr = () => { if (!toque || !toque.va) poner(barra.value / barra.max); };
  let toque = null;
  const mover = (x) => {
    const p = Math.min(1, Math.max(0, (x - toque.desde) / toque.ancho)), n = Math.round(p * barra.max);
    poner(p);
    if (n !== +barra.value) { barra.value = n; barra.dispatchEvent(new Event('input', { bubbles: true })); }
  };
  const arrancar = () => { toque.va = true; caja.classList.add('arrastra'); };
  const soltar = () => { toque = null; caja.classList.remove('arrastra'); correr(); };
  caja.addEventListener('pointerdown', (e) => {
    if (!angosto.matches || !e.isPrimary || e.button || barra.disabled) return;
    const r = caja.getBoundingClientRect(), ancho = r.width - 2 * BORDE, desde = r.left + BORDE, corrida = e.clientX - desde - (barra.value / barra.max) * ancho, agarra = Math.abs(corrida) < 32;
    // si se la toma de costado, la perilla no salta: guarda la distancia con el dedo
    toque = { x: e.clientX, y: e.clientY, ancho, desde: desde + (agarra ? corrida : 0), va: false };
    if (agarra || e.pointerType === 'mouse') { arrancar(); caja.setPointerCapture(e.pointerId); if (!agarra) mover(e.clientX); }
  });
  caja.addEventListener('pointermove', (e) => {
    if (!toque || !e.isPrimary) return;
    const dx = Math.abs(e.clientX - toque.x);
    if (!toque.va && dx > 3 && dx > Math.abs(e.clientY - toque.y)) arrancar();
    if (toque.va) mover(e.clientX);
  });
  caja.addEventListener('pointerup', (e) => { if (!toque || !e.isPrimary) return; if (!toque.va) mover(toque.x); soltar(); });   // un toque en el renglón la trae hasta ahí
  caja.addEventListener('pointercancel', () => { if (toque) soltar(); });
  // mientras se arrastra, la página no se mueve aunque el dedo suba o baje
  caja.addEventListener('touchmove', (e) => { if (toque && toque.va && e.cancelable) e.preventDefault(); }, { passive: false });
  caja.addEventListener('mousedown', (e) => { if (!angosto.matches) return; e.preventDefault(); barra.focus({ preventScroll: true }); });
  return correr;
}

/* ── Calculadora: cuánto se puede pedir según el valor de la propiedad y el destino. No registra nada ni cambia el mensaje ── */
function calculadora() {
  const barra = uno('#c-propiedad');
  if (!barra) return;
  // de a cinco mil hasta 200.000 y de a diez mil hasta 600.000
  const valores = [];
  for (let v = 20000; v <= 600000; v += v < 200000 ? 5000 : 10000) valores.push(v);
  const usd = (n) => 'USD ' + String(n).replace(/\B(?=(\d{3})+$)/g, '.');
  const obra = uno('.obra'), destino = uno('.destino'), pedido = uno('#c-pedido'), valor = uno('#c-valor'), rotulo = uno('.obra__45'), monto = uno('#f-monto');
  const tope = () => +uno('input:checked', destino).value;
  // siempre para abajo, a cientos: nunca se promete de más
  const hasta = () => Math.floor(valores[barra.value] * tope() / 10000) * 100;
  barra.max = valores.length - 1;
  const correr = deslizador(barra);
  barra.disabled = destino.disabled = false;
  function mostrar(e) {
    const v = valores[barra.value], t = tope(), m = hasta();
    // al arrastrar, el lector de pantalla ya lee el monto en la barra; al cambiar el destino, lo lee del billete
    pedido.setAttribute('aria-live', e && e.type === 'change' ? 'polite' : 'off');
    valor.textContent = usd(v); pedido.textContent = usd(m); rotulo.textContent = t + '%';
    barra.setAttribute('aria-valuetext', `${usd(v)}. Podés pedir hasta ${usd(m)}`);
    correr();
    obra.style.setProperty('--tope', t / 100);
    obra.style.setProperty('--e', (0.66 + 0.34 * Math.sqrt((v - 20000) / 580000)).toFixed(4));
  }
  barra.addEventListener('input', mostrar);
  destino.addEventListener('change', mostrar);
  // al consultar, el formulario ya queda en el rango del monto
  uno('[data-wa="calculadora"]').addEventListener('click', () => {
    const m = hasta();
    monto.selectedIndex = m <= 15000 ? 1 : m <= 50000 ? 2 : 3;
    monto.dispatchEvent(new Event('change', { bubbles: true }));
  });
  mostrar();
  window.addEventListener('pageshow', mostrar);
}

/* ── Menú del teléfono ── */
let menu = () => {};
function menuMovil() {
  const boton = uno('.hamburguesa');
  const panel = uno('#menu-movil');
  if (!boton || !panel) return;
  menu = (abrir) => {
    boton.setAttribute('aria-expanded', abrir);
    boton.setAttribute('aria-label', abrir ? 'Cerrar menú' : 'Abrir menú');
    panel.hidden = !abrir;
    uno('.barra').classList.toggle('con-menu', abrir);
  };
  boton.addEventListener('click', () => menu(panel.hidden));
  uno('.barra').addEventListener('focusout', (e) => { if (!panel.hidden && e.relatedTarget && !e.relatedTarget.closest('.barra')) menu(false); });
  panel.addEventListener('click', (e) => { if (e.target.closest('a')) menu(false); });
  document.addEventListener('click', (e) => { if (!panel.hidden && !e.target.closest('.barra')) menu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { menu(false); boton.focus(); } });
}

/* ── Preguntas: se abre una por vez ── */
function preguntas() {
  const lista = todos('.pregunta button');
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  function mover(b, abrir) {
    const panel = document.getElementById(b.getAttribute('aria-controls'));
    if ((b.getAttribute('aria-expanded') === 'true') === abrir) return;
    b.setAttribute('aria-expanded', abrir);
    b.closest('.pregunta').classList.toggle('abierta', abrir);
    if (quieto.matches || !panel.animate) { panel.hidden = !abrir; return; }
    const desde = panel.hidden ? 0 : panel.offsetHeight;
    panel.hidden = false;
    panel.getAnimations().forEach((a) => a.cancel());
    const hasta = abrir ? panel.scrollHeight : 0;
    panel.animate({ height: [desde + 'px', hasta + 'px'] }, { duration: abrir ? 420 : 280, easing: 'cubic-bezier(.2,.7,.2,1)' }).onfinish = () => { panel.hidden = b.getAttribute('aria-expanded') !== 'true'; };
  }
  for (const b of lista) b.addEventListener('click', () => {
    const abrir = b.getAttribute('aria-expanded') !== 'true';
    for (const o of lista) mover(o, o === b && abrir);
  });
}

/* ── La barra toma el color de lo que tiene debajo; el botón del teléfono se esconde sobre el formulario ── */
function barra() {
  const b = uno('.barra');
  if (!b || !('IntersectionObserver' in window)) return;
  // qué hay debajo de una línea de la pantalla: papel o noche
  const mirar = (el, arriba, abajo) => {
    const debajo = new Set();
    const io = new IntersectionObserver((es) => {
      for (const e of es) e.isIntersecting ? debajo.add(e.target) : debajo.delete(e.target);
      el.classList.toggle('es-papel', debajo.size > 0);
    }, { rootMargin: `-${arriba}% 0px -${abajo}% 0px` });
    todos('.papel, .calco, .ventajas').forEach((p) => io.observe(p));
  };
  mirar(b, 4, 95.5);
  let fija = null;
  let bajo = null;
  const alBajar = () => {
    const f = scrollY > 24; if (f !== fija) b.classList.toggle('es-fija', (fija = f));
    const o = scrollY > innerHeight * 0.7; if (o !== bajo) document.documentElement.classList.toggle('bajo', (bajo = o));
  };
  addEventListener('scroll', alBajar, { passive: true });
  alBajar();

  const atajo = uno('.a-un-toque'), form = uno('#consultar');
  if (atajo) mirar(atajo, 95, 4.5);
  // se esconde mientras se ve el formulario o el botón del cierre: nunca dos veces el mismo
  const visibles = new Set();
  const esconder = (el, rootMargin, threshold = 0) => el && new IntersectionObserver((es) => {
    es[es.length - 1].isIntersecting ? visibles.add(el) : visibles.delete(el);
    atajo.classList.toggle('escondido', visibles.size > 0);
  }, { rootMargin, threshold }).observe(el);
  if (atajo) { esconder(form, '-150px 0px -30% 0px'); esconder(uno('.cierre [data-wa]'), '-64px 0px -12px 0px', 1); esconder(uno('.calculadora .boton'), '-64px 0px -12px 0px', 1); esconder(uno('.deslizador'), '-64px 0px -110px 0px', 1); }
}

/* ── El alzado en el teléfono: las letras rodean al edificio y abajo va la ventaja elegida. Se elige tocando una letra o corriendo el texto
   con el dedo, y su ventana se prende. Las seis siguen escritas en la página, una detrás de la otra: acá no se esconde ni se copia nada ── */
function lamina(seccion, notas) {
  const lista = uno('.notas', seccion), chico = matchMedia('(max-width: 599px) and (min-height: 501px)'), quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const marcas = document.createElement('div');
  marcas.className = 'marcas'; marcas.setAttribute('role', 'group'); marcas.setAttribute('aria-label', 'Ventajas señaladas en el edificio');
  for (const n of notas) {
    const letra = n.nota.dataset.abertura;
    marcas.insertAdjacentHTML('beforeend', `<i data-abertura="${letra}"></i><button type="button" data-abertura="${letra}"><b>${letra.toUpperCase()}</b></button>`);
    n.boton = marcas.lastChild; n.guiaChica = n.boton.previousSibling;
    n.boton.setAttribute('aria-label', `${letra.toUpperCase()}: ${uno('h3', n.nota).textContent}`);
  }
  lista.before(marcas);
  let elegida = null, destino = null, llego = false;
  const elegir = (n) => {
    if (n === elegida) return;
    for (const o of notas) { const si = o === n; for (const e of [o.nota, o.luz, o.boton, o.guiaChica]) e.classList.toggle('elegida', si); si ? o.boton.setAttribute('aria-current', 'true') : o.boton.removeAttribute('aria-current'); }
    elegida = n;
  };
  const llevar = (n) => { destino = n; elegir(n); lista.scrollTo({ left: n.nota.offsetLeft - notas[0].nota.offsetLeft, behavior: quieto.matches ? 'instant' : 'smooth' }); };
  for (const n of notas) { n.boton.addEventListener('click', () => llevar(n)); n.nota.addEventListener('click', () => { if (chico.matches && n !== elegida) llevar(n); }); }
  // manda la que está en el medio del renglón; en un viaje largo, las que se cruzan no se prenden. Y la que viene se escribe apenas asoma
  const alMedio = new Set();
  const medio = new IntersectionObserver((es) => {
    for (const e of es) { const n = notas.find((o) => o.nota === e.target); e.isIntersecting ? alMedio.add(n) : alMedio.delete(n); }
    if (destino) { if (!alMedio.has(destino)) return; destino = null; }
    if (alMedio.size && !alMedio.has(elegida)) elegir([...alMedio][0]);
  }, { root: lista, rootMargin: '0px -49% 0px -49%' });
  const asoma = new IntersectionObserver((es) => { for (const e of es) e.target.classList.toggle('asoma', e.intersectionRatio >= 0.3); }, { root: lista, threshold: 0.31 });
  for (const f of ['touchstart', 'wheel', 'keydown']) lista.addEventListener(f, () => { destino = null; }, { passive: true });
  const armar = () => {
    if (chico.matches) { lista.tabIndex = 0; for (const n of notas) { medio.observe(n.nota); asoma.observe(n.nota); } elegir(elegida || notas[0]); } else { lista.removeAttribute('tabindex'); lista.scrollLeft = 0; medio.disconnect(); asoma.disconnect(); }
  };
  chico.addEventListener('change', armar);
  armar();
  // al llegar, las letras aparecen de a una y el renglón se asoma un poco: se corre con el dedo
  return () => {
    if (llego) return; llego = true;
    marcas.classList.add('prendida');
    setTimeout(() => {
      if (!chico.matches || quieto.matches || elegida !== notas[0] || lista.scrollLeft > 2) return;
      const segunda = notas[1].nota; segunda.classList.add('asoma'); setTimeout(() => { if (elegida === notas[0] && lista.scrollLeft < 2) segunda.classList.remove('asoma'); }, 950);
      for (const n of notas) n.nota.animate({ transform: ['none', 'translateX(-34px)', 'none'], easing: ['cubic-bezier(.3,0,.3,1)', 'cubic-bezier(.3,0,.2,1)'] }, 1300);
    }, 1100);
  };
}

/* ── El alzado: cada ventaja señala su abertura en el dibujo ── */
function alzado() {
  const seccion = uno('.ventajas'), dibujo = uno('.calco__dibujo'), svg = uno('.guias');
  if (!seccion || !dibujo) return;
  const notas = todos('.nota', seccion).map((nota) => ({ nota, luz: uno('.luz--' + nota.dataset.abertura, dibujo), guia: null }));
  const NS = 'http://www.w3.org/2000/svg';
  for (const n of notas) {
    n.guia = document.createElementNS(NS, 'g');
    n.guia.append(document.createElementNS(NS, 'path'), document.createElementNS(NS, 'circle'));
    n.guia.firstChild.setAttribute('pathLength', '1'); n.guia.lastChild.setAttribute('r', '3.6');
    svg.append(n.guia);
    const marcar = (si) => { n.luz.classList.toggle('marcada', si); n.guia.classList.toggle('marcada', si); };
    n.nota.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') marcar(true); });
    n.nota.addEventListener('pointerleave', () => marcar(false));
  }
  function trazar() {
    if (!svg.getClientRects().length) return;
    const medio = seccion.clientWidth / 2;
    for (const n of notas) {
      const t = uno('h3', n.nota), izq = n.nota.offsetLeft + n.nota.offsetParent.offsetLeft * (n.nota.offsetParent !== seccion) < medio;
      const rango = document.createRange(); rango.selectNodeContents(t);
      const s = seccion.getBoundingClientRect(), r = rango.getBoundingClientRect(), linea = rango.getClientRects()[0] || r;
      const x0 = izq ? linea.right - s.left + 12 : r.left - s.left - 12, y0 = linea.top + linea.height * 0.56 - s.top;
      const xl = dibujo.offsetLeft + n.luz.offsetLeft + (izq ? 0 : n.luz.offsetWidth), yl = dibujo.offsetTop + n.luz.offsetTop + n.luz.offsetHeight * 0.5;
      const quiebre = izq ? Math.max(x0 + 16, xl - Math.abs(yl - y0) * 0.9 - 6) : Math.min(x0 - 16, xl + Math.abs(yl - y0) * 0.9 + 6);
      n.guia.firstChild.setAttribute('d', `M${x0.toFixed(1)} ${y0.toFixed(1)}H${quiebre.toFixed(1)}L${xl.toFixed(1)} ${yl.toFixed(1)}`);
      n.guia.lastChild.setAttribute('cx', xl.toFixed(1)); n.guia.lastChild.setAttribute('cy', yl.toFixed(1));
    }
  }
  trazar();
  if ('ResizeObserver' in window) new ResizeObserver(trazar).observe(seccion);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(trazar);
  // las letras esperan al dibujo; y cuando la lámina terminó de apoyarse, las guías se trazan de a una
  const img = uno('img', dibujo);
  let cerca = false;
  const alLlegar = lamina(seccion, notas);
  const prender = () => {
    dibujo.classList.toggle('lista', img.complete);
    if (img.complete && cerca) alLlegar();
    if (img.complete && cerca) notas.forEach((n, i) => setTimeout(() => { n.guia.classList.add('prendida'); n.luz.classList.add('prendida'); }, 140 * i));
  };
  img.addEventListener('load', prender);
  prender();
  new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { cerca = true; prender(); io.disconnect(); } }, { rootMargin: '0px 0px -84% 0px' }).observe(seccion);
}

addEventListener('load', () => setTimeout(() => document.documentElement.classList.add('suave'), 300));
menuMovil();
formulario();
calculadora();
preguntas();
barra();
alzado();
