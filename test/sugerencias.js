// Al cambiar un ejercicio sale la biblioteca al escribir y se cambia su vídeo (ventanita y editor completo)
const { chromium } = require('playwright'); const assert = require('assert'); const srv = require('./server.js')(8803); const B = global.__B; const OUT = process.argv[2];
(async () => {
  const f = '2026-12-02', yt = c => 'https://www.youtube.com/shorts/' + c.repeat(11);
  B.post({ a: 'coach', op: 'crearClave', clave: 'clave123' });
  const ej = (id, nombre, video, cat = 'Tracción') => ({ tipo: 'ejercicio', doc: { id, nombre, deporte: 'fuerza', cat, video } });
  B.post({ a: 'coach', op: 'guardar', clave: 'clave123', docs: [
    { tipo: 'deportista', doc: { id: 'd1', nombre: 'Iago Carou', pin: '1234', grupos: [] } },
    ej('e1', 'Press banca', yt('b'), 'Empuje'), ej('e2', 'Dominada prona', yt('c')), ej('e3', 'Dominada con banda', yt('d')), ej('e4', 'Tracción en máquina', yt('e')), ej('e5', '90/90 de cadera', yt('f'), 'Movilidad'), ej('e6', 'Salto al cajón', yt('g'), 'Pliometría y lanzamientos'),
    { tipo: 'sesion', doc: { id: 's1', dep: 'd1', fecha: f, deporte: 'fuerza', titulo: 'Fuerza A', bloques: [{ nombre: 'Fuerza', series: 4, items: [
      { nombre: 'Sentadilla trasera', ej: 'viejo', reps: '5', rpe: '8', video: yt('a') }, { nombre: 'Press banca', reps: '8', video: yt('b') }] }] } }] });
  const b = await chromium.launch(), errs = [];
  for (const [w, h, n] of [[1280, 800, 'escritorio'], [390, 780, 'movil']]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: n === 'movil', deviceScaleFactor: OUT ? 2 : 1 }); p.on('pageerror', e => errs.push(e.message));
    await p.route('https://**', r => /ytimg/.test(r.request().url()) ? r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="68"><rect width="120" height="68" fill="#58707a"/></svg>' }) : r.abort());
    await p.addInitScript(() => location.protocol === 'http:' && localStorage.setItem('abs2-auth', JSON.stringify({ modo: 'coach', clave: 'clave123' })));
    await p.goto('http://localhost:8803/'); await p.waitForFunction(() => typeof byId === 'function' && byId('sesion', 's1'));
    const it = i => p.evaluate(i => byId('sesion', 's1').bloques[0].items[i], i), nom = p.locator('dialog.edt [data-tk="nombre"]');
    const abre = async i => { await p.evaluate(() => verSesion(byId('sesion', 's1'))); await p.locator('#ed .hln .q').nth(i).click(); }, ok = async () => { await p.click('dialog.edt button[value="ok"]'); await p.waitForSelector('dialog.edt', { state: 'detached' }); };
    const orig = await p.evaluate(() => JSON.stringify(byId('sesion', 's1')));
    // Escribir y elegir: cambia nombre, ejercicio y vídeo; el resto se queda
    await abre(0); await p.keyboard.type('domin'); assert.strictEqual(await p.locator('.bsug [data-si]').count(), 2);
    const l = await p.locator('.bsug').boundingBox(), c = await nom.boundingBox(); assert(l.x >= 0 && l.x + l.width <= w && l.y + l.height <= h && (l.y >= c.y + c.height || l.y + l.height <= c.y), 'la lista cabe y no tapa el campo');
    if (OUT) await p.screenshot({ path: `${OUT}/lista-${n}.png` });
    const o = p.locator('.bsug [data-si]', { hasText: 'prona' }); await (n === 'movil' ? o.tap() : o.click());
    assert.strictEqual(await nom.inputValue(), 'Dominada prona'); assert(/c{11}/.test(await p.locator('.edvb img').getAttribute('src')));
    if (OUT) await p.screenshot({ path: `${OUT}/elegido-${n}.png` });
    await p.click('.edvb'); assert(/embed\/c{11}/.test(await p.evaluate(() => document.querySelector('#vd[open] iframe').src))); await p.click('#vd .vclose');
    await ok(); let x = await it(0); assert.deepStrictEqual([x.nombre, x.ej, x.video, x.reps, x.rpe], ['Dominada prona', 'e2', yt('c'), '5', '8']);
    // Flechas + Intro elige sin cerrar; Escape solo cierra la lista; sin tildes también encuentra
    await abre(0); await p.keyboard.type('traccion'); assert.strictEqual(await p.locator('.bsug [data-si]').count(), 1); await p.keyboard.press('Escape'); assert.strictEqual(await p.locator('.bsug').count(), 0); assert.strictEqual(await p.locator('dialog.edt[open]').count(), 1);
    await nom.fill('banda'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); assert.strictEqual(await p.locator('dialog.edt[open]').count(), 1); await ok(); assert.strictEqual((await it(0)).video, yt('d'));
    // Nombre que no está: no se queda un vídeo que no toca, salvo que se pida
    await abre(0); await nom.fill('Dominada con banda lenta'); await ok(); x = await it(0); assert(!x.video && !x.ej);
    await abre(1); await nom.fill('Press banca con pausa'); await p.click('[data-dejar]'); await ok(); assert.strictEqual((await it(1)).video, yt('b'));
    // Sin tocar el nombre, el vídeo no cambia
    await abre(1); await p.fill('dialog.edt [data-tk="reps"]', '6'); await ok(); x = await it(1); assert.deepStrictEqual([x.reps, x.video], ['6', yt('b')]);
    // Editor completo
    await p.evaluate(() => { cerrarEd(); editSesion(byId('sesion', 's1')); }); const E = k => p.locator(`#edBody [data-i="0|0"][data-ik="${k}"]`);
    assert.strictEqual(await p.locator('#edBody [data-edv="0|0"]').innerText(), 'Sin vídeo');
    await E('nombre').fill('press'); if (OUT) await p.screenshot({ path: `${OUT}/editor-${n}.png` }); await p.locator('.bsug [data-si]').first().click(); assert.strictEqual(await E('video').inputValue(), yt('b'));
    await E('nombre').fill('Otra cosa'); await E('reps').click(); assert.strictEqual(await E('video').inputValue(), '');
    await E('video').fill(yt('z')); await E('nombre').fill('Dominada prona'); await E('reps').click(); assert.strictEqual(await E('video').inputValue(), yt('z'), 'respeta el enlace pegado');
    await E('nombre').fill('domin'); await p.locator('.bsug [data-si]', { hasText: 'banda' }).click(); await p.click('#edOk'); x = await it(0); assert.deepStrictEqual([x.nombre, x.ej, x.video], ['Dominada con banda', 'e3', yt('d')]);
    // Ejercicio nuevo: campo vacío = toda la biblioteca; plurales y «de» no estorban; sin resultados lo dice
    await p.evaluate(() => editSesion(byId('sesion', 's1'))); await p.click('[data-ab="0"]'); const N = p.locator('#edBody [data-i="0|2"][data-ik="nombre"]'), L = p.locator('.bsug [data-si]');
    await N.click(); assert.strictEqual(await L.count(), 6);
    const tip = k => p.locator(`.bsug [data-tip="${k}"]`), toca = l => n === 'movil' ? l.tap() : l.click();
    await toca(tip('mov')); assert.deepStrictEqual(await p.locator('.bsug [data-si] span').allInnerTexts(), ['90/90 de cadera']); if (OUT) await p.screenshot({ path: `${OUT}/filtro-${n}.png` });
    await toca(tip('pot')); assert.deepStrictEqual(await p.locator('.bsug [data-si] span').allInnerTexts(), ['Salto al cajón']);
    await toca(tip('fza')); assert.strictEqual(await L.count(), 4); await toca(tip('fza.emp')); assert.strictEqual(await L.count(), 1); if (OUT) await p.screenshot({ path: `${OUT}/filtro-fuerza-${n}.png` });
    await N.fill('dominada'); assert.strictEqual(await p.locator('.bsug p').count(), 1, 'el filtro se mantiene al escribir'); await toca(tip('')); assert.strictEqual(await L.count(), 2);
    await N.fill(''); if (OUT) await p.screenshot({ path: `${OUT}/nuevo-${n}.png` });
    await N.fill('dominadas'); assert.strictEqual(await L.count(), 2); await N.fill('press de banca'); assert.strictEqual(await L.count(), 1); await N.fill('zzzz'); assert.strictEqual(await p.locator('.bsug p').count(), 1);
    await N.fill('press de banca'); await L.first().click(); const M = p.locator('#edBody [data-edv="0|2"] .edvb'); await M.click(); assert(/embed\/b{11}/.test(await p.evaluate(() => document.querySelector('#vd[open] iframe').src))); await p.click('#vd .vclose');
    if (OUT) await p.screenshot({ path: `${OUT}/video-editor-${n}.png` });
    await p.click('#edOk'); x = await it(2); assert.deepStrictEqual([x.nombre, x.video], ['Press banca', yt('b')]);
    // Tocar un ejercicio ya puesto enseña toda la biblioteca; mismos filtros en «Desde la biblioteca» y en la pantalla Biblioteca
    await abre(0); assert.strictEqual(await p.locator('.bsug').count(), 0); await nom.click(); assert.strictEqual(await L.count(), 6); await toca(tip('pot')); await toca(L.first()); await ok(); assert.strictEqual((await it(0)).video, yt('g'));
    await p.evaluate(() => editSesion(byId('sesion', 's1'))); await p.click('[data-ai="0"]'); await p.click('#pkG [data-tip="mov"]'); assert.strictEqual(await p.locator('#pkL [data-pe]').count(), 1); if (OUT) await p.screenshot({ path: `${OUT}/desde-biblioteca-${n}.png` });
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); S.tab = 'bib'; marcoCoach(); renderCoach(); }); await p.click('main [data-tip="fza"]'); assert.strictEqual(await p.locator('main [data-e]').count(), 4); if (OUT) await p.screenshot({ path: `${OUT}/biblioteca-${n}.png` });
    await p.evaluate(o => guardar([{ tipo: 'sesion', doc: JSON.parse(o) }]), orig); await p.waitForTimeout(1500); await p.close();
  }
  assert.deepStrictEqual(errs, []); console.log('SUGERENCIAS OK'); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
