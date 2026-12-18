// Sesión como hoja (opción C): bloques en línea de tiempo vertical, editar tocando una línea
const { chromium } = require('playwright'); const srv = require('./server.js')(8791); const B = global.__B; const OUT = process.argv[2] || '.';
const fs = require('fs'), all = JSON.parse(fs.readFileSync(__dirname + '/../docs/migracion-hyrox-david-mayo.json'));
(async () => {
  B.post({ a: 'coach', op: 'crearClave', clave: 'clave123' });
  const ses = all.filter(x => x.tipo === 'sesion' && x.doc.fecha >= '2026-12-21' && x.doc.fecha <= '2026-12-26').map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: 'd1' } }));
  B.post({ a: 'coach', op: 'guardar', clave: 'clave123', docs: [{ tipo: 'deportista', doc: { id: 'd1', nombre: 'David Lata', pin: '1234', grupos: [] } }, ...ses,
    { tipo: 'registro', doc: { id: ses.find(x => x.doc.fecha === '2026-12-23').doc.id, ses: ses.find(x => x.doc.fecha === '2026-12-23').doc.id, dep: 'd1', sets: { '4|0|0': { ok: true, kg: '80' }, '4|0|1': { ok: true, kg: '85' } }, coment: { '4|0': 'Buenas sensaciones' } } }] });
  const b = await chromium.launch(), errs = [];
  for (const [w, h, n] of [[1300, 1000, 'hoja-escritorio'], [400, 860, 'hoja-movil']]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => errs.push(e.message)); await p.route('https://**', r => r.abort());
    await p.clock.install({ time: new Date(2026, 11, 21, 10) });
    await p.addInitScript(() => { localStorage.setItem('abs2-auth', JSON.stringify({ modo: 'coach', clave: 'clave123' })); });
    await p.goto('http://localhost:8791/'); await p.waitForTimeout(1200);
    await p.evaluate(() => verSesion(D.sesion.find(s => s.fecha === '2026-12-23'))); await p.waitForTimeout(400);
    console.log(n, 'bloques', await p.locator('#ed .hst').count(), 'líneas', await p.locator('#ed .hln').count(), 'columnas viejas', await p.locator('#ed .bcols').count());
    await p.locator('#ed .hoja').screenshot({ path: `${OUT}/${n}.png` });
    if (w > 1000) {
      await p.locator('#ed .hln').nth(0).click(); await p.waitForTimeout(200);
      await p.locator('dialog.edt [data-tk="reps"]').fill('8/lado'); await p.locator('dialog.edt [value="ok"]').click(); await p.waitForTimeout(300);
      console.log('editado:', await p.evaluate(() => D.sesion.find(s => s.fecha === '2026-12-23').bloques[0].items[0].reps), '| sigue abierta la sesión:', await p.locator('#ed[open] .hoja').count(), await p.locator('#ed .hln').first().innerText());
      await p.evaluate(() => verSesion(D.sesion.find(s => s.fecha === '2026-12-21'))); await p.waitForTimeout(300);
      await p.locator('#ed .hln').nth(5).click(); await p.waitForTimeout(200);
      console.log('carrera: campos', await p.$$eval('dialog.edt [data-tk]', l => l.map(x => x.dataset.tk).join(',')));
    }
  }
  // Vista del deportista: misma hoja con check y comentario por línea
  for (const [f, n] of [['2026-12-21', 'hoja-dep-carrera'], ['2026-12-23', 'hoja-dep-fuerza']]) {
    const p = await b.newPage({ viewport: { width: 400, height: 860 } }); p.on('pageerror', e => errs.push(e.message)); await p.route('https://**', r => r.abort());
    await p.clock.install({ time: new Date(f + 'T10:00:00') });
    await p.addInitScript(() => { localStorage.setItem('abs2-auth', JSON.stringify({ modo: 'dep', id: 'd1', pin: '1234' })); localStorage.setItem('abs2-noinst', 'true'); });
    await p.goto('http://localhost:8791/'); await p.waitForTimeout(1500);
    const sec = p.locator('.hoja, .tgym').first();
    console.log(n, 'hoja', await p.locator('.hoja').count(), 'tgym', await p.locator('.tgym').count(), 'líneas', await p.locator('.hln.dep').count(), 'rpe', await p.locator('.rpe').count());
    if (f === '2026-12-21') { await p.locator('.hln.dep .chk').first().click(); await p.waitForTimeout(300); console.log('marcada:', await p.locator('.hln.dep.hecha').count()); }
    if (f === '2026-12-23') {
      console.log('series×reps:', await p.locator('.te .tmeta').first().innerText(), '| bloque:', await p.locator('.tbv').first().innerText(), '| buscar vídeo:', await p.locator('a.yts').count());
      await sec.screenshot({ path: `${OUT}/${n}.png` });
      await p.evaluate(() => { D.sesion.find(s => s.fecha === '2026-12-23').bloques[0].items[0].video = 'https://youtu.be/abcdefghijk'; renderDep(); }); await p.waitForTimeout(300);
      await p.locator('.tnv').first().click(); await p.waitForTimeout(400);
      console.log('vídeo desde el nombre:', await p.evaluate(() => !!document.querySelector('dialog[open]')));
      continue;
    }
    await sec.screenshot({ path: `${OUT}/${n}.png` });
  }
  console.log('errores', errs); await b.close(); srv.close(); process.exit(0);
})();
