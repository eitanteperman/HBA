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
    if (raiz.classList.contains('en-pasos')) return void (tramo = 0);                // de un paso a otro la página no se mueve a la vista: la barra tampoco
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
  if (atajo) { esconder(form, '-150px 0px -13% 0px'); esconder(uno('.cierre [data-wa]'), '-64px 0px -12px 0px', 1); esconder(uno('.calculadora .boton'), '-64px 0px -12px 0px', 1); esconder(uno('.deslizador'), '-64px 0px -110px 0px', 1); }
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
enlaces();
menuMovil();
formulario();
calculadora();
preguntas();
cartas();
barra();
alzado();
vida();
