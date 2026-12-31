// Plan rehecho con formato Hyrox Program: sustituye por id y David ve la sesión del 18/12
const {chromium}=require('playwright');
const srv=require('./server.js')(8772);const B=global.__B;
(async()=>{const b=await chromium.launch();const errs=[];
const p=await (await b.newContext({viewport:{width:1280,height:860}})).newPage();
p.on('pageerror',e=>errs.push('coach: '+e.message));p.on('dialog',d=>d.accept());
await p.route('https://**',r=>r.abort());await p.clock.setFixedTime(new Date(2026,11,18,11));
await p.goto('http://localhost:8772/');await p.waitForTimeout(400);
await p.click('#vc');await p.fill('#cl','clave123');await p.fill('#cl2','clave123');await p.click('#fc button');await p.waitForTimeout(4000);
const dat=B.post({a:'coach',op:'todo',clave:'clave123'}).datos;
const dl=dat.deportista.find(x=>x.nombre==='David Lata');
const v=dat.sesion.find(x=>x.id==='hyx-my-c23-18'), m=dat.sesion.find(x=>x.id==='hyx-my-c22-d3'), x16=dat.sesion.find(x=>x.id==='hyx-my-c23-16');
const ids=new Set(dat.sesion.map(x=>x.id));
const s2=dat.sesion.find(x=>x.id==='hyx-my-c21-d6');console.log('2/1 biserie:',JSON.stringify(s2).includes('Peso muerto rumano a una pierna'));const c25=dat.sesion.find(x=>x.id==='hyx-my-c22-d5');console.log('25/12:',c25&&c25.titulo,c25&&c25.dep===dl.id);console.log('trineo hoy:',JSON.stringify(v).includes('Sled pull'),'18/12:',v&&v.titulo,'| 23/12:',m&&m.titulo,'| 16/12 intacto:',x16&&x16.titulo);
console.log('sesiones del plan',dat.sesion.filter(x=>x.plan&&x.plan.id==='hyrox-mayo-27').length,'duplicados',dat.sesion.length-ids.size,'todas suyas',dat.sesion.filter(x=>x.plan&&x.plan.id==='hyrox-mayo-27').every(x=>x.dep===dl.id));
const q=await (await b.newContext({viewport:{width:390,height:844}})).newPage();q.on('pageerror',e=>errs.push('dep: '+e.message));
await q.route('https://**',r=>r.abort());await q.clock.install({time:new Date(2026,11,18,9)});
await q.goto('http://localhost:8772/');await q.waitForTimeout(500);
await q.fill('#dn','David Lata');await q.fill('#pn','1234');await q.click('#fd button');await q.clock.runFor(2500);
if(!(await q.$eval('#pn2W',e=>e.classList.contains('hidden')).catch(()=>true))){await q.fill('#pn2','1234');await q.click('#fd button');}
for(let i=0;i<20;i++){await q.clock.runFor(300);await new Promise(r=>setTimeout(r,300));if(await q.evaluate(()=>document.body.innerText.includes('Mi carga')))break;}
await q.clock.runFor(1000);await new Promise(r=>setTimeout(r,500));
const txt=await q.evaluate(()=>document.body.innerText);console.log('David ve hoy (18/12):',/Específico con fuerza/.test(txt));
await q.screenshot({path:'/home/user/gen/david-18.png',fullPage:true});
console.log('errores',errs);await b.close();srv.close();process.exit(0);})();
