// Vídeos del plan en las vistas del entrenador: sesión (hoja) y «Semana completa»
const { chromium } = require('playwright'); const assert = require('assert'); const srv = require('./server.js')(8797); const B = global.__B; const OUT = process.argv[2];
(async () => {
  B.post({ a: 'coach', op: 'crearClave', clave: 'clave123' });
  const f = '2026-12-02';
  B.post({ a: 'coach', op: 'guardar', clave: 'clave123', docs: [
    { tipo: 'deportista', doc: { id: 'd1', nombre: 'Iago Carou', pin: '1234', grupos: [] } },
    { tipo: 'ejercicio', doc: { id: 'e1', nombre: 'Press banca', deporte: 'fuerza', cat: 'Empuje', video: 'https://www.youtube.com/shorts/bbbbbbbbbbb' } },
    { tipo: 'sesion', doc: { id: 's1', dep: 'd1', fecha: f, deporte: 'fuerza', titulo: 'Fuerza A', bloques: [{ nombre: 'Fuerza', items: [
      { nombre: 'Sentadilla trasera', reps: '5', series: 4, rpe: '8', video: 'https://www.youtube.com/watch?v=aaaaaaaaaaa&start=50&end=60' }, { nombre: 'Press banca', reps: '8', series: 3 }, { nombre: 'Sin vídeo', reps: '8', series: 3 }] }] } }] });
  const sub = B.post({ a: 'video', op: 'subir', id: 'd1', pin: '1234', b64: Buffer.from('x').toString('base64'), mime: 'video/mp4', ses: 's1', k: '0|0', nombre: 'Sentadilla trasera', fecha: f, dur: 5 });
  assert(sub.ok, JSON.stringify(sub));
  const b = await chromium.launch(), errs = [];
  for (const [w, h, n] of [[1440, 900, 'escritorio'], [400, 860, 'movil']]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: OUT ? 2 : 1 }); p.on('pageerror', e => errs.push(e.message));
    await p.route('https://**', r => /ytimg/.test(r.request().url()) ? r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"><rect width="120" height="90" fill="#58707a"/></svg>' }) : r.abort());
    await p.clock.install({ time: new Date(f + 'T10:00:00') });
    await p.addInitScript(() => location.protocol === 'http:' && localStorage.setItem('abs2-auth', JSON.stringify({ modo: 'coach', clave: 'clave123' })));
    await p.goto('http://localhost:8797/'); await p.waitForTimeout(1200);
    const src = () => p.evaluate(() => document.querySelector('#vd[open] iframe')?.src || ''), editor = () => p.locator('dialog.edt').count(), cierra = () => p.click('#vd .vclose');
    // Sesión abierta
    await p.evaluate(() => verSesion(byId('sesion', 's1'))); await p.waitForTimeout(300);
    assert.strictEqual(await p.locator('#ed .hvid').count(), 2, 'el suyo y el de la biblioteca');
    if (OUT) await p.screenshot({ path: `${OUT}/sesion-${n}.png` });
    await p.locator('#ed .hvid').nth(0).click(); assert(/embed\/aaaaaaaaaaa.*start=50&end=60/.test(await src()), await src()); assert.strictEqual(await editor(), 0, 'no abre el editor'); await cierra();
    await p.locator('#ed .hvid').nth(1).click(); assert(/embed\/bbbbbbbbbbb/.test(await src())); await cierra();
    await p.locator('#ed [data-vtec]').click(); await p.waitForTimeout(200); assert.strictEqual(await editor(), 0); assert.strictEqual(await p.locator('dialog[open] .vts').count(), 1, 'abre el vídeo de técnica');
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await p.evaluate(() => verSesion(byId('sesion', 's1'))); await p.locator('#ed .hln .q').first().click(); assert.strictEqual(await editor(), 1, 'la línea sigue editando');
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await p.waitForTimeout(100);
    // Semana completa
    await p.evaluate(() => { S.tab = 'cal'; S.ui.dep = 'd1'; marcoCoach(); renderCoach(); }); await p.waitForTimeout(300); await p.click('[data-cv="det"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.locator('.tdv').count(), 2);
    if (OUT) await p.locator('.tpdet').first().screenshot({ path: `${OUT}/semana-${n}.png` });
    await p.locator('.tdv').nth(1).click(); assert(/embed\/bbbbbbbbbbb/.test(await src())); assert.strictEqual(await editor(), 0); await cierra();
    await p.locator('.tden b').first().click(); assert.strictEqual(await editor(), 1, 'el nombre sigue editando');
    assert(!(await p.evaluate(() => byId('sesion', 's1').bloques[0].items[1].video)), 'no cambia la sesión guardada');
    await p.close();
  }
  assert.deepStrictEqual(errs, []); console.log('VÍDEOS ENTRENADOR OK'); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
