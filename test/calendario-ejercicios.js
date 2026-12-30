// Calendario del entrenador: cada sesión enseña sus ejercicios con series × reps y RPE/RIR, también en la vista «Semanas» (la que sale por defecto)
const { chromium } = require('playwright'); const assert = require('assert'); const srv = require('./server.js')(8791); const B = global.__B; const OUT = process.argv[2] || '.';
(async () => {
  B.post({ a: 'coach', op: 'crearClave', clave: 'clave123' });
  const f = n => new Date(Date.UTC(2026, 10, 30 + n)).toISOString().slice(0, 10), docs = [];
  docs.push({ tipo: 'deportista', doc: { id: 'd1', nombre: 'Deportista Prueba', pin: '1234', grupos: [] } }, { tipo: 'deportista', doc: { id: 'd2', nombre: 'Otra Persona', pin: '1234', grupos: [] } });
  const ses = (id, n, deporte, titulo, bloques, x = {}) => docs.push({ tipo: 'sesion', doc: { id, dep: 'd1', fecha: f(n), deporte, titulo, duracion: 60, bloques, ...x } });
  const cal = { nombre: 'Calentamiento', circuito: true, series: 2, items: [{ nombre: 'Movilidad de cadera 90/90', reps: '6/lado' }, { nombre: 'Puente de glúteo', reps: '10', rpe: '5' }] };
  const fz = [cal, { nombre: 'Fuerza', items: [{ nombre: 'Sentadilla trasera', reps: '5', series: 4, rpe: 'RIR 2', carga: '75 %' }, { nombre: 'Press banca', reps: '8', series: 3, rpe: '8' }, { nombre: 'Dominadas <lastre>', reps: '6-8', series: 3, rpe: 'RIR 1' }] },
    { nombre: 'Accesorios', circuito: true, series: 3, items: [{ nombre: 'Remo con mancuerna', reps: '10', rpe: 'RIR 2' }, { nombre: 'Plancha lateral', reps: '30 s', rpe: 'Control' }, { nombre: 'Curl nórdico', reps: '4' }, { nombre: 'Elevación de gemelo', reps: '15', rpe: 'RIR 3' }, { nombre: 'Face pull', reps: '15' }] }];
  ses('a', 0, 'fuerza', 'Fuerza A', fz, { notas: 'Sube solo si la técnica es limpia.' }); ses('b', 2, 'fuerza', 'Fuerza B', fz.slice(1));
  ses('c', 1, 'natacion', 'Aeróbico A2', [{ nombre: 'Principal', items: [{ texto: '400 Suave', dist: '400' }, { texto: '8x100 A2', dist: '800' }] }]);
  ses('d', 3, 'otro', 'Hyrox', [{ nombre: 'Estaciones', series: 3, items: [{ nombre: 'Wall balls', reps: '20', rpe: '8' }, { nombre: 'Carrera', dist: '500' }] }]);
  ses('e', 4, 'carrera', 'Rodaje', [{ nombre: 'Sesión', items: [{ nombre: 'Rodaje', texto: '50 min suaves' }] }]);
  B.post({ a: 'coach', op: 'guardar', clave: 'clave123', docs });
  const b = await chromium.launch(), errs = [];
  for (const [w, h, n] of [[1440, 1000, 'escritorio'], [400, 860, 'movil']]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message)); await p.route('https://**', r => r.abort());
    await p.clock.install({ time: new Date(2026, 11, 2, 10) });
    await p.addInitScript(() => localStorage.setItem('abs2-auth', JSON.stringify({ modo: 'coach', clave: 'clave123' })));
    await p.goto('http://localhost:8791/'); await p.waitForTimeout(1200);
    await p.evaluate(() => { S.tab = 'cal'; S.ui.dep = 'd1'; marcoCoach(); renderCoach(); }); await p.waitForTimeout(400);
    const txt = async (id) => (await p.locator(`[data-s="${id}"]`).first().innerText()).replace(/\s+/g, ' ');
    const a = await txt('a'); console.log(n, '|', a);
    for (const t of ['4 × 5 · 75 % RIR 2', '3 × 8 RPE 8', 'Dominadas <lastre> 3 × 6-8 RIR 1', '3 × 10 RIR 2', '3 × 30 s Control', 'Face pull 3 × 15', '(2 × 6/lado)', 'Sube solo']) assert(a.includes(t), 'falta ' + t);
    const hy = await txt('d'); console.log(hy); assert(hy.includes('3 × 20 RPE 8') && hy.includes('3 × 500 m'));
    assert((await txt('c')).includes('8x100 A2')); assert((await txt('e')).includes('50 min suaves'));
    // El color va por esfuerzo: RIR 1 es duro (rojo), RIR 3 medio
    assert.deepEqual(await p.$$eval('[data-s="a"] .tpq .rpe', l => l.filter(x => /RIR [13]/.test(x.textContent)).map(x => x.dataset.n)), ['alto', 'medio']);
    // Nada cortado dentro de la tarjeta
    assert(await p.$$eval('.tpejs', l => l.length && l.every(x => { const c = x.closest('.tpc'); return c.scrollHeight <= c.clientHeight + 1 && x.scrollWidth <= x.clientWidth + 1; })), 'texto cortado');
    if (w < 1000) await p.locator('.tpw.tpcur').scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${OUT}/ejercicios-semanas-${n}.png`, fullPage: w > 1000 });
    if (w > 1000) { await p.click('#cal2'); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/ejercicios-dos-clientes.png`, fullPage: true }); await p.click('#cal2'); await p.waitForTimeout(200); }
    await p.click('[data-cv="det"]'); await p.waitForTimeout(300);
    const dt = await txt('a'); for (const t of ['4 × 5 · 75 % · RIR 2', '3 × 10 · RIR 2']) assert(dt.includes(t), 'semana completa: falta ' + t);
    assert((await txt('d')).includes('3 × 20 · RPE 8'));
    await p.screenshot({ path: `${OUT}/ejercicios-completa-${n}.png`, fullPage: w > 1000 });
    await p.click('[data-cv="sem"]'); await p.locator('[data-s="a"]').first().click(); await p.waitForTimeout(200); assert.equal(await p.locator('#edT').innerText(), 'Fuerza A');
  }
  assert.deepEqual(errs, []); console.log('todo ok'); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
