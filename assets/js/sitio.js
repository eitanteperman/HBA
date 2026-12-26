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

/* ── Moverse por la página ──
   De cerca se llega deslizando; de lejos, directo: miles de píxeles deslizando son una eternidad, y más en el teléfono.
   Antes de saltar se anota el lugar, así Atrás devuelve ahí (solo, el navegador vuelve al comienzo de la sección) */
const enTelefono = matchMedia('(max-width: 1023px)');
const quedaLejos = (el) => Math.abs(el.getBoundingClientRect().top) > innerHeight * (enTelefono.matches ? 1.2 : 3);
const anotar = () => history.replaceState({ y: Math.round(scrollY) }, '');
let suaviza = 0;
function directo() {
  const raiz = document.documentElement;
  if (!suaviza && !raiz.classList.contains('suave')) return;
  raiz.classList.remove('suave'); clearTimeout(suaviza);
  suaviza = setTimeout(() => { suaviza = 0; raiz.classList.add('suave'); }, 250);
}
function enlaces() {
  // en Safari los estados :active del dedo existen sólo si alguien escucha el toque
  document.addEventListener('touchstart', () => {}, { passive: true });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href*="#"]');
    if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || a.origin + a.pathname !== location.origin + location.pathname) return;
    const destino = document.getElementById(a.hash.slice(1));
    if (!destino) return;
    if (a.hash !== location.hash) anotar();
    if (quedaLejos(destino)) directo();
  });
  addEventListener('popstate', (e) => {
    directo();
    const y = e.state && e.state.y; if (y === undefined || y === null) return;
    const volver = () => { if (Math.abs(scrollY - y) > 1) scrollTo({ top: y, behavior: 'instant' }); };
    volver(); requestAnimationFrame(volver);
  });
}

/* ── Formulario ── */
function goToLoanForm() {
  const hoja = uno('#consultar'), lejos = quedaLejos(hoja);
  if (lejos) { anotar(); history.pushState(null, ''); }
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

/* ── Calculadora: cuánto se puede pedir según el valor de la propiedad y el destino. No registra nada ni cambia el mensaje ── */
function calculadora() {
  const barra = uno('#c-propiedad');
  if (!barra) return;
  // de a cinco mil hasta 200.000 y de a diez mil hasta 600.000
  const valores = [];
  for (let v = 20000; v <= 600000; v += v < 200000 ? 5000 : 10000) valores.push(v);
  const usd = (n) => 'USD ' + String(n).replace(/\B(?=(\d{3})+$)/g, '.');
  const seccion = uno('.calculadora'), destino = uno('.destino'), pedido = uno('#c-pedido'), valor = uno('#c-valor'), rotulo = uno('.obra__45'), monto = uno('#f-monto');
  const tope = () => +uno('input:checked', destino).value;
  // siempre para abajo, a cientos: nunca se promete de más
  const hasta = () => Math.floor(valores[barra.value] * tope() / 10000) * 100;
  barra.max = valores.length - 1;
  barra.disabled = destino.disabled = false;
  function mostrar(e) {
    const v = valores[barra.value], t = tope(), m = hasta();
    // al arrastrar, el lector de pantalla ya lee el monto en la barra; al cambiar el destino, lo lee del billete
    pedido.setAttribute('aria-live', e && e.type === 'change' ? 'polite' : 'off');
    valor.textContent = usd(v); pedido.textContent = usd(m); rotulo.textContent = t + '%';
    barra.setAttribute('aria-valuetext', `${usd(v)}. Podés pedir hasta ${usd(m)}`);
    seccion.style.setProperty('--p', barra.value / barra.max);
    seccion.style.setProperty('--tope', t / 100);
    seccion.style.setProperty('--e', (0.66 + 0.34 * Math.sqrt((v - 20000) / 580000)).toFixed(4));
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
  const boton = uno('.hamburguesa'), panel = uno('#menu-movil'), cabeza = uno('.barra');
  if (!boton || !panel) return;
  const resto = todos('main, footer, .saltar, .a-un-toque');
  let vigia = null;                                          // el botón (o el gesto) Atrás de Android cierra el menú, no la página
  menu = (abrir) => {
    if (abrir !== panel.hidden) return;
    panel.hidden = !abrir;
    boton.setAttribute('aria-expanded', abrir);
    boton.setAttribute('aria-label', abrir ? 'Cerrar menú' : 'Abrir menú');
    cabeza.classList.toggle('con-menu', abrir);
    document.documentElement.classList.toggle('menu-abierto', abrir);
    for (const e of resto) e.inert = abrir;
    if (vigia) { vigia.destroy(); vigia = null; }
    if (abrir) { panel.scrollTop = 0; if (window.CloseWatcher) { vigia = new CloseWatcher(); vigia.onclose = () => menu(false); } }
  };
  boton.addEventListener('click', () => menu(panel.hidden));
  for (const algo of ['popstate', 'pagehide']) addEventListener(algo, () => menu(false));
  if (enTelefono.addEventListener) enTelefono.addEventListener('change', () => menu(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { menu(false); boton.focus(); } });
  cabeza.addEventListener('focusout', (e) => { if (e.relatedTarget && !e.relatedTarget.closest('.barra')) menu(false); });
  // al elegir se cierra; al tocar fuera de los renglones, también
  document.addEventListener('click', (e) => { if (!panel.hidden && !e.target.closest('.barra button')) menu(false); });
  // la página de atrás no se mueve
  cabeza.addEventListener('touchmove', (e) => { if (!panel.hidden && e.cancelable && (!panel.contains(e.target) || panel.scrollHeight <= panel.clientHeight + 1)) e.preventDefault(); }, { passive: false });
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
  const b = uno('.barra'), raiz = document.documentElement;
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

  /* dónde estoy: la sección que se está leyendo queda marcada en los menús y, en el teléfono, escrita debajo del nombre.
     Los nombres salen de los propios enlaces: los del menú o, en la guía y los legales, los del índice */
  const cartel = document.createElement('span');
  cartel.className = 'marca__donde'; cartel.setAttribute('aria-hidden', 'true'); uno('.marca').append(cartel);
  const propios = (s) => todos(s).filter((a) => a.getAttribute('href')[0] === '#');
  const lugares = (propios('.menu-movil a:not(.boton)').length ? propios('.menu-movil a:not(.boton)') : propios('.indice > ol > li > a'))
    .map((a) => ({ id: a.hash.slice(1), nombre: a.textContent.trim(), destino: document.getElementById(a.hash.slice(1)), y: 0 })).filter((l) => l.destino);
  const menus = propios('.barra nav a');
  let aca, fondo = 0;
  const medir = () => {
    fondo = raiz.scrollHeight - innerHeight;
    for (const l of lugares) l.y = l.destino.getBoundingClientRect().top + scrollY;
    alBajar();
  };
  const ubicar = (y) => {
    let l; const linea = y + innerHeight * 0.4;
    for (const x of lugares) if (x.y <= linea) l = x;
    if (l === aca) return;
    aca = l;
    for (const a of menus) a.hash === '#' + (l && l.id) ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    const decir = l && l.id !== 'inicio';
    if (decir) cartel.textContent = l.nombre;
    b.classList.toggle('con-lugar', !!decir);
  };

  // en el teléfono la barra se corre al bajar y vuelve al subir
  let fija = null, bajo = null, antes = 0, tramo = 0;
  function alBajar() {
    const y = Math.max(0, Math.min(scrollY, fondo)), d = y - antes; antes = y;      // el rebote del final no cuenta
    const f = y > 24; if (f !== fija) b.classList.toggle('es-fija', (fija = f));
    const o = y > innerHeight * 0.7; if (o !== bajo) raiz.classList.toggle('bajo', (bajo = o));
    ubicar(y);
    if (!d) return;
    tramo = d * tramo > 0 ? tramo + d : d;
    if (y < 90 || Math.abs(d) > innerHeight * 0.8) { tramo = 0; b.classList.remove('escondida'); }       // arriba de todo, o si se llegó de un salto: a la vista
    else if (tramo > 24) b.classList.add('escondida');
    else if (tramo < (raiz.classList.contains('viajando') ? -64 : -20)) b.classList.remove('escondida'); // los acomodos chicos no la llaman
  }
  addEventListener('scroll', alBajar, { passive: true });
  addEventListener('resize', medir);
  addEventListener('load', medir);
  if ('ResizeObserver' in window) new ResizeObserver(medir).observe(document.body);   // avisa también la primera vez, con la página ya acomodada
  uno('.marca').addEventListener('focus', () => b.classList.remove('escondida'));

  // con el teclado abierto el botón fijo no estorba
  if (window.visualViewport) visualViewport.addEventListener('resize', () => { if (atajo) atajo.classList.toggle('con-teclado', visualViewport.height * visualViewport.scale < innerHeight - 140); });

  const atajo = uno('.a-un-toque'), form = uno('#consultar');
  if (atajo) mirar(atajo, 95, 4.5);
  // se esconde mientras se ve el formulario o el botón del cierre: nunca dos veces el mismo
  const visibles = new Set();
  const esconder = (el, rootMargin, threshold = 0) => el && new IntersectionObserver((es) => {
    es[es.length - 1].isIntersecting ? visibles.add(el) : visibles.delete(el);
    atajo.classList.toggle('escondido', visibles.size > 0);
  }, { rootMargin, threshold }).observe(el);
  if (atajo) { esconder(form, '-150px 0px -30% 0px'); esconder(uno('.cierre [data-wa]'), '-64px 0px -12px 0px', 1); esconder(uno('.calculadora .boton'), '-64px 0px -12px 0px', 1); }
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
    n.nota.addEventListener('pointerenter', () => marcar(true));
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
  const prender = () => {
    dibujo.classList.toggle('lista', img.complete);
    if (img.complete && cerca) notas.forEach((n, i) => setTimeout(() => { n.guia.classList.add('prendida'); n.luz.classList.add('prendida'); }, 140 * i));
  };
  img.addEventListener('load', prender);
  prender();
  new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { cerca = true; prender(); io.disconnect(); } }, { rootMargin: '0px 0px -84% 0px' }).observe(seccion);
}

addEventListener('load', () => setTimeout(() => document.documentElement.classList.add('suave'), 300));
enlaces();
menuMovil();
formulario();
calculadora();
preguntas();
barra();
alzado();
