/*
 * Las capas de viva.py para las fotos de la guía, que no salen de Blender sino del visor de la página:
 * la foto, el mismo encuadre sin copas ni gente, la silueta de las copas, y todo con las luces apagadas y las persianas levantadas.
 *
 *   node viva.js <url> <carpeta> [guia-noche,…]
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const [, , url = 'http://localhost:8000/', carpeta = '/tmp/viva', cuales = ''] = process.argv;
const tomas = JSON.parse(fs.readFileSync(path.join(__dirname, 'fotos.json'), 'utf8')).filter((t) => (cuales ? cuales.split(',').includes(t.nombre) : /^guia-/.test(t.nombre)));

/* el visor, con una perilla más: qué capa se dibuja (0 la foto, 1 sin copas ni gente, 2 las copas en blanco sobre negro) */
function conCapas(js) {
  const cambiar = (a, b, veces = 1) => { if (js.split(a).length !== veces + 1) throw new Error('visor.js cambió: ' + a); js = js.split(a).join(b); };
  const v = js.indexOf('const V_V'), antes = js.slice(0, v); js = js.slice(v);
  cambiar('v_d = dot(v_p - u_ojo, u_eje);\n}`;\n\nconst F_V', 'v_d = dot(v_p - u_ojo, u_eje);\n  bool tronco = m == 13; if (u_capa == 1 && tronco) gl_Position = vec4(3., 3., 3., 1.); if (u_capa == 2) v_e = tronco ? 2. : -1.;\n}`;\n\nconst F_V');
  cambiar('out vec3 v_alb; out float v_on, v_e;', 'out vec3 v_alb; out float v_on, v_e; uniform int u_capa;');
  cambiar('+ v_e * vec3(5.5, 3.5, 1.7);\n  o_c = vec4(agx(c * u_exp), coc(v_d));', '+ v_e * vec3(5.5, 3.5, 1.7);\n  o_c = vec4(agx(c * u_exp), coc(v_d)); if (v_e < -.5) o_c.rgb = vec3(0); if (v_e > 1.5) o_c.rgb = vec3(1);');
  cambiar('out vec4 o_c;\nvoid main() { o_c = vec4(gl_FrontFacing ? v_f.rgb : v_r, v_f.a); }', 'out vec4 o_c; uniform int u_capa;\nvoid main() { o_c = vec4(gl_FrontFacing ? v_f.rgb : v_r, v_f.a); if (u_capa == 2) o_c.rgb = vec3(1); }');
  // siempre la escena entera, nunca un cuadro de vida
  cambiar('anotar(e); puestos = 0; pisar(e);', 'const capa = window.__capa | 0; if (window.__antes) window.__antes(vida, on, D.info); T.guardado = false; anterior.fill(9);\n    if (capa === 2) { F = [0, 0, 0]; de[0] = NaN; e = { ...e, brillo: 0, grano: 0, vin: 0 }; }\n    anotar(e); puestos = 0; pisar(e);');
  cambiar('gl.uniform4fv(u.u_e, uE);', 'gl.uniform4fv(u.u_e, uE); if (u.u_capa) gl.uniform1i(u.u_capa, window.__capa | 0);');
  cambiar("abrir(e); atar(0, luz);\n    usar('H'); gl.bindVertexArray(M.H.a); pintar(M.H.vivo);", "abrir(e); atar(0, luz);\n    usar('H'); gl.bindVertexArray(M.H.a); if ((window.__capa | 0) !== 1) pintar(M.H.vivo);");
  cambiar("usar('G'); gl.bindVertexArray(M.G.a);", "usar('G'); gl.bindVertexArray(M.G.a); if ((window.__capa | 0) !== 2)");
  js = antes + js;
  const n = js.indexOf('const F_L'), m = js.indexOf('const V_V'); let l = js.slice(n, m);
  l = l.replace('void main() {\n  int mt', 'uniform int u_capa;\nvoid main() {\n  if (u_capa == 2) { o_c = vec4(vec3(0.), coc(v_d)); return; }\n  int mt');
  return js.slice(0, n) + l + js.slice(m);
}

(async () => {
  fs.mkdirSync(carpeta, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const c = await b.newContext({ viewport: { width: 1200, height: 1200 } });
  await c.route(/googletagmanager|google-analytics|doubleclick|googleadservices|googlesyndication/, (r) => r.abort());
  await c.route(/\/assets\/js\/visor\.js/, async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: conCapas(await q.text()) }); });
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERROR', e.message));
  await p.goto(url + '?banco');
  await p.waitForFunction(() => window.HBA, null, { timeout: 90000 });
  for (const t of tomas) for (const cual of ['foto', 'limpia', 'copas', 'luces', 'persianas']) {
    const d = await p.evaluate(({ t, cual }) => {
      const T = HBA.TOMAS[t.toma], { luz, ...resto } = t.ajuste || {};
      window.__capa = { foto: 0, copas: 2 }[cual] ?? 1;
      window.__antes = (vida, on, info) => {
        window.__info = info;
        info.grupos.forEach((q, i) => {
          if (q && q.t === 'gente' && q.ruta[0] + q.ruta[1] && cual !== 'foto') vida.a[i * 4 + 2] = -90;     // bajo la mesa
          if (q && q.t === 'persiana' && cual === 'persianas') vida.a[i * 4 + 2] = 0.8 * q.alto;
        });
        if (cual !== 'foto') { let n = 0; for (const q of info.grupos) if (q && q.t === 'gente') { if (q.ruta[0] + q.ruta[1]) vida.gente.set([999, 999, 1], n * 3); n++; } }
        if (cual === 'luces') for (const [id, tipo] of info.vanos) if (tipo !== 'farol_calle') on[id] = 0;
      };
      HBA.TOMAS[t.toma] = { ...T, ...resto, luz: { ...T.luz, ...luz } };
      const datos = HBA.foto(t.toma, t.w, t.h, t.cam, t.esc || 2, t.avance ?? 1);
      HBA.TOMAS[t.toma] = T;
      return { datos, cam: HBA.est.cam, sol: window.__info.sol, w: t.w, h: t.h };
    }, { t, cual });
    fs.writeFileSync(path.join(carpeta, `${t.nombre}-${cual}.png`), Buffer.from(d.datos.split(',')[1], 'base64'));
    delete d.datos;
    if (cual === 'foto') fs.writeFileSync(path.join(carpeta, t.nombre + '.json'), JSON.stringify(d));
    console.log(t.nombre, cual);
  }
  await b.close();
})();
