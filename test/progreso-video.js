// Progreso por mesociclo, vídeo de técnica (subir, corregir dibujando y verlo como deportista) en el navegador
const { chromium } = require('playwright'); const fs = require('fs');
const srv = require('./server.js')(8781); const B = global.__B;
const OUT = process.argv[2] || '.', VID = process.argv[3];
const C = { a: 'coach', op: 'guardar', clave: 'clave123' };
(async () => {
  B.post({ a: 'coach', op: 'crearClave', clave: 'clave123' });
  const ses = [], regs = [];
  // 3 semanas de High Force (lunes y jueves), kilos que suben
  const kg = { sq: [60, 65, 70], pb: [40, 42.5, 45], pm: [80, 80, 77.5] };
  [0, 1, 2].forEach(w => [0, 3].forEach(dd => {
    const f = new Date(Date.UTC(2026, 10, 2 + w * 7 + dd)).toISOString().slice(0, 10), id = `s${w}${dd}`;
    ses.push({ tipo: 'sesion', doc: { id, dep: 'd1', fecha: f, deporte: 'fuerza', titulo: 'High Force ' + (dd ? 'B' : 'A'), plan: { id: 'p1', semana: w + 1 }, bloques: [{ nombre: 'Fuerza', items: [{ nombre: 'Sentadilla', reps: '5', series: 3 }, { nombre: 'Press banca', reps: '8-8-6' }, { nombre: 'Peso muerto', reps: '3', series: 2 }] }] } });
    const sets = {}; for (let j = 0; j < 3; j++) { sets[`0|0|${j}`] = { kg: String(kg.sq[w] - (dd ? 2.5 : 0)), ok: true }; sets[`0|1|${j}`] = { kg: String(kg.pb[w]).replace('.', ','), ok: true }; } for (let j = 0; j < 2; j++) sets[`0|2|${j}`] = { kg: String(kg.pm[w]), ok: true };
    regs.push({ tipo: 'registro', doc: { id, ses: id, dep: 'd1', fecha: f, sets, rpe: 7, minutos: 60 } });
  }));
  ses.push({ tipo: 'sesion', doc: { id: 'hoy', dep: 'd1', fecha: '2026-11-26', deporte: 'fuerza', titulo: 'Técnica', bloques: [{ nombre: 'Fuerza', items: [{ nombre: 'Sentadilla', reps: '5', series: 3, notas: 'Rodillas fuera' }] }] } });
  B.post({ ...C, docs: [{ tipo: 'deportista', doc: { id: 'd1', nombre: 'Lucía Pérez', pin: '1234', grupos: [] } }, { tipo: 'plan', doc: { id: 'p1', nombre: 'High Force', semanas: 3, sesiones: [] } }, ...ses, ...regs] });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const errs = [];
  // ---------- deportista: aviso de mesociclo, informe, subir vídeo
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 1 }); const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('dep: ' + e.message)); await p.route('https://**', r => r.abort());
  await p.clock.install({ time: new Date(2026, 10, 26, 10) });
  await p.addInitScript(() => localStorage.setItem('abs2-auth', JSON.stringify({ modo: 'dep', id: 'd1', pin: '1234', nombre: 'Lucía Pérez' })));
  await p.goto('http://localhost:8781/'); await p.waitForTimeout(1500);
  console.log('novedades:', await p.locator('.novd').allInnerTexts());
  await p.screenshot({ path: OUT + '/dep-hoy.png' });
  await p.click('.novd[data-meso]'); await p.waitForTimeout(500);
  console.log('informe:', (await p.locator('#edBody .pgex .row').allInnerTexts()).map(t => t.replace(/\n/g, ' ')).join(' | '));
  console.log('resumen:', await p.locator('#edBody .pgres').innerText());
  await p.screenshot({ path: OUT + '/dep-informe.png', fullPage: false });
  await p.locator('#edBody').evaluate(e => e.scrollTop = 400); await p.waitForTimeout(200); await p.screenshot({ path: OUT + '/dep-informe2.png' });
  await p.click('#edOk'); await p.waitForTimeout(200);
  console.log('tras ver, novedades:', await p.locator('.novd').count());
  // abrir el ejercicio y subir el vídeo
  await p.click('.tcam'); await p.waitForTimeout(300);
  await p.screenshot({ path: OUT + '/dep-ejercicio.png' });
  await p.setInputFiles('[data-vup]', VID);
  await p.clock.runFor(100);
  for (let i = 0; i < 40 && await p.locator('#vup').count(); i++) { await p.clock.runFor(500); await p.waitForTimeout(400); }
  await p.waitForTimeout(500);
  const vids = B.post({ a: 'coach', op: 'todo', clave: 'clave123' }).datos.video || [];
  console.log('vídeos guardados:', vids.length, vids[0] && { dur: vids[0].dur, mime: vids[0].mime, bytes: global.__drive[vids[0].file].blob.getBytes().length });
  console.log('chips:', await p.locator('.vchip').allInnerTexts());
  // ---------- entrenador: aviso, abrir vídeo, dibujar y guardar
  const c2 = await b.newContext({ viewport: { width: 1100, height: 900 } }); const q = await c2.newPage();
  q.on('pageerror', e => errs.push('coach: ' + e.message)); await q.route('https://**', r => r.abort());
  await q.clock.install({ time: new Date(2026, 10, 26, 11) });
  await q.addInitScript(() => localStorage.setItem('abs2-auth', JSON.stringify({ modo: 'coach', clave: 'clave123' })));
  await q.goto('http://localhost:8781/'); await q.waitForTimeout(1500);
  console.log('aviso coach:', await q.locator('[data-avv]').allInnerTexts());
  await q.click('[data-avv]'); await q.waitForTimeout(1500);
  await q.evaluate(() => { const v = document.querySelector('#vt video'); v.currentTime = 2; }); await q.waitForTimeout(500);
  await q.click('[data-vtdib]'); await q.waitForTimeout(200);
  const box = await q.locator('#vt canvas').boundingBox();
  const drag = async (x1, y1, x2, y2) => { await q.mouse.move(box.x + box.width * x1, box.y + box.height * y1); await q.mouse.down(); for (let i = 1; i <= 6; i++) await q.mouse.move(box.x + box.width * (x1 + (x2 - x1) * i / 6), box.y + box.height * (y1 + (y2 - y1) * i / 6)); await q.mouse.up(); };
  await drag(.25, .3, .45, .6);
  await q.click('[data-vth="circulo"]'); await q.click('[data-vtk="#ffd60a"]'); await drag(.55, .45, .75, .8);
  await q.fill('[data-vtnota]', 'Rodillas hacia fuera al bajar');
  await q.screenshot({ path: OUT + '/coach-dibujo.png' });
  await q.click('[data-vtok]'); await q.waitForTimeout(1200);
  await q.screenshot({ path: OUT + '/coach-guardado.png' });
  const v2 = B.post({ a: 'coach', op: 'todo', clave: 'clave123' }).datos.video[0];
  console.log('corrección guardada:', v2.corr.length, v2.corr[0].t, v2.corr[0].trazos.map(t => t.h + ':' + t.p.length).join(','), v2.corr[0].nota, 'avisar' in v2);
  // estadísticas del entrenador: mesociclo
  await q.click('#vt [data-vtx]'); await q.click('[data-tab="carga"]'); await q.waitForTimeout(400);
  const btn = q.locator('[data-cd="d1"], [data-dep="d1"], button:has-text("Lucía")').first(); if (await btn.count()) { await btn.click(); await q.waitForTimeout(400); }
  console.log('meso en estadísticas del entrenador:', await q.locator('[data-meso]').count());
  // ---------- deportista ve la corrección
  await p.reload(); await p.waitForTimeout(1500);
  console.log('novedad corrección:', await p.locator('.novd[data-vtec]').allInnerTexts());
  await p.click('.novd[data-vtec]'); await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelector('#vt video').play()); await p.waitForTimeout(2600);
  console.log('se para en la corrección:', await p.evaluate(() => { const v = document.querySelector('#vt video'); return { paused: v.paused, t: v.currentTime.toFixed(2) }; }), await p.locator('.vtn').innerText().catch(() => ''));
  await p.screenshot({ path: OUT + '/dep-correccion.png' });
  console.log('errores:', errs);
  await b.close(); srv.close(); process.exit(0);
})();
