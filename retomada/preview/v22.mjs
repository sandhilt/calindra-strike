import { readFileSync, writeFileSync } from 'node:fs';
let s=readFileSync('base3d-v21.html','utf8');
const r=(a,b,m=1)=>{const n=s.split(a).length-1;if(n!==m)throw Error(n+' x '+a.slice(0,90));s=s.split(a).join(b)};
const code=f=>{const t=readFileSync(f,'utf8'),i=t.indexOf('\n',t.indexOf('```'))+1;return t.slice(i,t.indexOf('```',i))};
const loot='// ---- what the base hides: guns, room rewards,';
r(loot,code('dorm/codex.txt')+'\n'+readFileSync('v22-dorm.js','utf8')+loot);
// the plain brown table and its two stools give way to the new furniture
r("b(-1130,0,-760,-1010,34,-700,'#5a4a30');for(const x of[-1120,-1050])b(x,0,-690,x+30,18,-664,'#4b3e2a');","");
// nitrogen level, from the agy review: plinth and kerb under each tank, elbows where the headers used to stop in the air
r(" flush(tanks.map(q=>{const k=q.room.k",readFileSync('v22-cryo.js','utf8')+" flush(tanks.map(q=>{const k=q.room.k");
r("both(k=>{const Q=(a,b,c,d)=>pipe(","both(k=>{for(const[x,z]of[[300,300],[622,300],[460,-300],[738,150]]){const X=x*k*K,Z=z*k*K;P(new T.SphereGeometry(8.4,14,10),M.alu,X,148,Z);P(cyl,M.alu,X,185,Z,0,0,0,[7,74,7]);P(new T.TorusGeometry(8,1.3,6,18),M.weld,X,166,Z,PI/2)}const Q=(a,b,c,d)=>pipe(");
// ---- satellite link, fuel, falling aircraft, talking zombies and radio interference (Codex and agy)
const fix=(t,l)=>{for(const[a,b]of l){if(t.split(a).length!==2)throw Error('fix '+a.slice(0,60));t=t.replace(a,()=>b)}return t};
const link=fix(code('air/link.txt').replace(/\bfuel\b/g,'tankF'),[["spot(-560, -560, 0)","[-540, 240]"],["  S.add(model);\n  const { head","  S.add(model);\n  solids.push({ a: x - 24, b: 0, c: z - 24, d: x + 24, e: 70, f: z + 24, done: 1 });\n  const { head"],["    S.add(model);\n    return { x: px","    S.add(model);\n    solids.push({ a: px - 58, b: 0, c: pz - 30, d: px + 58, e: 56, f: pz + 30, done: 1 });\n    return { x: px"]]);
const fall=fix(code('air/crash.txt'),[["rotation:i*2.4,","rotation:smoky ? i*2.4 : (i%3-1)*.14,"],["return {start,tick(dt,t) {","return {start,jet:jetCrash,heli:heliCrash,busy:()=>jetCrash.phase||heliCrash.phase,tick(dt,t) {"]]);
const chat=fix(code('air/voice.txt'),[["PITCH[(z.ph || 0) % 7]","PITCH[Math.floor((z.ph || 0) * 7) % 7]"],["(typeof crash !== 'undefined' && crash && (crash.t >= 0 || crash.on))","crash.busy() > 0"]]);
const LOOP="let last=0;const frame=ms=>";
r(LOOP,code('air/models.txt')+'\nconst AM=AirModels(T);\n'+link+'\n'+fall+'\n'+chat+'\nconst airAll=(dt,t)=>{crashTick(dt,t);satTick(dt,t);fuelTick(dt,t);ztalkTick(dt,t);rfiTick(dt,t);if(RDG)RDG.gain.value=rfiDip()};\n'+LOOP);
r("coreTick(dt,t);","coreTick(dt,t);airAll(dt,t);");r("coreTick(1/30,t);","coreTick(1/30,t);airAll(1/30,t);");
r("coreHud(h);","coreHud(h);airHud(h);");r("coreUse(it);","coreUse(it);satUse(it);fuelUse(it);");
r("wardDeal();heliHold();Object.assign(core,","wardDeal();heliHold();airReset();Object.assign(core,");
r("life=100;say(","life=100;fuelDrop();say(",s.split('life=100;say(').length-1);
r("if(HC.s!=='gone')return false;talk=null;","if(HC.s!=='gone'||satBlocks())return false;talk=null;");
r("const h=HC.s==='gone';if(h)heliCall();","const h=HC.s==='gone'&&heliCall();");
r("(h?', helicóptero a caminho.':'.')","(h?', helicóptero a caminho.':sat.pending?'. O resgate espera o satélite: alinhe a antena no pátio.':'.')");
r("()=>heliCall()||say('O heliporto ainda está ocupado',2)","()=>HC.s==='gone'?heliCall():say('O heliporto ainda está ocupado',2)");
r("const p=heliAt(0),txt={broken","if(fuelText()!==null)return;const p=heliAt(0),txt={broken");
r("const board=()=>{","const board=()=>{if(fuelBlocks())return;");
r("heli.rotation.set(-.16*Math.min(1,a*3),.62,Math.sin(t*1.7)*.02*Math.min(1,d*3));","heli.rotation.set(-.16*Math.min(1,a*3),.62,Math.sin(t*1.7)*.02*Math.min(1,d*3));if(n===dt&&rescueFalls()&&rescueCrash())return;");
// the voice goes through one gain that the interference dips, and the words break up on screen
r("RD=BaseRadio(A,master)","RDG=A.createGain();RDG.connect(master);RD=BaseRadio(A,RDG)");r("let RD=null,","let RDG=null,RD=null,");
r("'Rádio, Suporte: ')+s;","'Rádio, Suporte: ')+rfiGarble(s);");
r("lastCall=i;call(CALLS[i])}\n","lastCall=i;call(rfi.v>.3&&Math.random()<.5?pick(RFI_CALLS):CALLS[i])}\n");
r("shock:!!zap.s};","shock:!!zap.s,sat:!sat.ok};");
r("ALERT.heli=[","ALERT.sat=[['base','Suporte, perdemos o satélite!'],['suporte','Base, abra um chamado pelo portal.'],['base','O portal precisa de internet!']];ALERT.heli=[");
r("(air0>0?.3:1)","(air0>0?.3:1)*(rfi.v>.55?rfiDip():1)");
r("play('drown',1);say(","play('drown',1);fuelDrop();say(");
r("e fuja pelo heliporto.'","abasteça o helicóptero com dois galões e fuja pelo heliporto. Sem satélite não há resgate: alinhe a antena no pátio.'");
r('window.preview={',"window.preview={sat,SAT,satDown,satBlocks,tankF,FUEL,crash,crashStart,rescueCrash,ztalk,ztalkStart,ZTALK,rfi,rfiGarble,rfiDip,RFI_CALLS,say:()=>$('say').textContent,");
r('window.preview={','window.preview={dorm,');
writeFileSync('base3d.html',s);
