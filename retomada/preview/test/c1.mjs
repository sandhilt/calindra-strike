import { spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const [,,port,name,file]=process.argv;const steps=(await import('./'+file)).default;
const p = spawn('chromium', ['--headless=new','--autoplay-policy=no-user-gesture-required','--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--remote-debugging-port='+port,'--user-data-dir='+process.cwd()+'/prof'+port,'--window-size=1100,700','about:blank'],{stdio:'ignore'});
const wait = ms => new Promise(r => setTimeout(r, ms)); let t; for (let i=0;i<40&&!t;i++){await wait(250);try{t=(await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x=>x.type==='page')}catch{}}
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r); let id=0; const pend=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)pend.get(m.id)?.(m);else if(m.method==='Runtime.exceptionThrown')console.log('EXC',JSON.stringify(m.params.exceptionDetails).slice(0,700))};
const send=(method,params={})=>new Promise(r=>{pend.set(++id,r);ws.send(JSON.stringify({id,method,params}))}); const ev=async x=>{const r=(await send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true})).result;return r.exceptionDetails?r.exceptionDetails.exception?.description:r.result.value};
await send('Runtime.enable');await send('Page.enable');await send('Page.navigate',{url:'file://'+process.cwd()+'/base3d.html'});
for(let i=0;i<120&&!(await ev('!!window.preview'));i++)await wait(250);
if(!(await ev('!!window.preview'))){console.log('page did not load');p.kill();process.exit(1)}
const J=x=>ev(`JSON.stringify((()=>{const p=preview,m=p.me,K=p.K,put=(k,x,z,y,yaw)=>{p.go(k);Object.assign(m,{x,z,y,yaw,pitch:-.05,vy:0});p.quiet=1e9},key=(c,sec)=>{for(const k of c)p.keys[k]=1;p.run(sec);for(const k of c)p.keys[k]=0},R=v=>Math.round(v);p.quiet=1e9;${x}})())`);
const shot=async n=>{await wait(900);writeFileSync(n+'.png',Buffer.from((await send('Page.captureScreenshot')).result.data,'base64'))};
for(const [k,x,s] of steps){console.log(k,await J(x));if(s)await shot(name+'-'+k)}
ws.close();p.kill();process.exit(0);