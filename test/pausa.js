// Clientes en pausa: avisos del servidor, Inicio, Deportistas y vuelta automática. Uso: node test/pausa.js [carpeta de capturas]
const { chromium } = require('playwright'); const assert = require('assert');
const pushes = []; global.__strava = (u, o) => { if (/onesignal/.test(u)) pushes.push(JSON.parse(o.payload)); return { code: 200, body: '{}' }; };
const srv = require('./server.js')(8798); const B = global.__B; const OUT = process.argv[2];
const k = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const C = { a: 'coach', clave: 'clave123' }, dep = id => B.post({ ...C, op: 'todo' }).datos.deportista.find(d => d.id === id);
const conAviso = f => { pushes.length = 0; B.ctx[f](); return [...new Set(pushes.map(p => p.include_aliases.external_id[0]))].sort().join(); };
(async () => {
  B.post({ a: 'coach', op: 'crearClave', clave: 'clave123' }); B.post({ ...C, op: 'pushConfig', appId: 'app', key: 'k' });
  const ses = (id, dep, n) => ({ tipo: 'sesion', doc: { id, dep, fecha: k(n), deporte: 'fuerza', titulo: 'Fuerza ' + id, bloques: [{ nombre: 'F', items: [{ nombre: 'Sentadilla', reps: '5', series: 3 }] }] } });
  B.post({ ...C, op: 'guardar', docs: [
    { tipo: 'grupo', doc: { id: 'g1', nombre: 'Grupo tarde', codigo: 'TARDE' } },
    { tipo: 'deportista', doc: { id: 'd1', nombre: 'Iago Carou', pin: '1234', grupos: ['g1'] } }, { tipo: 'deportista', doc: { id: 'd2', nombre: 'Uxía Rey', pin: '9999', grupos: ['g1'] } },
    ses('a', 'd1', -2), ses('b', 'd1', 0), ses('c', 'd1', 8), ses('x', 'd2', -2), ses('y', 'd2', 0)] });
  // Servidor
  const poner = p => B.post({ ...C, op: 'guardar', docs: [{ tipo: 'deportista', doc: { ...dep('d1'), pausas: p } }] });
  for (const f of ['avisosDiarios', 'avisosNoche']) {
    poner([]); assert.strictEqual(conAviso(f), 'd1,d2', f);
    poner([{ desde: k(0), hasta: '' }]); assert.strictEqual(conAviso(f), 'd2', f + ' sin fecha de vuelta');
    poner([{ desde: k(-5), hasta: k(0) }]); assert.strictEqual(conAviso(f), 'd2', f + ' último día');
    poner([{ desde: k(-5), hasta: k(-1) }]); assert.strictEqual(conAviso(f), 'd1,d2', f + ' ya ha vuelto');
  }
  assert(B.post({ a: 'login', id: 'd1', pin: '1234' }).ok, 'en pausa puede entrar'); poner([]);
  // App
  const b = await chromium.launch(), errs = [];
  for (const [w, h, n] of [[1280, 860, 'escritorio'], [400, 860, 'movil']]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: OUT ? 2 : 1 }); p.on('pageerror', e => errs.push(e.message));
    await p.route('https://**', r => r.abort());
    await p.addInitScript(() => location.protocol === 'http:' && localStorage.setItem('abs2-auth', JSON.stringify({ modo: 'coach', clave: 'clave123' })));
    await p.goto('http://localhost:8798/'); await p.waitForTimeout(1000);
    const ir = t => p.evaluate(t => { S.tab = t; marcoCoach(); renderCoach(); }, t), txt = s => p.locator(s).allInnerTexts().then(x => x.join('\n')), foto = async x => { if (OUT) { await p.evaluate(() => { const t = document.querySelector('#toast'); if (t) t.style.display = 'none'; }); await p.screenshot({ path: `${OUT}/${x}-${n}.png` }); } };
    await ir('inicio'); assert(/Iago/.test(await txt('.avisos')), 'sin pausa hay avisos suyos'); const filas = await p.locator('.urow2').count(), nSes = await p.evaluate(() => D.sesion.length); // la app añade sola los planes de Noa, Nacho y Hyrox
    await ir('dep');
    // Un clic en la lista pausa (sin fecha) y otro reactiva
    await foto('lista'); await p.locator('[data-paus="d1"]').click(); await p.waitForTimeout(500);
    assert.deepStrictEqual(dep('d1').pausas, [{ desde: k(0), hasta: '' }]); assert.strictEqual(await p.locator('dialog[open]').count(), 0);
    await p.locator('[data-react="d1"]').click(); await p.waitForTimeout(500); assert.deepStrictEqual(dep('d1').pausas, []);
    await p.locator('[data-d="d1"]').click(); await foto('ficha');
    await p.fill('#pauF', k(12)); await p.click('#pauG'); await p.waitForTimeout(500);
    assert.deepStrictEqual(dep('d1').pausas, [{ desde: k(0), hasta: k(11) }]);
    await ir('inicio'); assert(!/Iago/.test(await txt('.avisos')), 'en pausa no hay avisos'); assert.strictEqual(await p.locator('.urow2').count(), filas - 1); assert(/Iago/.test(await txt('.pauln'))); await p.locator('.pauln').scrollIntoViewIfNeeded(); await foto('inicio');
    assert(await p.evaluate(() => cumplido(byId('sesion', 'b'), byId('deportista', 'd1'), '2999-01-01') === null && cumplido(byId('sesion', 'a'), byId('deportista', 'd1'), '2999-01-01') === 0), 'solo se perdona lo de la pausa');
    assert.strictEqual(await p.evaluate(() => { const d = byId('deportista', 'd1'), v = d.pausas; d.pausas = [{ desde: '2020-01-01', hasta: key(addDays(today(), 1)) }]; const r = avisosCoach().filter(a => a.k.startsWith('pau:')).length; d.pausas = v; return r; }), 1, 'avisa de que vuelve');
    await ir('dep'); await foto('deportistas');
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no se sale de la pantalla');
    await p.locator('.paus [data-react]').click(); await p.waitForTimeout(500);
    assert.deepStrictEqual(dep('d1').pausas, []); assert.strictEqual(await p.evaluate(() => D.sesion.length), nSes, 'no se borra ninguna sesión');
    await p.close();
  }
  assert.deepStrictEqual(errs, []); console.log('PAUSA OK'); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
