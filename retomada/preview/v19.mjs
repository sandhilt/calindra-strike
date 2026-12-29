import { readFileSync, writeFileSync } from 'node:fs';
let s=readFileSync('base3d-v18.html','utf8');
const r=(a,b,m=1)=>{const n=s.split(a).length-1;if(n!==m)throw Error(n+' x '+a.slice(0,90));s=s.split(a).join(b)};
r("let last=0;const frame=ms=>",readFileSync('v19-panel.js','utf8')+readFileSync('v19-extra.js','utf8')+readFileSync('v19-camo.js','utf8')+"let last=0;const frame=ms=>");
r("infect(dt,t);","infect(dt,t);roundTick(dt,t);conTick(dt,t);");r("infect(1/30,t);","infect(1/30,t);roundTick(1/30,t);conTick(1/30,t);");
r("fogC.set(q.col);S.fog","dayMix(fogC.set(q.col));S.fog");
r("m.visible=power>.5;\n fires(","m.visible=power>.5&&round.day<.35;\n fires(");
r("if(zs.every(z=>z.pipe||z.wait>1e6))","if(!quietRound()&&zs.every(z=>z.pipe||z.wait>1e6))");
r("else if(o.t>30){o.ph=0","else if(o.t>30&&round.st==='off'){o.ph=0");
r("z.p=[[o.x,o.z],[o.x/K*1.25,o.z<0?-80:130]","z.p=round.st!=='off'?pathIn(o.x,o.z):[[o.x,o.z],[o.x/K*1.25,o.z<0?-80:130]");
r("const slow=()=>me2.ph===1?","const slow=()=>round.st==='cough'&&round.who==='me'?0:me2.ph===1?");
r("const home=()=>{civReset();","const home=()=>{roundOff();civReset();");
r("if(walk&&me2.ph<2&&me2.m>0)h.push('Infecção: '","if(round.st!=='off')h.push(ROUND_HUD[round.st]);if(round.ill)h.push('Doente: procure o antídoto na enfermaria');if(walk&&me2.ph<2&&me2.m>0)h.push('Infecção: '");
r("window.preview={VEH,","window.preview={consoles,on,tur,flip,armed,fleet,cloths,camoName:()=>CAMO_MODES[camoN],round,ROUND,roundStart,roundOff,cells,pathIn,fallIll,hemi,sunS,VEH,");

// the shock breaker is the fuse box on the wall: the room's own one, or the same model on the nearest free wall
const cutBetween=(a,b,t)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<0||s.indexOf(a,i+1)>=0)throw Error('cut '+a);s=s.slice(0,i)+t+s.slice(j)};
r("t:-1};q.doors=","t:-1,fuse:m};q.doors=");
cutBetween("   let br=null;for(let m=0;m<60","   // junction box on the ceiling","   const br=fuseFor(x,y,z);if(!br)continue;\n");
cutBetween("   // breaker on a post, with its own sign","   solids.push({a:br[0]-13","   const p=br.m;if(!p.userData.cut){const lev=new T.Group();lev.position.set(9,-15,12.6);p.add(lev);add(new T.BoxGeometry(3.4,11,3.4),tape,0,5,1,lev);p.userData.cut={lev,led:add(new T.SphereGeometry(2.1,12,8),new T.MeshBasicMaterial({color:'#58ff8a'}),14,24,12.6,p)}}const{lev,led}=p.userData.cut,door=p.userData.door;\n");
cutBetween("   solids.push({a:br[0]-13","done=true}}})}\n// what the charge","   zapSpots.push({x,y,z,h,c,lev,led,door,room:br.room,bx:br.x,bz:br.z,M,dir});");
r(" both(k=>{for(const[x0,z0,y]of[[900,130,0]",` const hitWall=(x,y,z,ux,uz)=>{let b=1e9;for(const q of solids){if(q.off||q.b>y||q.e<y||q.e-q.b<90)continue;const o=ux?z:x,lo=ux?q.c:q.a,hi=ux?q.f:q.d;if(o<=lo||o>=hi)continue;const n=ux>0?q.a-x:ux<0?x-q.d:uz>0?q.c-z:z-q.f;if(n>=0&&n<b)b=n}return b};
 const boxes=[],fuseFor=(x,y,z)=>{if(!y)for(const q of rooms)if(x>q.a&&x<q.d&&z>q.c&&z<q.f){const d=Math.hypot(q.x-x,q.z-z);return d>150&&d<640?{m:q.fuse,x:q.x,z:q.z,room:q.nm}:null}
  for(const o of boxes)if(o.y===y){const d=Math.hypot(o.x-x,o.z-z);if(d>150&&d<330&&clear(new T.Vector3(x,y+50,z),new T.Vector3(o.x,y+50,o.z)))return o}
  for(let m=0;m<130;m++){const b=m*2.4,w=160+m*1.5,bx=x+Math.cos(b)*w,bz=z+Math.sin(b)*w;if(!roomy(bx,bz,y,20)||top(bx,bz,y)>y+260||!idle(bx,bz,y,70)||!clear(new T.Vector3(x,y+50,z),new T.Vector3(bx,y+50,bz)))continue;
   for(const[ux,uz]of[[1,0],[-1,0],[0,1],[0,-1]]){const n=[];for(const e of[-24,0,24])for(const h of[24,56,90])n.push(hitWall(bx+(uz?e:0),y+h,bz+(ux?e:0),ux,uz));const f=n[0];if(f>46||n.some(q=>Math.abs(q-f)>.5))continue;const g=RM.fuseBox(),wx=bx+ux*f,wz=bz+uz*f;g.position.set(wx,y+56,wz);g.rotation.y=Math.atan2(-ux,-uz);S.add(g);const o={m:g,x:wx-ux*16,z:wz-uz*16,y};boxes.push(o);return o}}return null};
 both(k=>{for(const[x0,z0,y]of[[900,130,0]`);
r("s.led.material.color.set(zap.cut||","s.door.rotation.y+=(-1.9-s.door.rotation.y)*Math.min(1,dt*4);s.led.material.color.set(zap.cut||");
r("s.lev.rotation.x=0;s.led","s.lev.rotation.x=0;s.door.rotation.y=-.7;s.led");
r("'CABO SOLTO! Risco de choque: saia da poça'","'CABO SOLTO! Saia da poça e desligue a caixa de disjuntores na parede'");
r("'E desliga o disjuntor'","'E desliga o disjuntor na caixa'");
r("b(1140,0,190,1184,84,270,'#3c4a45');b(1136,46,200,1140,76,260,'#2fd6b0',{look:1});","b(1146.3,0,201.4,1177.7,50,258.6,'#39443f');");
r("const flip=s=>{on[s]=!on[s];press(tb[s],on[s])};\n","");
r("hurt(best,TURRET)","turHit(u,best)");
r("return{dishes,VS,","return{dishes,VS,mat,");
r("w('bolt','PAINEL','Torretas deste lado',1181,124,230","w('bolt','PAINEL','Torretas deste lado',1181,146,230");
r("E ${on[k>0?'leste':'oeste']?'desliga':'liga'} as torretas do lado ${k>0?'leste':'oeste'}","E ${consoles[k>0?'leste':'oeste'].want?'desliga':'arma'} as torretas do lado ${k>0?'leste':'oeste'}");
writeFileSync('base3d.html',s);
