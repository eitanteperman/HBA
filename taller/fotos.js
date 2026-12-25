/*
 * Saca las fotos fijas del sitio con el mismo visor 3D de la página: portada, seis pasos, guía y la imagen para compartir.
 *
 *   node fotos.js [url] [id,id…]        (por defecto http://localhost:8000/ y todas)
 *
 * Necesita playwright y sharp, y el sitio servido en esa dirección. Las tomas están en fotos.json.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const sharp = require(process.env.SHARP || 'sharp');

const raiz = path.join(__dirname, '..');
const [, , url = 'http://localhost:8000/', cuales = ''] = process.argv;
const tomas = JSON.parse(fs.readFileSync(path.join(__dirname, 'fotos.json'), 'utf8')).filter((t) => !cuales || cuales.split(',').includes(t.nombre));

async function guardar(png, salidas) {
  for (const s of salidas) {
    const f = path.join(raiz, s.f);
    let q = sharp(png);
    if (s.ancho) q = q.resize(s.ancho);
    q = /webp$/.test(f) ? q.webp({ quality: s.q, effort: 6 }) : /avif$/.test(f) ? q.avif({ quality: s.q, effort: 6 }) : q.jpeg({ quality: s.q, mozjpeg: true, chromaSubsampling: '4:4:4' });
    await q.toFile(f);
    console.log(s.f, Math.round(fs.statSync(f).size / 1024) + ' KB');
  }
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const c = await b.newContext({ viewport: { width: 1200, height: 1200 } });
  await c.route(/googletagmanager|google-analytics|doubleclick|googleadservices|googlesyndication/, (r) => r.abort());
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERROR', e.message));
  await p.goto(url + '?banco');
  await p.waitForFunction(() => window.HBA, { timeout: 60000 });
  for (const t of tomas) {
    const { datos, rotulos } = await p.evaluate((t) => {
      const T = HBA.TOMAS[t.toma], { luz, ...resto } = t.ajuste || {};
      HBA.TOMAS[t.toma] = { ...T, ...resto, luz: { ...T.luz, ...luz } };
      const datos = HBA.foto(t.toma, t.w, t.h, t.cam, t.esc || 2, t.avance ?? 1);
      HBA.TOMAS[t.toma] = T;
      return { datos, rotulos: document.querySelector('.cotas').innerHTML };
    }, t);
    let png = Buffer.from(datos.split(',')[1], 'base64');
    if (t.rotulos || t.tarjeta) {
      // las letras se ponen encima con la hoja de estilo del sitio; las cotas van más grandes porque la foto se ve chica
      const encima = t.tarjeta || `<style>.cotas span { font-size: ${t.rotulos}px; padding: 5px 9px; } .cotas span.grande { font-size: ${t.rotulos * 2.3}px; }</style><div class="cotas">${rotulos}</div>`;
      const q = await c.newPage();
      await q.setViewportSize({ width: t.w, height: t.h });
      await q.goto(url + 'legales.html');
      await q.evaluate(async ([datos, encima]) => {
        document.body.innerHTML = '<div style="position:relative;width:100vw;height:100vh;overflow:hidden"><img id="toma" alt="" style="position:absolute;inset:0;width:100%;height:100%;max-width:none">' + encima + '</div>';
        const i = document.querySelector('#toma'); i.src = datos; await i.decode(); await document.fonts.ready;
      }, [datos, encima]);
      await q.waitForTimeout(400);
      png = await q.screenshot();
      await q.close();
    }
    await guardar(png, t.sale);
  }
  await b.close();
})();
