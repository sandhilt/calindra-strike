import { readFileSync, writeFileSync } from 'node:fs';
let s=readFileSync('base3d-v14.html','utf8');
const cut=(from,to,b)=>{const i=s.indexOf(from),j=s.indexOf(to,i);if(i<0||j<0||s.indexOf(from,i+1)>=0)throw Error('cut '+from);s=s.slice(0,i)+b+s.slice(j)};
const r=(a,b,m=1)=>{const n=s.split(a).length-1;if(n!==m)throw Error(n+' x '+a.slice(0,90));s=s.split(a).join(b)};
{const i=s.lastIndexOf('<script>',s.indexOf('it has played. A bed (rain')),j=s.indexOf('</script>',i);s=s.slice(0,i)+'<script>'+readFileSync('sfx/sfx.js','utf8').replace(/<\/script/g,'<\\/script')+s.slice(j)}
r("<script>const main=()=>{",'<script>'+readFileSync('room/assets.js','utf8').replaceAll('BaseAssets','BaseRooms').replace(/<\/script/g,'<\\/script')+'</script>\n<script>const main=()=>{');
// fittings: the solids stay, the drawn boxes give way to models
const gh=(a)=>r(a+");",a+",{ghost:1});");
gh("b(x,0,-1300,x+40,k>0?26:34,-1222,k>0?'#dfe5e0':'#8d9a9c'");
{const i=s.indexOf("if(k>0){b(x+4,26,-1296"),j=s.indexOf("}}\n",i);if(i<0||j<0)throw 'bed';s=s.slice(0,i)+s.slice(j+1)}
gh("b(210,0,-1302,276,100,-1270,k>0?'#d5dcd6':'#6e7c80'");
r("for(let i=0;i<3;i++)b(212,8+i*30,-1270,274,34+i*30,-1268,k>0?'#aebcb4':'#93a2a6',{look:1});","");
r("for(const y of[22,68])b(x,y,-980,x+64,y+8,-890,'#6a7a4b');","for(const y of[22,68])b(x,y,-980,x+64,y+8,-890,'#6a7a4b',{ghost:1});");
gh("b(x,0,-990,x+30,84,-962,'#4c5a58'");
gh("b(x,0,196,x+38,92,236,'#1d2529'");
r("for(const x of[-276,-232,-188])for(const y of[24,48,72])b(x,y,194,x+20,y+3,196,'#ff8a2a',{look:1});","");
r("// a short circuit sets a room","both(k=>{const put=(m,x,z,ry=0,y=0)=>{m.position.set(x*k,y,z*k);m.rotation.y=ry+(k>0?0:PI);S.add(m)};for(const x of[-190,-90,10,110]){put(k>0?RM.hospitalBed():RM.morgueTable(),x+20,-1261);if(k>0)put(RM.curtain(),x+64,-1264)}put(k>0?RM.medicineCabinet():RM.morgueDrawers(),243,-1286);for(const x of[-1240,-1150])put(RM.bunkBed(),x+32,-935);for(const x of[-1072,-1037,-1002])put(RM.locker(),x+15,-976);for(const x of[-280,-236,-192])put(RM.serverRack(),x+19,216,PI)});\n// a short circuit sets a room");
// four underground levels
r("box(-790,-216,-380,790,-200,380,FL);","const LVL=[-200,-420,-640,-860],STOP=[0,...LVL],RUN=370/13;{const lh=[1,-1].flatMap(k=>[[654*k,244*k,746*k,336*k]]);const du=d=>[1,-1].map(k=>[90*d*k,-194*k,290*d*k,-150*k]);LVL.forEach((y,n)=>{const H=n<3?[...lh,...du(n===1?-1:1)].map(([a,c,d,f])=>[Math.min(a,d),Math.min(c,f),Math.max(a,d),Math.max(c,f)]):[],xs=[...new Set([-790,790,...H.flatMap(h=>[h[0],h[2]])])].sort((a,b)=>a-b),zs=[...new Set([-380,380,...H.flatMap(h=>[h[1],h[3]])])].sort((a,b)=>a-b);for(let j=0;j<zs.length-1;j++){let u=null;for(let i=0;i<xs.length;i++){const x=(xs[i]+xs[i+1])/2,z=(zs[j]+zs[j+1])/2,free=i<xs.length-1&&!H.some(h=>x>h[0]&&x<h[2]&&z>h[1]&&z<h[3]);if(free&&u===null)u=xs[i];if(!free&&u!==null){box(u,y-(n<3?60:16),zs[j],xs[i],y,zs[j+1],n===3?'#4a3c33':FL);u=null}}}})}");
r(" // yard stores in the new outer strip",` // levels S2 to S4: shell, partitions with two openings, lift shaft
 LVL.slice(1).forEach((y,n)=>{const M=[W,CON,'#4a3c33'][n],T0=y+160;b(-788,y,-362,788,T0,-346,M);b(772,y,-346,788,T0,346,M);for(const[a,c]of[[-346,-215],[-130,130],[215,346]])b(250,y,a,266,T0,c,M);b(640,y,234,772,T0,240,M);if(n===0)b(-770,y+150,-344,770,y+160,-338,'#7f98a3',{look:1})});
 for(const v of[238,338])b(640,0,v,760,60,v+4,YEL);b(756,0,238,760,60,342,YEL);
 // crawl ducts between the levels
 const VT2='#9aa3a0',slope=(L,dir)=>{for(let i=0;i<13;i++){const y=L-220*(i+1)/13,x1=dir*(90+RUN*i),x2=dir*(90+RUN*(i+1)),up=y+63-L;b(x1,y-10,-194,x2,y,-150,VT2);b(x1,y+60,-194,x2,y+63,-150,VT2);if(i)b(x1,y+63,-194,x1+dir*2,y+60+17,-150,VT2);for(const z of[-197,-150])b(x1,y-10,z,x2,y+63,z+3,VT2);if(up<=0&&up>-60)b(x1,y+63,-197,x2,L,-147,FL);b(x1,y,-194,x1+dir*3,y+.8,-150,'#b9a03a',{look:1})}for(const z of[-200,-150])b(dir*86,L,z,dir*91,L+66,z+6,'#6f7a77');b(dir*86,L+62,-200,dir*91,L+68,-144,YEL)};
 slope(-200,1);slope(-420,-1);slope(-640,1);
 // yard stores in the new outer strip`);
r("return-420;","return-1500;");r("if(me.y<-500)go('bunker')","if(me.y<-1200)go('bunker')");
// the quake and the lava are two events: either, or both at once
r("const quake=()=>{if(ev.t>=0)return false;ev.t=0;ev.hiss=false;alarm=3;","const quake=()=>{if(ev.q>=0)return false;ev.q=0;alarm=3;");
r("Passagem do subsolo desabando. Cuidado com as bocas de lobo.',6)","Passagem do subsolo desabando.',5)");
r("const rumble=()=>","const erupt=()=>{if(ev.t>=0)return false;ev.t=LV.quake;ev.hiss=false;alarm=3;say('A lava está subindo pelas bocas de lobo! Suba numa plataforma ou no elevador.',6);play('klaxon',.7);return true};\nconst rumble=()=>");
r("const was=ev.t;ev.shake=0;if(was>=0){ev.t+=dt;const n=ev.t,hit=a=>was<a&&n>=a;ev.shake=n<LV.quake?Math.min(1,n*2)*Math.min(1,(LV.quake-n)*1.5):n>LV.warn&&n<LV.rise?.12:0;","const was=ev.t;ev.shake=0;if(walk){if((ev.nq-=dt)<=0){ev.nq=130+Math.random()*110;quake()}if((ev.nl-=dt)<=0){ev.nl=170+Math.random()*130;erupt()}}if(ev.q>=0){const w=ev.q,n=ev.q+=dt;ev.shake=Math.max(0,Math.min(1,n*2)*Math.min(1,(LV.quake-n)*1.5));if(w<1.2&&n>=1.2&&ev.side>=0){const o=rubble[ev.side];o.on=true;o.t=0;o.g.visible=true;burst(220,.7,.8,1.8)}if(n>LV.quake)ev.q=-1}if(was>=0){ev.t+=dt;const n=ev.t,hit=a=>was<a&&n>=a;if(n>LV.warn&&n<LV.rise)ev.shake=Math.max(ev.shake,.12);");
cut("  if(hit(1.2)&&ev.side>=0)","  if(n>LV.warn&&flood","");
r("ev={t:-1,","ev={t:-1,q:-1,nq:140,nl:200,");
r("btn('opts','Terremoto e lava',()=>{quake()||say('O chão já está tremendo',2)});","btn('opts','Terremoto',()=>{quake()||say('O chão já está tremendo',2)});btn('opts','Lava',()=>{erupt()||say('A lava já está subindo',2)});");
r("f.m.material.opacity=.75}else{","f.m.material.opacity=.75;f.m.material.color.copy(smokeA).lerp(smokeB,Math.max(0,Math.min(1,(q.t-WET-1)/8)))}else{");
// mine tunnels off S4
r("const M=[W,CON,'#4a3c33'][n],T0=y+160;b(-788","const M=[W,CON,'#4a3c33'][n],T0=y+160;if(n<2){}if(n<2)b(-788");
r("b(772,y,-346,788,T0,346,M);for","if(n<2)b(772,y,-346,788,T0,346,M);for");
r("const U=SF.surfaces,","const MINE=[1,-1].flatMap(k=>[[772,-230,1200,-130],[1100,-230,1200,560],[0,460,1200,560],[-50,346,50,560],[1200,150,1520,250],[772,20,1100,110]].map(([a,c,d,f])=>[Math.min(a*k,d*k),Math.min(c*k,f*k),Math.max(a*k,d*k),Math.max(c*k,f*k)]));{const ro='#4a3c33',R=[[-772,-346,772,346],...MINE],T1=20,cu=i=>[...new Set(R.flatMap(q=>[q[i]-T1,q[i],q[i+2],q[i+2]+T1]))].sort((a,b)=>a-b),xs=cu(0),zs=cu(1),inn=(x,z,e)=>R.some(q=>x>q[0]-e&&x<q[2]+e&&z>q[1]-e&&z<q[3]+e);for(let j=0;j<zs.length-1;j++){let u=null;for(let i=0;i<xs.length;i++){const x=(xs[i]+xs[i+1])/2,z=(zs[j]+zs[j+1])/2,w=i<xs.length-1&&!inn(x,z,0)&&inn(x,z,T1);if(w&&u===null)u=xs[i];if(!w&&u!==null){box(u,-860,zs[j],xs[i],-700,zs[j+1],ro);u=null}}}for(const q of MINE){box(q[0],-876,q[1],q[2],-860,q[3],ro);box(q[0],-732,q[1],q[2],-716,q[3],ro)}}\nconst U=SF.surfaces,");
// lifts: every level, cab, gates
r("const lifts=[];both(k=>{const g=new T.Group(),x=700*k,z=290*k;","const lifts=[];both(k=>{const g=new T.Group(),x=700*k,z=290*k;const cab=RM.elevatorCab();cab.rotation.y=0;g.add(cab);if(0){");
{const a="g.add",i=s.indexOf("if(0){add(new T.BoxGeometry(92,8,92)"),j=s.indexOf("g.position.set(x,0,z);S.add(g);const q={a:x-46",i);if(i<0||j<0)throw 'lift';s=s.slice(0,i)+"add(new T.BoxGeometry(20,4,20),lit('#ffe2a8'),0,103,0,g);"+s.slice(j)}
r("Math.max(-70*dt,Math.min(70*dt,l.to-l.y))","Math.max(-130*dt,Math.min(130*dt,l.to-l.y))");
{const i=s.indexOf(" for(const l of lifts){const under=me.y<-90"),j=s.indexOf("\n cand.sort",i);if(i<0||j<0)throw 'it';s=s.slice(0,i)+` for(const l of lifts){const n=STOP.reduce((b,y,i)=>Math.abs(y-me.y)<Math.abs(STOP[b]-me.y)?i:b,0),here=Math.abs(l.y-me.y)<12&&Math.hypot(me.x-l.x,me.z-l.z)<62*K,nm=i=>i?'S'+i:'térreo',send=i=>{if(power>.5&&me2.ph<2)l.to=STOP[i]};it('elevador',l.x,l.z,STOP[n],175,me2.ph>1?'Zumbi não usa elevador: vá pelos dutos':power<.5?'Elevador sem energia':here?(n<4?'E desce ao '+nm(n+1):'E sobe ao '+nm(n-1))+(n&&n<4?', Q sobe ao '+nm(n-1):''):Math.abs(l.y-STOP[n])<5?'Entre no elevador':l.to===STOP[n]?'O elevador está vindo':'E chama o elevador',()=>send(here?(n<4?n+1:n-1):n));if(near&&near.id==='elevador'&&here&&n&&keys.KeyQ){keys.KeyQ=0;send(n-1)}}`+s.slice(j)}
r("me2.ph>1?say('Zumbis não sabem usar painéis',2)","me2.ph>1?say(near.id==='elevador'?'Zumbi não usa elevador. Vá pelos dutos.':'Zumbis não sabem usar painéis',2)");
// zombies that change level through the ducts
r("for(let i=0;i<20;i++){const low=i>13&&i<18,y0=i>17?-200:0;","const PIPE=[[900,510,-860],[1150,510,-860],[1150,-180,-860],[800,-180,-860],[620,-172,-860],[470,-172,-860],[90,-172,-640],[40,-172,-640],[40,-100,-640],[-215,-110,-640],[-235,-172,-640],[-285,-172,-640],[-290,-90,-640],[-505,-90,-640],[-505,-172,-640],[-470,-172,-640],[-90,-172,-420],[-40,-172,-420],[-40,-100,-420],[215,-110,-420],[235,-172,-420],[285,-172,-420],[290,-90,-420],[505,-90,-420],[505,-172,-420],[470,-172,-420],[90,-172,-200],[50,-172,-200],[60,120,-200],[200,180,-200],[225,290,-200],[430,290,-200],[522,318,-200],[522,362,-200],[522,702,0],[522,780,0],[600,900,0],[760,900,0]];for(let i=0;i<28;i++){const low=i>13&&i<18,pipe=i>19?PIPE.slice([0,7,17,27][(i-20)>>1]):null,y0=pipe?pipe[0][2]:i>17?-200:0;");
r("const p=(y0?UG:low?Q[i>>1&1]:P[(i>>1)%5]).map(([x,z])=>[x*k,z*k]);const z={low,","const p=(pipe||(y0?UG:low?Q[i>>1&1]:P[(i>>1)%5])).map(([x,z,y])=>y===undefined?[x*k,z*k]:[x*k,z*k,y]);const z={low,pipe:!!pipe,");
r("z.p=z.p.map(([x,y])=>[x*K,y*K])","z.p=z.p.map(([x,y,h])=>h===undefined?[x*K,y*K]:[x*K,y*K,h])");
r("z.tag.material=z.live;z.i=1;","z.tag.material=z.live;z.i=1;if(z.pipe)z.y0=z.p[0][2];");
r("zs.every(z=>z.wait>1e6))zs.forEach((z,i)=>z.wait=2.5+i*.32)","zs.every(z=>z.pipe||z.wait>1e6))zs.forEach((z,i)=>{if(!z.pipe)z.wait=2.5+i*.32})");
r("if(z.dead>3){z.g.visible=false;z.wait=1e9}continue}","if(z.dead>3){z.g.visible=false;z.wait=z.pipe?9:1e9}continue}if(z.ice>0){z.ice-=dt;z.cube.visible=z.ice>0;continue}");
r("if(++z.i>=z.p.length){z.g.visible=false;z.wait=1e9}continue}const D=","if(++z.i>=z.p.length){z.g.visible=false;z.wait=z.pipe?5:1e9}continue}const D=");
r("p.x+=dx/d*sp;p.z+=dz/d*sp;if(!z.low)","p.x+=dx/d*sp;p.z+=dz/d*sp;if(z.pipe){const h=q[2]-z.y0;z.y0+=h*Math.min(1,sp/d);const c=Math.abs(h)>3;p.y=z.y0+(c?14:0);z.g.rotation.order='YXZ';z.g.rotation.x+=((c?-1.25:0)-z.g.rotation.x)*Math.min(1,dt*6)}if(!z.low)");
r("const hurt=(z,d,by)=>{z.hp-=d;","const hurt=(z,d,by)=>{z.hp-=d*(z.ice>0?4:1);");
r("!z.turned)||zs.find(z=>!z.low&&!z.y0&&!z.turned)","!z.turned&&!z.pipe)||zs.find(z=>!z.low&&!z.y0&&!z.turned&&!z.pipe)");
// views and buttons
r("elevador:['Elevador',590,390,-.85]","nitrogenio:['S2 Nitrogênio',300,-20,-1.75,-420],rejeitos:['S3 Rejeitos',320,-60,-2.0,-640],contencao:['S4 Contenção',-190,215,-.75,-860],elevador:['Elevador',590,290,-PI/2]");
r("nitrogenio:['S2","mina:['Mina',1060,500,PI/2+.05,-860],nitrogenio:['S2");
r("btn('opts','Me infectar'","btn('opts','Vazamento de N₂',()=>leak()||say('Já há um vazamento',2));btn('opts','Caças e helicópteros',()=>{fly1('jet');fly1('heli')});btn('opts','Me infectar'");
r("else if(k==='x')","",0);
r("if(!hit)for(const q of rooms)if(hitBox(q.box,o,d)","if(!hit&&o.y<-380&&o.y>-440+120)for(const q of tanks)if(hitBox(q.box,o,d)){const v=new T.Vector3(o.x-q.x,0,o.z-q.z).normalize();if(clear(o,new T.Vector3(q.x+v.x*50,Math.min(o.y,-340),q.z+v.z*50))){leak(q.room);break}}if(!hit)for(const q of rooms)if(hitBox(q.box,o,d)");
r("*dt*slow()*drag()/n","*dt*slow()*drag()*(1-.55*cold/100)/n");
r("if(life<100)h.push","if(cold>1)h.push('Frio: '+Math.round(cold)+'%');if(gas.t>=0)h.push('Vazamento de nitrogênio no S2: '+Math.ceil(18-gas.t)+' s');if(life<100)h.push");
r("systems(dt,t);soundTick();","systems(dt,t);extras(dt,t);soundTick();");r("systems(1/30,t);","systems(1/30,t);extras(1/30,t);");
r("wind:F.wind()}}","wind:F.wind(),chop:F.chopper()}}beds.chop.set((opt.som?1:0)*chopV);");
r("const cured=()=>{dose=0;","const cured=()=>{dose=0;cold=0;");
r("let F=null,Fc=null,","let cold=0,chopV=0;const gas={t:-1,q:null,next:80},tanks=[];let F=null,Fc=null,");
// snow gathers and melts at the game's own pace, in patches that close up
r("coverU.v+=((q.cover?1:0)-coverU.v)*Math.min(1,dt*.35);if(coverM){if(q.cover)coverM.color.set(q.cover);","{const kind=q.cover?sky:null;if(kind&&(coverU.k===kind||coverU.v<=0)){coverU.k=kind;coverU.v=Math.min(1,coverU.v+dt/40)}else coverU.v=Math.max(0,coverU.v-dt*(kind?10:sky==='chuva'?3:1)/150)}snowU.value=coverU.v;if(coverM){if(coverU.k)coverM.color.set(SKY[coverU.k].cover);coverG.position.y=roofSnow.position.y=coverU.v*2.6;");
r("coverM.opacity=coverU.v*(sky==='neve'||coverM.color.b>.6?.92:.7);coverG.visible=coverU.v>.02;","coverM.opacity=coverU.k==='neve'?.95:.72;coverG.visible=roofSnow.visible=coverU.v>.01;");
r("snowM.opacity=sky==='neve'||!q.cover&&coverM.color.b>.6?coverU.v*.88:snowM.opacity*(1-Math.min(1,dt));snowG.visible=snowM.opacity>.02","snowM.opacity=.93;snowG.visible=coverU.k==='neve'&&coverU.v>.01");
r("sandM=null,snowM=null,snowG=null;","sandM=null,snowM=null,snowG=null,roofSnow=null;const snowU={value:0},drift=m=>{m.onBeforeCompile=h=>{h.uniforms.uCover=snowU;h.vertexShader='varying vec2 vXZ;\\n'+h.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\\nvXZ=(modelMatrix*vec4(position,1.)).xz;');h.fragmentShader='varying vec2 vXZ;uniform float uCover;float dh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float dn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(dh(i),dh(i+vec2(1,0)),f.x),mix(dh(i+vec2(0,1)),dh(i+vec2(1,1)),f.x),f.y);}\\n'+h.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\\nfloat dr=dn(vXZ/90.)*.6+dn(vXZ/31.)*.3+dn(vXZ/9.)*.1;float ln=mix(1.,-.2,uCover);diffuseColor.a*=smoothstep(ln-.13,ln+.13,dr);')};return m};");
r("snowM=new T.MeshStandardMaterial({color:'#dfe8ef',roughness:1,transparent:true,opacity:0,","snowM=drift(new T.MeshStandardMaterial({color:'#dfe8ef',roughness:1,transparent:true,opacity:0,");r("polygonOffsetUnits:-1});snowG=","polygonOffsetUnits:-1}));snowG=");
r("coverM=new T.MeshStandardMaterial({","coverM=drift(new T.MeshStandardMaterial({");r("polygonOffsetUnits:-1});coverG=","polygonOffsetUnits:-1}));coverG=");
r("rm.onBeforeRender=()=>{};","roofSnow=rm;");
// smoke that starts black and clears to white, in the sealed room and at the standing fires
r("const flames=Array","const puffT=canvasTex(64,(g,n)=>{const q=g.createRadialGradient(n/2,n/2,2,n/2,n/2,n/2);q.addColorStop(0,'#ffffffd0');q.addColorStop(.5,'#ffffff70');q.addColorStop(1,'#fff0');g.fillStyle=q;g.fillRect(0,0,n,n)}),smokeA=new T.Color('#0b0a09'),smokeB=new T.Color('#dcdedd');const flames=Array");
r("map:sm?smokeT:fireT","map:sm?puffT:fireT");
// details of the new levels, fires and air traffic, in final coordinates
r("let last=0;const frame=ms=>{",readFileSync('v15-extra.js','utf8')+"\nlet last=0;const frame=ms=>{");
r("window.preview={setSky,","window.preview={gas,erupt,leak,tanks,fly1,air1,pyres,LVL,STOP,get cold(){return cold},set coverV(v){coverU.v=v;coverU.k=sky},setSky,");
writeFileSync('base3d.html',s);
