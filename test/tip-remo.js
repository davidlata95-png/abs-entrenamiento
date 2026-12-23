// Tip «hombros abajo» en los remos de fuerza (y no en el remo ergómetro)
const assert = require('assert'), { chromium } = require('playwright'); const srv = require('./server.js')(8796); const B = global.__B; const OUT = process.argv[2] || '';
(async () => {
  B.post({ a: 'coach', op: 'crearClave', clave: 'clave123' });
  const it = (nombre, reps) => ({ nombre, reps, rpe: '8', desc: '90"' });
  const bloques = [{ nombre: 'Tracción', series: 3, items: [it('Remo con mancuerna a una mano', '10/lado'), it('Seal row con barra en banco', '8'), it('Press banca', '8'), it('Remo ergómetro', '500 m')] }];
  B.post({ a: 'coach', op: 'guardar', clave: 'clave123', docs: [{ tipo: 'deportista', doc: { id: 'd1', nombre: 'Ana', pin: '1234', grupos: [] } },
    { tipo: 'ejercicio', doc: { id: 'e1', nombre: 'Seal row con barra en banco', deporte: 'fuerza', cat: 'Tracción', video: 'https://www.youtube.com/shorts/murwc4omo7c', def: {} } },
    { tipo: 'sesion', doc: { id: 's1', dep: 'd1', fecha: '2026-12-23', deporte: 'fuerza', titulo: 'Torso', bloques } },
    { tipo: 'sesion', doc: { id: 's2', dep: 'd1', fecha: '2026-12-24', deporte: 'otro', titulo: 'Hyrox', bloques } }] });
  const b = await chromium.launch(), errs = [];
  const abrir = async (auth, dia, w) => {
    const p = await b.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message)); await p.route('https://**', r => r.abort());
    await p.clock.install({ time: new Date(dia + 'T10:00:00') });
    await p.addInitScript(a => { localStorage.setItem('abs2-auth', JSON.stringify(a)); localStorage.setItem('abs2-noinst', 'true'); }, auth);
    await p.goto('http://localhost:8796/'); await p.waitForTimeout(1500); return p;
  };
  const dep = { modo: 'dep', id: 'd1', pin: '1234' };
  let p = await abrir(dep, '2026-12-23', 400);
  const casos = await p.evaluate(() => [['Remo con barra', '8'], ['Remo invertido', '10'], ['Remo en anillas a una mano', '8'], ['Remo Pendlay pesado', '5'], ['Remo', '10-10-8'], ['Remo', '8-10'], ['Remo', '10/lado'], ['Barbell row', '8'],
    ['Remo', '500 m'], ['Remo', ''], ['Remo máx. calorías', '1 min'], ['Remo 1000 m a tope', '1000 m'], ['Remo ergómetro', '10'], ['Intervalos en remo ergómetro', '6'], ['Remo o SkiErg suave', '5 min'], ['Remo al mentón', '10'], ['Press banca', '8']].map(([nombre, reps]) => esRemoFuerza({ nombre, reps })));
  assert.deepStrictEqual(casos, [...Array(8).fill(true), ...Array(9).fill(false)]);
  assert.equal(await p.locator('.te .tipej').count(), 2);
  await p.locator('.tipej summary').first().click(); assert(await p.locator('.tipej p').first().isVisible());
  if (OUT) await p.locator('.tgym').screenshot({ path: OUT + '/tip-remo-deportista.png' });
  p = await abrir(dep, '2026-12-24', 400); assert.equal(await p.locator('.hln.dep .tipej').count(), 2);
  p = await abrir({ modo: 'coach', clave: 'clave123' }, '2026-12-23', 1200);
  await p.evaluate(() => verSesion(byId('sesion', 's1'))); await p.waitForTimeout(300);
  assert.equal(await p.locator('#ed .tipej').count(), 2);
  await p.locator('#ed .tipej summary').first().click(); await p.waitForTimeout(200);
  assert.equal(await p.locator('dialog.edt').count(), 0, 'abrir el tip no abre la edición'); assert(await p.locator('#ed .tipej p').first().isVisible());
  if (OUT) await p.locator('#ed .hoja').screenshot({ path: OUT + '/tip-remo-entrenador.png' });
  await p.evaluate(() => { cerrarEd(); editEjercicio(clone(byId('ejercicio', 'e1'))); }); await p.waitForTimeout(300);
  assert.equal(await p.locator('#edBody .tipej').count(), 1);
  assert.deepStrictEqual(errs, []); console.log('OK'); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
