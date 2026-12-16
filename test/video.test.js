// Vídeos de técnica, resumen del aviso diario y aviso de fin de mesociclo
const { load } = require('./fake.js'); const assert = require('assert');
const pushes = [];
global.__strava = (u, o) => { if (/onesignal/.test(u)) pushes.push(JSON.parse(o.payload)); return { code: 200, body: '{}' }; };
const { post, ctx } = load();
post({ a: 'coach', op: 'crearClave', clave: 'abcd1' });
post({ a: 'coach', op: 'pushConfig', clave: 'abcd1', appId: 'app', key: 'k' });
const hoy = new Date().toISOString().slice(0, 10), ayer = new Date(Date.now() - 864e5).toISOString().slice(0, 10), antes = new Date(Date.now() - 8 * 864e5).toISOString().slice(0, 10);
post({ a: 'coach', op: 'guardar', clave: 'abcd1', docs: [
  { tipo: 'deportista', doc: { id: 'd1', nombre: 'Lucía', pin: '1234' } }, { tipo: 'deportista', doc: { id: 'd2', nombre: 'Otro', pin: '9999' } },
  { tipo: 'plan', doc: { id: 'p1', nombre: 'High Force', semanas: 2 } },
  { tipo: 'sesion', doc: { id: 's0', dep: 'd1', fecha: antes, deporte: 'fuerza', titulo: 'Día 1', plan: { id: 'p1', semana: 1 }, bloques: [{ items: [{ nombre: 'Sentadilla', reps: '5' }] }] } },
  { tipo: 'sesion', doc: { id: 's1', dep: 'd1', fecha: ayer, deporte: 'fuerza', titulo: 'Día 2', plan: { id: 'p1', semana: 2 }, bloques: [{ items: [{ nombre: 'Sentadilla', reps: '5' }] }] } },
  { tipo: 'sesion', doc: { id: 's2', dep: 'd1', fecha: hoy, deporte: 'fuerza', titulo: 'Torso A', bloques: [{ series: 3, items: [{ nombre: 'Press banca', reps: '8' }, { nombre: 'Remo', reps: '10-10-8' }, { nombre: 'Dominadas', reps: '5', series: 4 }, { nombre: 'Plancha', reps: "30''" }] }] } },
  { tipo: 'sesion', doc: { id: 's3', dep: 'd1', fecha: hoy, deporte: 'natacion', titulo: 'Aeróbico', bloques: [{ items: [{ texto: '400 Suave', dist: '400' }, { texto: '10x100 A2', dist: '1000' }] }] } }] });
// --- resumen del aviso diario
pushes.length = 0; ctx.avisosDiarios();
const p1 = pushes.find(p => p.include_aliases.external_id[0] === 'd1' && /Hoy/.test(p.headings.es));
console.log(p1.headings.es, '|', p1.contents.es.replace(/\n/g, ' / '));
assert.strictEqual(p1.headings.es, 'Hoy hay entreno, Lucía');
assert(p1.contents.es.startsWith('Hoy toca esto. Cuando acabes, márcalo y cuéntame qué tal.\n'));
assert(p1.contents.es.includes('Fuerza · Torso A: Press banca 3×8, Remo 3×10-10-8, Dominadas 4×5 y 1 más'));
assert(p1.contents.es.includes('Natación · Aeróbico: 1.400 m') || p1.contents.es.includes('Natación · Aeróbico: 1400 m'));
const fin = pushes.find(p => /Mesociclo/.test(p.headings.es)); assert(fin && /High Force/.test(fin.contents.es) && /informe=p1/.test(fin.url), 'aviso fin de mesociclo');
assert(!pushes.some(p => p.include_aliases.external_id[0] === 'd2' && /entreno/.test(p.headings.es)), 'sin sesiones no hay aviso (los lunes sí le llega el del check-in)');
// --- vídeos
const b64 = Buffer.from('VIDEO-DE-PRUEBA').toString('base64');
assert.strictEqual(post({ a: 'video', op: 'subir', id: 'd1', pin: '0000', b64 }).error, 'pin');
pushes.length = 0;
let r = post({ a: 'video', op: 'subir', id: 'd1', pin: '1234', b64, mime: 'video/mp4', ses: 's2', k: '0|0', nombre: 'Press banca', fecha: hoy, dur: 12.4 });
assert(r.ok && r.video.file && r.video.dur === 12); const vid = r.video.id;
assert(pushes.some(p => p.include_aliases.external_id[0] === 'coach' && /Vídeo de Lucía/.test(p.headings.es)), 'aviso al entrenador');
r = post({ a: 'video', op: 'ver', id: 'd1', pin: '1234', vid }); assert(r.ok && Buffer.from(r.b64, 'base64').toString() === 'VIDEO-DE-PRUEBA');
assert.strictEqual(post({ a: 'video', op: 'ver', id: 'd2', pin: '9999', vid }).error, 'video', 'otro deportista no lo ve');
assert(post({ a: 'video', op: 'ver', clave: 'abcd1', vid }).ok, 'el entrenador lo ve');
assert(!post({ a: 'video', op: 'ver', clave: 'mala', vid }).ok);
r = post({ a: 'login', id: 'd1', pin: '1234' }); assert(r.videos.length === 1 && r.planes.length === 1 && r.planes[0].nombre === 'High Force');
assert.strictEqual(post({ a: 'login', id: 'd2', pin: '9999' }).videos.length, 0);
// el entrenador corrige: aviso al deportista y el doc se guarda sin la marca
const v = r.videos[0]; v.corr = [{ id: 'c1', t: 2.5, trazos: [{ h: 'flecha', c: '#ff3b30', p: [[.1, .1], [.5, .5]] }], nota: 'Rodillas fuera' }];
pushes.length = 0; post({ a: 'coach', op: 'guardar', clave: 'abcd1', docs: [{ tipo: 'video', doc: { ...v, avisar: true } }] });
assert(pushes.some(p => p.include_aliases.external_id[0] === 'd1' && /corregido/.test(p.headings.es)));
r = post({ a: 'login', id: 'd1', pin: '1234' }); assert(r.videos[0].corr.length === 1 && !('avisar' in r.videos[0]));
post({ a: 'coach', op: 'borrar', clave: 'abcd1', items: [{ tipo: 'video', id: vid }] });
assert(global.__drive[v.file].trashed, 'archivo a la papelera');
console.log('VIDEO OK');
