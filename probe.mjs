import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';
const {webkit:chromium}=createRequire(import.meta.url)('playwright');
const T={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json'};
const b=await chromium.launch();
const codes=JSON.parse(fs.readFileSync('app/counties.json')).map(c=>c.fips);
const V=c=>Buffer.from(JSON.stringify({visits:c.map(f=>({fips:f,visitedOn:'2026-01-05'}))}));
for(const [tag,dist] of [['1.3.11','live/'],['1.4.0','dist/']]){
 const s=http.createServer((q,r)=>{let n=new URL(q.url,'http://x').pathname.replace('/ohio-courthouses/','')||'index.html';const f=path.join(dist,n);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(fs.readFileSync(f))}).listen(0);
 await new Promise(o=>s.on('listening',o));
 const c=await b.newContext({viewport:{width:390,height:760},deviceScaleFactor:3,isMobile:true,hasTouch:true});await c.route(/fonts\.g/,r=>r.abort());
 const p=await c.newPage();await p.goto(`http://localhost:${s.address().port}/ohio-courthouses/`);await p.waitForTimeout(400);
 await p.setInputFiles('#old',{name:'m.json',mimeType:'application/json',buffer:V(codes)});await p.waitForTimeout(300);
 for(const [n,cs] of [['Sam',codes.filter((_,i)=>i%5<4)],['Pat',codes.filter((_,i)=>i%5>2)],['Kim',codes.filter((_,i)=>i%5===2)]]){await p.setInputFiles('#pal',{name:'x.json',mimeType:'application/json',buffer:V(cs)});await p.waitForTimeout(200);await p.evaluate(()=>document.querySelector('#menubox').open||document.querySelector('#menuon').click());await p.fill('#palname',n);await p.tap('#palok');await p.waitForTimeout(200);await p.evaluate(()=>document.querySelector('#menuoff').click())}
  for(const rate of [1,2]){
 const r=await p.evaluate(async()=>{const m=document.querySelector('#map'),b=m.getBoundingClientRect();const t=[];let last=performance.now();
  for(let i=0;i<60;i++){m.dispatchEvent(new WheelEvent('wheel',{ctrlKey:true,deltaY:i<30?-12:12,clientX:b.x+b.width/2,clientY:b.y+b.height/2,bubbles:true,cancelable:true}));await new Promise(o=>requestAnimationFrame(o));const n=performance.now();t.push(n-last);last=n}
  t.sort((a,b)=>a-b);return {median:+t[30].toFixed(1),mean:+(t.reduce((a,b)=>a+b)/60).toFixed(1),slowest:+t[57].toFixed(1)}});
 console.log('::notice::zoom',tag,'try',rate,JSON.stringify(r))}
 await c.close();s.close();
}
await b.close();
