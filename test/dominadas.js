// Los ejercicios nuevos de la progresión de dominadas se añaden una vez, sin pisar cambios, y salen al buscar «dominada»
const {chromium}=require('playwright');const assert=require('assert');const srv=require('./server.js')(8780);const B=global.__B;
(async()=>{B.post({a:'coach',op:'crearClave',clave:'clave123'});
B.post({a:'coach',op:'guardar',clave:'clave123',docs:[{tipo:'ejercicio',doc:{id:'dominada-rack-chin',nombre:'Mi dominada',deporte:'fuerza',cat:'Fuerza · Tracción',video:'https://youtu.be/zJ9AkMdlyKo'}}]});
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1100,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route('https://**',r=>r.abort());
await p.addInitScript(()=>{localStorage.setItem('abs2-auth',JSON.stringify({modo:'coach',clave:'clave123'}));localStorage.setItem('abs2-tab','"bib"')});
const ejs=()=>B.post({a:'coach',op:'todo',clave:'clave123'}).datos.ejercicio.filter(e=>/^dominada-/.test(e.id));
await p.goto('http://localhost:8780/');await p.waitForTimeout(2500);
assert.equal(ejs().length,3);assert.equal(ejs().find(e=>e.id==='dominada-rack-chin').nombre,'Mi dominada');
await p.reload();await p.waitForTimeout(1500);assert.equal(ejs().length,3);
const nombres=await p.evaluate(()=>{elegirEjercicio('fuerza',()=>{});const q=document.querySelector('#pkQ');q.value='dominada';q.oninput({target:q});return [...document.querySelectorAll('#pkL [data-pe] b')].map(x=>x.textContent)});
assert.deepEqual(nombres,['Dominada boca abajo en banco inclinado','Dominada con pies en el suelo','Mi dominada']);
const v=await p.evaluate(()=>{const e=D.ejercicio.find(x=>x.id==='dominada-banco-inclinado');document.querySelector('#pk').close();abrirVideo(vidId(e.video),e.nombre,clip(e.video).s,clip(e.video).e);return document.querySelector('#vd iframe').src});
assert(v.includes('hLo0pN3Ha4M')&&v.includes('loop=1'));
assert.deepEqual(errs,[]);console.log('OK',nombres);await b.close();srv.close();process.exit(0);})().catch(e=>{console.error(e);process.exit(1)});
