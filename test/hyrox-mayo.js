// Comprueba que el plan Hyrox de mayo se carga en el perfil de David Lata y que él lo ve
const {chromium}=require('playwright');
const srv=require('./server.js')(8771);const B=global.__B;
(async()=>{const b=await chromium.launch();const errs=[];
const p=await (await b.newContext({viewport:{width:1280,height:860}})).newPage();
p.on('pageerror',e=>errs.push('coach: '+e.message));p.on('dialog',d=>d.accept());
await p.route('https://**',r=>r.abort());await p.clock.setFixedTime(new Date(2026,11,21,10));
await p.goto('http://localhost:8771/');await p.waitForTimeout(400);
await p.click('#vc');await p.fill('#cl','clave123');await p.fill('#cl2','clave123');await p.click('#fc button');await p.waitForTimeout(2500);
const dat=B.post({a:'coach',op:'todo',clave:'clave123'}).datos;
const dl=dat.deportista.find(x=>x.nombre==='David Lata');
const s=dat.sesion.filter(x=>x.plan&&x.plan.id==='hyrox-mayo-27');
const tr=dat.sesion.filter(x=>x.id&&x.id.startsWith('hyx-my-c23-'));console.log('transición',tr.length,tr.every(x=>x.dep===dl.id));const x16=dat.sesion.find(x=>x.id==='hyx-my-c23-16');const fz=dat.sesion.filter(x=>x.plan&&x.plan.id==='hyrox-mayo-27'&&x.deporte==='fuerza'&&x.bloques.some(b=>b.nombre.startsWith('Prevención')));console.log('fuerza con prevención',fz.length,'explosiva',fz.filter(x=>x.bloques.some(b=>b.nombre==='Fuerza explosiva')).length);console.log('miércoles 16:',x16&&x16.titulo,x16&&x16.dep===dl.id);console.log('perfil',!!dl,'sesiones mayo',s.length,'todas en su perfil',s.every(x=>x.dep===dl.id),'de',s[0]&&s[0].fecha,'a',s[s.length-1]&&s[s.length-1].fecha);
// segunda carga no duplica
await p.reload();await p.waitForTimeout(1500);
console.log('tras recargar (137+5)',B.post({a:'coach',op:'todo',clave:'clave123'}).datos.sesion.filter(x=>x.plan&&x.plan.id==='hyrox-mayo-27').length);
// David entra como deportista
const q=await (await b.newContext({viewport:{width:390,height:844}})).newPage();q.on('pageerror',e=>errs.push('dep: '+e.message));
await q.route('https://**',r=>r.abort());await q.clock.install({time:new Date(2026,11,16,9)});
await q.goto('http://localhost:8771/');await q.waitForTimeout(500);
await q.fill('#dn','David Lata');await q.fill('#pn','1234');await q.click('#fd button');await q.clock.runFor(1500);await q.clock.runFor(1000);if(!(await q.$eval('#pn2W',e=>e.classList.contains('hidden')).catch(()=>true))){await q.fill('#pn2','1234');await q.click('#fd button');await q.clock.runFor(3000);}
for(let i=0;i<20;i++){await q.clock.runFor(300);await new Promise(r=>setTimeout(r,300));if(await q.evaluate(()=>document.body.innerText.includes('Mi carga')))break;}await q.clock.runFor(1000);await new Promise(r=>setTimeout(r,500));const txt=await q.evaluate(()=>document.body.innerText);console.log('ve la sesión de hoy:',/Fuerza \+ ergos en grupo de 5/.test(txt),(txt.match(/Hyrox mayo[^·]{0,5}·[^\n]{0,60}/g)||[]).slice(0,3));
await q.screenshot({path:'/home/user/gen/david-hoy.png',fullPage:true});
console.log('errores',errs);await b.close();srv.close();process.exit(0);})();
