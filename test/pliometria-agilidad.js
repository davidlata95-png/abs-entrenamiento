// La progresión de pliometría y agilidad se añade una vez a la biblioteca y se puede prescribir con sus series, tiempo y descanso
const {chromium}=require('playwright');const assert=require('assert');const srv=require('./server.js')(8779);const B=global.__B;
(async()=>{B.post({a:'coach',op:'crearClave',clave:'clave123'});
B.post({a:'coach',op:'guardar',clave:'clave123',docs:[{tipo:'ejercicio',doc:{id:'plio-agil-2',nombre:'Mi versión',deporte:'fuerza',cat:'Accesorios',video:'https://youtu.be/0Wp6OtSf98o'}}]});
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1100,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route('https://**',r=>r.abort());
await p.addInitScript(()=>{localStorage.setItem('abs2-auth',JSON.stringify({modo:'coach',clave:'clave123'}));localStorage.setItem('abs2-tab','"bib"')});
const ejs=()=>B.post({a:'coach',op:'todo',clave:'clave123'}).datos.ejercicio.filter(e=>/^plio-agil-/.test(e.id));
await p.goto('http://localhost:8779/');await p.waitForTimeout(2500);
assert.equal(ejs().length,6);assert.equal(ejs().find(e=>e.id==='plio-agil-2').nombre,'Mi versión');
await p.reload();await p.waitForTimeout(1500);assert.equal(ejs().length,6);
const r=await p.evaluate(()=>{const e=D.ejercicio.find(x=>x.id==='plio-agil-1'),it=itemDesde(e);return{it,n:nSeries({},it),c:D.ejercicio.filter(x=>/^plio-agil/.test(x.id)).map(x=>[vidId(x.video),clip(x.video).e-clip(x.video).s])}});
assert.equal(r.n,3);assert.equal(r.it.reps,'10"');assert.equal(r.it.desc,'60-90"');assert(r.c.every(([v,d])=>v&&d<=10));
// Prescribirla desde el editor de sesión: el selector la encuentra en orden y el ejercicio queda en pantalla
const nombres=await p.evaluate(()=>{elegirEjercicio('fuerza',()=>{});const q=document.querySelector('#pkQ');q.value='agilidad';q.oninput({target:q});return [...document.querySelectorAll('#pkL [data-pe] b')].map(x=>x.textContent)});
assert.equal(nombres.length,5);assert.deepEqual(nombres,[...nombres].sort());
if(process.env.CAPTURA)await p.screenshot({path:process.env.CAPTURA});
assert.deepEqual(errs,[]);console.log('OK',nombres,r);await b.close();srv.close();process.exit(0);})().catch(e=>{console.error(e);process.exit(1)});
