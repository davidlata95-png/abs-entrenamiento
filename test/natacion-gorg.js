// Natación con la presentación de gorg: partes numeradas, filas con etiqueta de intensidad y vueltas agrupadas
const { chromium } = require('playwright'); const srv = require('./server.js')(8785); const B = global.__B; const OUT = process.argv[2] || '.';
(async () => {
  B.post({ a: 'coach', op: 'crearClave', clave: 'clave123' });
  const C = { a: 'coach', op: 'guardar', clave: 'clave123' }, docs = [], f = n => new Date(Date.UTC(2026, 10, 30 + n)).toISOString().slice(0, 10);
  docs.push({ tipo: 'deportista', doc: { id: 'd1', nombre: 'Iago Carou', pin: '1234', grupos: [], disponibilidad: [1, 2, 3, 4, 5, 6] } });
  const fz = (id, n, tit) => ({ tipo: 'sesion', doc: { id, dep: 'd1', fecha: f(n), deporte: 'fuerza', titulo: tit, duracion: 50, bloques: [{ nombre: 'Estructura de calentamiento', circuito: true, series: 2, items: [{ nombre: 'Movilidad de cadera 90/90', reps: '6' }, { nombre: 'Puente de glúteo', reps: '10' }] }, { nombre: 'Fuerza', items: [{ nombre: 'Sentadilla trasera', reps: '5', series: 4, rpe: '8', video: 'https://youtu.be/ultWZbUMPL8' }, { nombre: 'Sentadilla', reps: '5', series: 4 }, { nombre: 'Press banca', reps: '8', series: 3 }, { nombre: 'Peso muerto rumano', reps: '8', series: 3 }] }] } });
  const nat = (id, n, tit) => ({ tipo: 'sesion', doc: { id, dep: 'd1', fecha: f(n), deporte: 'natacion', titulo: tit, duracion: 90, bloques: [
    { nombre: 'Warm up', items: [{ texto: '6x200 1n 1ps al 1pul/pal A2', dist: '1200' }, { texto: '4x50 (25rem 25prog) técnica', dist: '200' }] },
    { nombre: 'Main set', items: [{ texto: '2 x\n- 1x15 OTB max Fuerte\n- 1x25 OTB max Fuerte\n- 1x35 OTB max Fuerte\n- 1x75 Suave @3\'', dist: '300' }] },
    { nombre: 'Warm down', items: [{ texto: '1x200 pies aletas Suave', dist: '200' }, { texto: '4x25 apnea dist x pot @45" A1', dist: '100' }, { texto: '1x100 Suave', dist: '100' }] }] } });
  const car = (id, n, tit) => ({ tipo: 'sesion', doc: { id, dep: 'd1', fecha: f(n), deporte: 'carrera', titulo: tit, duracion: 50, notas: 'Rodaje continuo sin bajar de 4:40, intenta mantener entre 4:50-5:00 en todo momento.', bloques: [] } });
  docs.push(fz('a', -7, 'Fuerza pretemporada'), nat('b', -6, 'Aeróbico A2'), car('c', -4, '50\' AE EXT'), fz('d', -2, 'Fuerza B'),
    fz('e', 0, 'Fuerza pretemporada'), nat('f', 1, 'Aeróbico A2'), car('g', 3, 'Rodaje 10 km'), fz('h', 4, 'Fuerza B'), nat('i', 6, 'Técnica'),
    fz('j', 7, 'Fuerza C'), car('k', 9, 'Fartlek'), nat('l', 14, 'Series R200'));
  const reg = (id, x) => ({ tipo: 'registro', doc: { id, ses: id, dep: 'd1', ...x } });
  const all = (n, k) => { const o = {}; for (let j = 0; j < n; j++) o[`0|${k}|${j}`] = { ok: true, kg: '60' }; return o; };
  docs.push(reg('a', { fecha: f(-7), rpe: 7, minutos: 55, sets: { ...all(4, 0), ...all(3, 1), ...all(3, 2) } }), reg('b', { fecha: f(-6), rpe: 6, minutos: 85, hecho: { '0|0': true } }),
    reg('d', { fecha: f(-2), sets: { ...all(4, 0) } }), reg('e', { fecha: f(0), rpe: 8, minutos: 50, sets: { ...all(4, 0), ...all(3, 1), ...all(3, 2) }, coment: { '0|1': 'Me molestó el hombro' } }));
  B.post({ ...C, docs });
  const b = await chromium.launch(), errs = [];
  for (const [w, h, n] of [[1440, 1000, 'nat-semana'], [400, 860, 'nat-movil']]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => errs.push(e.message)); await p.route('https://**', r => r.abort());
    await p.clock.install({ time: new Date(2026, 11, 2, 10) });
    await p.addInitScript(() => { localStorage.setItem('abs2-auth', JSON.stringify({ modo: 'coach', clave: 'clave123' })); });
    await p.goto('http://localhost:8785/'); await p.waitForTimeout(1200);
    await p.click('[data-tab="cal"]').catch(() => p.evaluate(() => { S.tab = 'cal'; marcoCoach(); })); await p.waitForTimeout(300);
    await p.evaluate(() => { S.ui.dep = 'd1'; renderCoach(); }); await p.waitForTimeout(400);
    await p.click('[data-cv="det"]'); await p.waitForTimeout(400);
    console.log(n, 'columnas', await p.locator('.tdd').count(), 'ejercicios', await p.locator('.tde').count(), 'letras', (await p.$$eval('.tdl', l => l.map(x => x.textContent))).slice(0, 6).join(','));
    
    await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });
    if (w > 1000) {
      // Editar una tarea desde el calendario, sin abrir la sesión
      await p.locator('.tde[data-ed^="e|"]').nth(2).click(); await p.waitForTimeout(200);
      await p.locator('dialog.edt [data-tk="reps"]').fill('3'); await p.locator('dialog.edt [value="ok"]').click(); await p.waitForTimeout(300);
      console.log('fuerza editada:', await p.evaluate(() => { const it = byId('sesion', 'e').bloques[1].items[0]; return it.nombre + ' ' + it.reps; }), 'diálogo abierto de la sesión:', await p.locator('#ed[open]').count());
      await p.locator('.gzm[data-ed^="f|"]').first().click(); await p.waitForTimeout(200);
      await p.locator('dialog.edt [data-tk="texto"]').fill('8x200 1n 1ps al 1pul/pal A2'); await p.locator('dialog.edt [value="ok"]').click(); await p.waitForTimeout(300);
      console.log('natación editada:', await p.evaluate(() => byId('sesion', 'f').bloques[0].items[0].texto), '| filas 8 × 200:', await p.locator('.gzm:has-text("8 × 200")').count());
      await p.evaluate(() => { S.ui.semana = key(addDays(parseKey(S.ui.semana), 7)); renderCoach(); }); await p.waitForTimeout(300);
      console.log('semana sin domingo: columnas', await p.locator('.tdd').count()); await p.screenshot({ path: `${OUT}/nat-sindom.png` });
      await p.evaluate(() => { S.ui.semana = key(addDays(parseKey(S.ui.semana), -7)); renderCoach(); }); await p.waitForTimeout(300);
      await p.evaluate(() => verSesion(byId('sesion', 'f'))); await p.waitForTimeout(400); await p.locator('#ed .swdoc.gz').first().screenshot({ path: `${OUT}/nat-sesion.png` }); console.log('partes', await p.locator('#ed .gzc').count(), 'filas', await p.locator('#ed .gzr').count(), 'etiquetas', (await p.$$eval('#ed .gzp', l => l.map(x => x.textContent))).join(',')); }
    else { await p.evaluate(() => verSesion(byId('sesion', 'f'))); await p.waitForTimeout(400); await p.locator('#ed .swdoc.gz').first().screenshot({ path: `${OUT}/nat-sesion-movil.png` }); }
  }
  console.log('resumen:', B && 'ok', 'errores', errs); await b.close(); srv.close(); process.exit(0);
})();
