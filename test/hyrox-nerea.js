// El plan Hyrox de mayo se copia al perfil de Nerea López sin tocar el de David
const {chromium}=require('playwright');
const srv=require('./server.js')(8773);const B=global.__B;
(async()=>{const b=await chromium.launch();const errs=[];
const p=await (await b.newContext({viewport:{width:1280,height:860}})).newPage();
p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept());
await p.route('https://**',r=>r.abort());await p.clock.setFixedTime(new Date(2026,11,31,9));
await p.goto('http://localhost:8773/');await p.waitForTimeout(400);
await p.click('#vc');await p.fill('#cl','clave123');await p.fill('#cl2','clave123');await p.click('#fc button');await p.waitForTimeout(4000);
await p.evaluate(()=>{guardar([{tipo:'deportista',doc:{id:'nl1',nombre:'Nerea López'}}]);});await p.waitForTimeout(1500);
await p.evaluate(async()=>{LS.set('abs2-mig-hyrox-nerea',false);await importarHyroxNerea();});await p.waitForTimeout(3000);
const dat=B.post({a:'coach',op:'todo',clave:'clave123'}).datos;
const nl=dat.sesion.filter(x=>x.id.startsWith('hyx-nl-')), dv=dat.sesion.filter(x=>x.id.startsWith('hyx-my-'));
const ids=new Set(dat.sesion.map(x=>x.id));
console.log('Nerea',nl.length,'todas suyas',nl.every(x=>x.dep==='nl1'),'primera',nl.map(x=>x.fecha).sort()[0],'| David',dv.length,'suyas',dv.every(x=>x.dep!=='nl1'),'| duplicados',dat.sesion.length-ids.size);
console.log('errores',errs);await b.close();srv.close();process.exit(0);})();
