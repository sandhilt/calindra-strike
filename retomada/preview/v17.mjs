import { readFileSync, writeFileSync } from 'node:fs';
let s=readFileSync('base3d-v16.html','utf8');
const r=(a,b,m=1)=>{const n=s.split(a).length-1;if(n!==m)throw Error(n+' x '+a.slice(0,90));s=s.split(a).join(b)};
// nothing burns indoors on its own: the sprinklers are there, only the fire event does
r(",[1130,0,250,.55,1],[-560,-640,-300,.6,1]]","]");
// the tower lights stop at the first roof or wall between the lamp and the ground
r("const beams=[];both(k=>{",`const BOXES=14,shade=(m,u)=>{m.onBeforeCompile=h=>{Object.assign(h.uniforms,u);h.vertexShader='varying vec3 vW;\\n'+h.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\\nvW=(modelMatrix*vec4(position,1.)).xyz;');h.fragmentShader='varying vec3 vW;uniform vec3 uHead;uniform vec3 uLo['+BOXES+'];uniform vec3 uHi['+BOXES+'];uniform vec4 uRoof;\\nbool dark(){if(uRoof.x<uRoof.z&&(vW.x<uRoof.x||vW.x>uRoof.z||vW.z<uRoof.y||vW.z>uRoof.w))return true;vec3 d=uHead-vW;for(int i=0;i<'+BOXES+';i++){if(uLo[i].x>=uHi[i].x)continue;vec3 a=(uLo[i]-vW)/d,b=(uHi[i]-vW)/d,n=min(a,b),f=max(a,b);float t0=max(max(n.x,n.y),n.z),t1=min(min(f.x,f.y),f.z);if(t0<t1&&t1>.002&&t0<1.)return true;}return false;}\\n'+h.fragmentShader.replace('void main() {','void main() {\\nif(dark())discard;')};return m};const beams=[];both(k=>{`);
r("air('#cfe0ff',.055),0,0,0,head);const disc=add(new T.CircleGeometry(1,40),air('#dfe9ff',.2),0,2.2,0),core=add(new T.CircleGeometry(.72,40),air('#eef4ff',.16),0,2.6,0);disc.rotation.x=core.rotation.x=-PI/2;",
"shade(air('#cfe0ff',.055),U0),0,0,0,head);const disc=add(new T.CircleGeometry(1,40),shade(air('#dfe9ff',.2),U0),0,2.2,0),core=add(new T.CircleGeometry(.72,40),shade(air('#eef4ff',.16),U0),0,2.6,0),top=add(new T.CircleGeometry(1,40),shade(air('#dfe9ff',.26),U1),0,2,0);disc.rotation.x=core.rotation.x=top.rotation.x=-PI/2;");
r(" const cone=add(new T.CylinderGeometry(1,.09,1,28,1,true)"," const none=()=>new T.Vector3(),U0={uHead:{value:head.position},uLo:{value:Array.from({length:BOXES},none)},uHi:{value:Array.from({length:BOXES},none)},uRoof:{value:new T.Vector4()}},U1={...U0,uRoof:{value:new T.Vector4()}};const cone=add(new T.CylinderGeometry(1,.09,1,28,1,true)");
r("beams.push({head,cone,disc,core,l,","beams.push({head,cone,disc,core,top,U0,U1,l,");
r("for(const m of[q.disc,q.core]){m.position.x=x;","{const H=q.head.position,lo=q.U0.uLo.value,hi=q.U0.uHi.value,x0=Math.min(x,H.x)-R0,x1=Math.max(x,H.x)+R0,z0=Math.min(z,H.z)-R0*3,z1=Math.max(z,H.z)+R0*3,near=covers.filter(c=>c.b<300&&c.e>c.b&&c.d>x0&&c.a<x1&&c.f>z0&&c.c<z1&&!(H.x>c.a&&H.x<c.d&&H.z>c.c&&H.z<c.f)),ds=c=>Math.hypot(Math.max(c.a-x,0,x-c.d),Math.max(c.c-z,0,z-c.f));near.sort((a,b)=>ds(a)-ds(b));for(let i=0;i<BOXES;i++){const c=near[i];if(c){lo[i].set(c.a,Math.min(c.b,0),c.c);hi[i].set(c.d,c.e,c.f)}else{lo[i].set(0,0,0);hi[i].set(0,0,0)}}const on=near.filter(c=>x>c.a&&x<c.d&&z>c.c&&z<c.f).sort((a,b)=>b.e-a.e)[0];q.roof=on;q.top.visible=!!on&&power>.5;if(on){q.U1.uRoof.value.set(on.a,on.c,on.d,on.f);const f=(H.y-on.e)/H.y;q.top.position.set(H.x+(x-H.x)*f,on.e+1.8,H.z+(z-H.z)*f);q.top.rotation.set(-PI/2,0,Math.atan2(x-H.x,z-H.z));q.top.scale.set(R0*f,Math.min(3,d/300)*R0*f,1)}}for(const m of[q.disc,q.core]){m.position.x=x;");
r("window.preview={spk,","window.preview={beams,covers,spk,");
{const i=s.indexOf('const pyres=[['),j=s.indexOf('o.l.keep=true;return o});',i);if(i<0||j<0)throw Error('pyres');s=s.slice(0,i)+'const pyres=[];'+s.slice(j+'o.l.keep=true;return o});'.length)}
{const i=s.indexOf('both(k=>{for(const[x,y,z,r]of[[-640,0,-470,150]'),j=s.indexOf('});let dose=0',i);if(i<0||j<0)throw Error('spots');s=s.slice(0,i)+"both(k=>{for(const[x,y,z]of[[-640,0,-470],[1290,0,-560],[540,-200,290],[-420,0,-1180]]){const m=MD.drum('rad');m.position.set(x*k,y,z*k);m.rotation.y=x;S.add(m);solids.push({a:x*k-13,b:y,c:z*k-13,d:x*k+13,e:y+44,f:z*k+13})}"+s.slice(j)}
{const i=s.indexOf('hotspots.slice(1).forEach('),j=s.indexOf('\n',i);if(i<0)throw Error('puddle');s=s.slice(0,i)+s.slice(j+1)}
r("r:260,p:1},{x:X1(640)","r:260,p:.12},{x:X1(640)");r("r:240,p:.9});","r:240,p:.12});");
r("if(walk&&me2.ph<2&&!talk&&(nextCall-=dt)<=0)","if(me2.ph<2&&!talk&&(nextCall-=dt)<=0)");r("nextCall=40+Math.random()*35","nextCall=30+Math.random()*30");
r("gas:gas.t>=0,fire","gas:gas.t>=0,heli:HC.s==='broken',boom:HC.s==='burning',fire");
r("it('heli',0,0,176,150,'E embarca no helicóptero',()=>rebooted?board():say('Reinicie o sistema no terminal antes de fugir',4));","heliUse(it);");
r("if(flood>0)h.push('Água:","{const q=heliHud();if(q)h.push(q)}if(flood>0)h.push('Água:");
r("beds.fire.set(on*(q?heat(q)*d:0))","beds.fire.set(on*Math.max(fireNear,q?heat(q)*d:0))");
// plain crates become goods on pallets
r("(o.roof?roofs:drawn).push(q)};","(o.pal?pals:o.roof?roofs:drawn).push(q)};const pals=[];");
r("b(x-19,h-38,z-19,x+19,h,z+19,'#6d5a34');","b(x-19,h-38,z-19,x+19,h,z+19,'#6d5a34',{pal:1});");
// two basins in the cave floor, with steps on the inner side
r("const H=n<3?[","const H=n===3?[1,-1].map(k=>[Math.min(70*k,235*k),Math.min(170*k,285*k),Math.max(70*k,235*k),Math.max(170*k,285*k)]):n<3?[");
r("const MINE=[1,-1]","for(const k of[1,-1]){const c='#3d4a47',B=(a,y,z,d,e,f)=>box(a*k,y,z*k,d*k,e,f*k,c);B(62,-944,162,243,-924,293);B(62,-924,162,70,-860.2,293);B(235,-924,162,243,-860.2,293);B(70,-924,162,235,-860.2,170);B(70,-924,285,235,-860.2,293);for(let i=0;i<4;i++)B(70+i*15,-924,170,85+i*15,-873-i*13,285)}const MINE=[1,-1]");
r("*dt*slow()*drag()*","*dt*slow()*wade()*drag()*");
r("radioTick(dt);mineTick(dt,t);","radioTick(dt);mineTick(dt,t);dripTick(dt,t);waterTick(dt,t);");r("radioTick(1/30);mineTick(1/30,t);","radioTick(1/30);mineTick(1/30,t);dripTick(1/30,t);waterTick(1/30,t);");
r("contencao:['S4","lencol:['Lençol freático',45,215,-PI/2-.35,-860],contencao:['S4");
r("\nlet last=0;const frame=ms=>{","\n"+readFileSync('v17-extra.js','utf8')+"\nlet last=0;const frame=ms=>{");
r("window.preview={beams,","window.preview={sweep,pals,spots,drops,wade,lakeAt,LAKE,beams,");
// the parked helicopter: still until boarded, then the blades wind up before it lifts
r(" rotor.rotation.y+=dt*(fly>=0?22:rebooted?14:1.2);tailR.rotation.x+=dt*(fly>=0||rebooted?30:3);"," spin+=Math.max(-dt*5,Math.min(dt*(2+spin*.28),(fly>=0||HC.spin?26:0)-spin));rotor.rotation.y+=dt*spin;tailR.rotation.x+=dt*spin*1.4;const air=Math.max(0,fly-SPOOL);");
r("let rebooted=false,boot=0,fly=-1,","const SPOOL=5;let spin=0,rebooted=false,boot=0,fly=-1,");
r("Math.min(1,fly/5)","Math.min(1,air/5)");r("f=Math.max(0,fly-4),go=","f=Math.max(0,air-4),go=");r("Math.sin(fly*1.7)*.03","Math.sin(fly*1.7)*.03*Math.min(1,air)");r("Math.min(60,fly*8)","Math.min(60,air*8)");r("fly>9&&calm","fly>9+SPOOL&&calm");r("if(fly>14)home()","if(fly>14+SPOOL)home()");
r("const home=()=>{fly=-1;","const home=()=>{fly=-1;spin=0;");r("if(fly>=0){fly=-1;rebooted=false;","if(fly>=0){fly=-1;spin=0;rebooted=false;");
r("say('Todo mundo a bordo. Segurem firme!',4)","say('Todo mundo a bordo. Ligando o motor...',4)");
r("beds.chop.set((opt.som?1:0)*chopV)","beds.chop.set((opt.som?1:0)*Math.max(chopV,Math.min(1,spin/26)*far(heli.getWorldPosition(new T.Vector3()).x,heli.getWorldPosition(new T.Vector3()).z,1500)))");
// radiation spill
r("const SEAL=6,","const spill={q:null,t:-1,p:0,next:110};const SEAL=6,");
r("if(burning()||power<.5)return false;","if(burning()||spill.q||power<.5)return false;");
r("Porta lacrada: contenção de incêndio","Porta lacrada: sala em contenção");
r("if(flood>0)h.push('Água","if(spill.q)h.push(spill.t<SEAL?'Portas lacram em '+Math.ceil(SEAL-spill.t)+' s':'Vazamento radioativo '+spill.q.on+' '+spill.q.nm+': '+Math.ceil(29-spill.t)+' s');if(flood>0)h.push('Água");
r("const radAt=p=>{let v=0;","const radAt=p=>{let v=spill.q&&inside(spill.q,p)?spill.p:0;");
r("fire:!!burning()}","fire:!!burning(),spill:!!spill.q}");
r("dripTick(dt,t);","dripTick(dt,t);spillTick(dt,t);accidents(dt,t);");r("dripTick(1/30,t);","dripTick(1/30,t);spillTick(1/30,t);accidents(1/30,t);");
r("window.preview={sweep,","window.preview={HC,heliBreak,heliFail,heliCall,heliQ,radios,casks,caskG,wrecks,wreck,tip,seeps,blaze,heli,spill,leakRoom,get spin(){return spin},radAt,sweep,");
r("b.t=0;b.x=q.x;","b.t=0;b.y=0;b.x=q.x;");r("18+p*(50+i%3*34)","b.y+18+p*(50+i%3*34)");r("14+Math.sqrt(p)*(w?70","b.y+14+Math.sqrt(p)*(w?70");
// straight ducts: the steps stay as hidden solids
r("if(!o.look)solids.push(q);if(!o.ghost)","if(!o.look)solids.push(q);if(!o.ghost&&!o.hid)");
{const i=s.indexOf("b(500,y-10,z1,544,y,z2,'#9aa3a0');"),j=s.indexOf("b(494,0,700,500,66,706",i);let q=s.slice(i,j);q=q.replaceAll("'#9aa3a0',o)","'#9aa3a0',{hid:1})").replaceAll("'#9aa3a0')","'#9aa3a0',{hid:1})").replace("b(500,y,z1,544,y+.8,z1+3,'#b9a03a',{look:1})","").replace("b(497,Math.min(-1,y+63),z1,547,0,z2,FL)","{b(497,Math.min(-1,y+63),z1,547,0,z2,FL,{hid:1});b(497,-6,z1,547,0,z2,FL,{look:1})}");if(!q.includes('hid'))throw Error('duct0');s=s.slice(0,i)+q+s.slice(j)}
{const i=s.indexOf("const VT2='#9aa3a0',slope="),j=s.indexOf(" slope(-200,1);",i);let q=s.slice(i,j);const a=q.indexOf('b(x1,y-10'),z=q.indexOf('}for(const z of[-200,-150])');let m=q.slice(a,z).replaceAll(',VT2)',',VT2,{hid:1})').replace("L,-147,FL)","L,-147,FL,{hid:1})").replace("if(up<=0&&up>-60)b(","if(up<=0&&up>-60)b(x1,L-6,-197,x2,L,-147,FL,{look:1});if(up<=0&&up>-60)b(").replace("b(x1,y,-194,x1+dir*3,y+.8,-150,'#b9a03a',{look:1})","");q=q.slice(0,a)+m+q.slice(z);s=s.slice(0,i)+q+s.slice(j)}
r("me.x+=x;me.z+=z;me.y+=18}","me.x+=x;me.z+=z;me.y+=18;eye=Math.max(12,eye-18)}");
r("heliUse(it);","heliUse(it);hatchUse(it);");r("tip,seeps,","tip,seeps,hatches,");
r("const act=()=>{if(near)me2.ph>1?","const act=()=>{if(near)me2.ph>1?near.id==='grade'?hatchPry(hatches.reduce((a,b)=>Math.hypot(b.x-me.x,b.z-me.z)+Math.abs(b.y-me.y)<Math.hypot(a.x-me.x,a.z-me.z)+Math.abs(a.y-me.y)?b:a),2):");
r("if(D&&D.kind==='auto'&&!D.seal)continue;","const G=(z.low||z.pipe)&&hatchAt(z,p,dx/d,dz/d);if(G){hatchPry(G,dt);z.g.arms[0].rotation.x=(z.low?2.75:1.6)+Math.sin(t*9+z.ph)*.4;continue}if(D&&D.kind==='auto'&&!D.seal)continue;");
s=s.split("accidents(dt,t);").join("accidents(dt,t);hatchTick(dt);").split("accidents(1/30,t);").join("accidents(1/30,t);hatchTick(1/30);");
writeFileSync('base3d.html',s);
