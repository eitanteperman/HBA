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
  // lo que falta se marca en la hoja recién después del primer intento
  form.addEventListener('invalid', () => form.classList.add('revisado'), true);
  if (matchMedia('(max-width: 1023px) and (pointer: coarse)').matches) conElPulgar();
  estado();
  window.addEventListener('pageshow', estado);
}

/* ── El formulario en el teléfono: después de cada respuesta lo que sigue queda a la vista, y el teclado no tapa el campo ni el botón.
   No cambia qué se pide ni qué se manda ── */
function conElPulgar() {
  const form = uno('#form-prestamo'), f = form.elements, enviar = uno('[type=submit]', form), vista = window.visualViewport;
  const preguntas = [f.monto.closest('.campo'), ...todos('fieldset', form), uno('.campo--par', form)];
  const textos = [f.localidadOtro, f.nombre, f.telefono];
  const falta = (p) => todos('select, input', p).some((c) => !c.validity.valid);
  const vacio = (desde) => textos.slice(textos.indexOf(desde) + 1).find((c) => !c.value.trim());
  // baja lo justo para que el final de «el» se vea, sin que «desde» se meta debajo de la barra
  const asomar = (el, desde = el) => {
    const fondo = vista ? vista.offsetTop + vista.height : innerHeight, d = Math.min(el.getBoundingClientRect().bottom + 18 - fondo, desde.getBoundingClientRect().top - uno('.barra__in').offsetHeight - 12);
    if (d > 1) scrollBy({ top: d });
  };
  let toque = false, espera = 0;
  // el teclado ofrece «siguiente» mientras quede algo por escribir, y nombres con mayúscula y sin corrector
  const teclado = () => { for (const c of textos) c.enterKeyHint = vacio(c) ? 'next' : 'send'; f.nombre.autocapitalize = 'words'; f.nombre.setAttribute('autocorrect', 'off'); };
  form.addEventListener('pointerdown', () => { toque = true; clearTimeout(espera); teclado(); }, { passive: true });
  form.addEventListener('touchstart', () => {}, { passive: true });      // sin esto, Safari no muestra :active
  form.addEventListener('input', teclado);
  form.addEventListener('keydown', (e) => {
    toque = false;
    const sigue = e.key === 'Enter' && textos.includes(e.target) && vacio(e.target);
    if (sigue) { e.preventDefault(); sigue.focus(); }
  });
  form.addEventListener('change', (e) => {
    if (!toque || textos.includes(e.target) || document.activeElement === f.localidadOtro) return;
    const i = preguntas.findIndex((p) => p.contains(e.target)), aviso = uno('.aviso:not([hidden])', preguntas[i]), sigue = aviso || preguntas.slice(i + 1).find(falta);
    clearTimeout(espera);
    if (sigue) espera = setTimeout(() => (sigue === preguntas[3] ? asomar(enviar, sigue) : asomar(sigue)), 320);             // primero se ve el tilde
  });
  if (vista) vista.addEventListener('resize', () => {
    const c = document.activeElement;
    if (textos.includes(c)) asomar(c === f.localidadOtro ? c : enviar, c);
  });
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

/* ── Preguntas: se abre una por vez, sin que la que se tocó se vaya de la pantalla ── */
function preguntas() {
  const lista = todos('.pregunta button'), raiz = document.documentElement;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)'), chico = matchMedia('(max-width: 1023px)');
  const panelDe = (b) => document.getElementById(b.getAttribute('aria-controls')), abierta = (b) => b.getAttribute('aria-expanded') === 'true';
  let turno = 0;
  /* techo: el borde de abajo de la barra. Lo que una respuesta tenga escondido más arriba se saca de una vez y la página se corre lo
     mismo en ese mismo cuadro: no se nota, y al cerrarse nunca se lleva para arriba la pregunta que se está abriendo.
     Devuelve cuánto se va a mover todavía lo que está debajo */
  function mover(b, abrir, techo) {
    if (abierta(b) === abrir) return 0;
    const panel = panelDe(b), hoja = panel.firstElementChild, r = panel.getBoundingClientRect();
    b.setAttribute('aria-expanded', abrir);
    b.closest('.pregunta').classList.toggle('abierta', abrir);
    const escondido = abrir ? 0 : Math.min(r.height, Math.max(0, techo - r.top)), desde = r.height - escondido, anima = !quieto.matches && panel.animate && (abrir || desde > 1);
    if (panel.animate) panel.getAnimations().forEach((a) => a.cancel());
    panel.hidden = !abrir && !anima;
    hoja.style.marginTop = escondido && anima ? -escondido + 'px' : '';
    const hasta = abrir ? hoja.offsetHeight : 0;
    if (anima) panel.animate({ height: [desde + 'px', hasta + 'px'] }, { duration: abrir ? 300 : 240, easing: 'cubic-bezier(.2,.7,.2,1)' }).onfinish = () => { panel.hidden = !abierta(b); hoja.style.marginTop = ''; };
    if (escondido) scrollBy({ top: -escondido, behavior: 'instant' });
    return hasta - (anima ? desde : 0);
  }
  for (const b of lista) b.addEventListener('click', () => {
    const abrir = !abierta(b), aire = getComputedStyle(raiz), techo = parseFloat(aire.scrollPaddingTop) || 0, piso = innerHeight - (parseFloat(aire.scrollPaddingBottom) || 0);
    // de no correr la página se ocupa mover(): si además lo hiciera el navegador, se correría dos veces
    raiz.style.overflowAnchor = 'none'; clearTimeout(turno); turno = setTimeout(() => { raiz.style.overflowAnchor = ''; }, 400);
    let sube = 0;
    lista.forEach((o) => { if (o !== b) { const d = mover(o, false, techo); if (lista.indexOf(o) < lista.indexOf(b)) sube += d; } });
    mover(b, abrir, techo);
    if (!abrir || !chico.matches) return;
    // en el teléfono, si la respuesta quedaría detrás del botón fijo, la página se acomoda lo justo para leerla
    const fila = b.getBoundingClientRect(), falta = Math.min(fila.bottom + sube + panelDe(b).firstElementChild.offsetHeight - piso, fila.top + sube - techo);
    if (falta > 1) scrollBy({ top: falta, behavior: quieto.matches ? 'instant' : 'smooth' });
  });
}

/* ── Testimonios: en el teléfono se pasan de costado; con el teclado también se tiene que poder llegar ── */
function cartas() {
  const fila = uno('.testimonios__hojas'), chico = matchMedia('(max-width: 1023px)');
  if (!fila) return;
  const datos = { tabindex: '0', role: 'group', 'aria-labelledby': 'testimonios-titulo' };
  const poner = () => { for (const a in datos) chico.matches ? fila.setAttribute(a, datos[a]) : fila.removeAttribute(a); };
  poner();
  if (chico.addEventListener) chico.addEventListener('change', poner);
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
  if (atajo) { esconder(form, '-150px 0px -13% 0px'); esconder(uno('.cierre [data-wa]'), '-64px 0px -12px 0px', 1); esconder(uno('.calculadora .boton'), '-64px 0px -12px 0px', 1); }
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

/* ── Lo que le da vida a la página se pide cuando ya se ve y responde: primero la maqueta; con todo cargado, los dibujos y las fotos ── */
function vida() {
  const raiz = document.documentElement, pedir = (cual) => import('/assets/js/' + cual + '.js');
  // si la maqueta no llega, quedan las fotos
  if (uno('.escena') && raiz.classList.contains('va-3d')) requestAnimationFrame(() => setTimeout(() => pedir('historia').catch(() => raiz.classList.remove('va-3d'))));
  const demas = () => setTimeout(() => {
    if (uno('img[src*="/plano-"], img[src*="/portal."], .legales .documento')) pedir('dibujo-vivo').catch(() => {});
    if (uno('.requisitos__foto, .entrada__foto, .salida__foto')) pedir('foto-viva').catch(() => {});
  }, 150);
  document.readyState === 'complete' ? demas() : addEventListener('load', demas, { once: true });
}

addEventListener('load', () => setTimeout(() => document.documentElement.classList.add('suave'), 300));
menuMovil();
formulario();
calculadora();
preguntas();
cartas();
barra();
alzado();
vida();
