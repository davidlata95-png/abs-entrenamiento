// Deportista: al abrir va directo al entreno de hoy; flechas día a día; «Ver la semana» abre la semana
const { chromium } = require('playwright'); const srv = require('./server.js')(8792); const B = global.__B; const OUT = process.argv[2] || '.';
const fs = require('fs'), all = JSON.parse(fs.readFileSync(__dirname + '/../docs/migracion-hyrox-david-mayo.json'));
(async () => {
  B.post({ a: 'coach', op: 'crearClave', clave: 'clave123' });
  const ses = all.filter(x => x.tipo === 'sesion' && x.doc.fecha >= '2026-12-21' && x.doc.fecha <= '2026-12-27').map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: 'd1' } }));
  B.post({ a: 'coach', op: 'guardar', clave: 'clave123', docs: [{ tipo: 'deportista', doc: { id: 'd1', nombre: 'David Lata', pin: '1234', grupos: [] } }, ...ses] });
  const b = await chromium.launch(), errs = [];
  const p = await b.newPage({ viewport: { width: 400, height: 860 } }); p.on('pageerror', e => errs.push(e.message)); await p.route('https://**', r => r.abort());
  await p.clock.install({ time: new Date(2026, 11, 21, 10) });
  await p.addInitScript(() => { localStorage.setItem('abs2-auth', JSON.stringify({ modo: 'dep', id: 'd1', pin: '1234' })); });
  await p.goto('http://localhost:8792/'); await p.waitForTimeout(1500);
  const primero = await p.evaluate(() => { const m = document.querySelector('#main'); const k = [...m.children].find(x => x.matches('.ses, .card, .empty, section') && !x.matches('.days, .datenav')); return k ? k.className + ' | ' + (k.querySelector('h2')?.textContent || k.textContent.slice(0, 40)) : ''; });
  console.log('lo primero tras la fecha:', primero);
  await p.screenshot({ path: `${OUT}/hoy-dep.png` });
  await p.click('#nw'); await p.waitForTimeout(300); console.log('› →', await p.locator('.datenav b').innerText(), '|', await p.locator('.ses h2').first().innerText());
  await p.click('#pw'); await p.click('#pw'); await p.waitForTimeout(300); console.log('‹‹ →', await p.locator('.datenav b').innerText());
  await p.click('#vsem'); await p.waitForTimeout(300); console.log('ver semana: días', await p.locator('.wpday').count(), 'pestaña', await p.locator('nav.bbar [aria-pressed="true"]').innerText());
  console.log('errores', errs); await b.close(); srv.close(); process.exit(0);
})();
