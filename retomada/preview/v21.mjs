import { readFileSync, writeFileSync } from 'node:fs';
let s=readFileSync('base3d-v20.html','utf8');
const r=(a,b,m=1)=>{const n=s.split(a).length-1;if(n!==m)throw Error(n+' x '+a.slice(0,90));s=s.split(a).join(b)};
// the plain dark army green of the first preview soldier, back as its own cloth and first in the mix
r("const CAMO={floresta:null,","const CAMO={verde:['#424d39','#2c3426','#333b2f','#1f221b','#4c5842','#3e4a38'],floresta:null,");
r("CAMOS[i++%4]","CAMOS[i++%CAMOS.length]");r("CAMOS[j%4]","CAMOS[j%CAMOS.length]");r("CAMO_MODES[camoN=(camoN+1)%5]","CAMO_MODES[camoN=(camoN+1)%CAMO_MODES.length]");
r("[-90,-90,2.6]]){const g=rig(person('soldier'))","[-90,-90,2.6],[105,55,-1.2]]){const g=rig(person('soldier'))");
// climates: drop = falling streaks, bolts = lightning, see = how far turrets still see outside, top = fog in the overview, day = daylight colour
r("col:'#111b24',wind:.35,","col:'#111b24',wind:.35,bolts:true,drop:{c:'#9fb8d0',v:1500,len:26,o:.34},");
r("areia:{nm:'Tempestade de areia',fog:.0021,","areia:{nm:'Tempestade de areia',fog:.0021,top:.00034,see:.55,");
r("não dá para ver nada lá fora.'}},skyB","não dá para ver nada lá fora.'},neblina:{nm:'Neblina',fog:.0036,top:.00026,col:'#38434a',day:'#bcc7ca',wind:.05,see:.5,say:'A neblina desceu. As torretas enxergam só metade da distância.'},granizo:{nm:'Granizo',fog:.0006,col:'#202a33',day:'#8d9aa3',wind:.4,drop:{c:'#eaf4fb',v:1900,len:9,o:.85},say:'Granizo! Entre num prédio ou se abaixe.'},toxica:{nm:'Chuva radioativa',fog:.0011,col:'#1d2a14',day:'#93a06a',wind:.25,rad:.5,drop:{c:'#a8e04a',v:1300,len:26,o:.42},say:'Chuva radioativa! Procure um teto, a dose sobe rápido.'},redemoinho:{nm:'Redemoinhos',fog:.0006,col:'#2c2114',day:'#c9a877',wind:.7,say:'Redemoinhos de poeira no pátio. Eles puxam quem chega perto.'}},skyB");
r("wx.on=c==='chuva';","wx.on=!!SKY[c].drop;if(wx.on){const d=SKY[c].drop;storm.material.color.set(d.c);storm.material.opacity=d.o}");
r("if(!wx.on)return;if((wx.next-=dt)<=0)","if(!wx.on)return;const drop=SKY[sky].drop;if(SKY[sky].bolts&&(wx.next-=dt)<=0)");
r("q.y-=dt*1500;","q.y-=dt*drop.v;");r("q.x+2,q.y+26,q.z]","q.x+2,q.y+drop.len,q.z]");
r("sky==='chuva'?3:1","wx.on?3:1");
r("q.fog*(sky==='areia'?.16:.3)","q.top??q.fog*.3");
r("dayMix(fogC.set(q.col));","dayMix(fogC.set(q.col));if(q.day&&round.day>0)fogC.lerp(dayC.set(q.day),round.day);");r("const fogC=new T.Color(),","const fogC=new T.Color(),dayC=new T.Color(),");
r("rad=walk&&me2.ph<3?radAt(me):0;","rad=walk&&me2.ph<3?Math.max(radAt(me),open()?SKY[sky].rad||0:0):0;");
r("let best=null,bd=u.r;","let best=null,bd=u.r*(under(u.org.x,u.org.z)>u.org.y?1:SKY[sky].see||1);");
r("DMG_ICON={","DMG_ICON={granizo:['Granizo','<circle cx=\"6\" cy=\"17\" r=\"3\"/><circle cx=\"13\" cy=\"20\" r=\"2.600\"/><circle cx=\"18.500\" cy=\"15.500\" r=\"3\"/><path d=\"M6.500 11a4.300 4.300 0 0 1 .8-8.500 5.200 5.200 0 0 1 9.600.8A4 4 0 0 1 18 11z\"/>'],");




// ---- second half: doors, rewards, lift keys, hatches, turrets, fly-overs
const code=f=>{const t=readFileSync(f,'utf8'),i=t.indexOf('\n',t.indexOf('```'))+1;return t.slice(i,t.indexOf('```',i))};
const models=['m-DogModel.txt','m-NatureModels.txt','m-BoxModels.txt','parts-agy.txt'].map(code).join('\n');
r("const doors=[],RM=window.BaseRooms?BaseRooms(T):null;","const buff={ammo:0,imune:0,vest:0,luz:0,dog:0},cabs=[];let WPN={dmg:35,rate:.1,n:1,sp:0};const gunCab=()=>{const g=new T.Group(),m=std('#4b5a50',{metalness:.45,roughness:.55}),d=std('#26302b',{metalness:.3});const b=(a,h,c,x,y,z,q=m)=>add(new T.BoxGeometry(a,h,c),q,x,y,z,g);b(30,84,2,0,42,-9,d);for(const x of[-14,14])b(2,84,20,x,42,0);b(30,3,20,0,82.500,0);b(30,5,20,0,2.500,0);for(const f of[-1,1]){const h=new T.Group();h.position.set(f*15,0,10);h.rotation.y=f*2.050;g.add(h);const p=add(new T.BoxGeometry(14,80,1.500),m,-f*7,43,0,h);for(let i=0;i<4;i++)add(new T.BoxGeometry(8,1,2),d,-f*7,66+i*3,0,h)}cabs.push(g);return g};const doors=[],RM=window.BaseRooms?BaseRooms(T):null;");
r("put(RM.locker(),","put(gunCab(),");
// a card room asks for its card at every door. Reactor and lab hold the power and turret panels, so they ask for none
r("[1008,-328,96,112,'x',16,'card','amarelo',m]","[1008,-328,96,112,'x',16,'auto',null,m]");
r("[292,-1176,80,112,'z',16,'card','vermelho',e]","[292,-1176,80,112,'z',16,'card',k>0?'vermelho':'amarelo',e]");r("k>0?'auto':'card',k>0?null:'vermelho',e]","'card',k>0?'vermelho':'amarelo',e]");

r("spots:[[880,-262,0,58,'no reator'],[-880,262,0,58,'no laboratório'],[-1070,-730,0,50,'no alojamento oeste'],[1070,730,0,50,'no alojamento leste']]","spots:[[880,-262,0,58,'no reator'],[-880,262,0,58,'no laboratório']]");
r("spots:[[-1070,-730,0,50,'no alojamento oeste'],[1070,730,0,50,'no alojamento leste'],[400,110,","spots:[[400,110,");
r("opens:'reator, laboratório e elevador até o S3'","opens:'necrotério e elevador até o S3'");r("opens:'enfermaria e necrotério'","opens:'enfermaria'");

// guns, buffs and damage
r("if(!firing||rcool>0||fly>=0||me2.ph>1)return;rcool=.1;const o=cam.position.clone(),d=new T.Vector3(0,0,-1)","if(!firing||rcool>0||fly>=0||me2.ph>1)return;rcool=WPN.rate;for(let i=0;i<WPN.n;i++)shoot(i)};const shoot=pel=>{const o=cam.position.clone(),d=new T.Vector3((Math.random()-.5)*WPN.sp,(Math.random()-.5)*WPN.sp,-1).normalize()");
r("if(hit)hurt(hit,head?HEAD:BODY);","if(hit)hurt(hit,WPN.dmg*(head?HEAD/BODY:1)*(buff.ammo>0?2:1));");
r("$('dot').style.background=hit?(head?'#ff3426':'#ffd23a'):'#fff';bang(o)}","$('dot').style.background=hit?(head?'#ff3426':'#ffd23a'):'#fff';if(!pel)bang(o)}");
r("hitBy(kind);life-=n;","hitBy(kind);life-=n*(buff.vest>0?.5:1);");
r("q.m=Math.min(100,q.m+CLAW)","q.m=Math.min(100,q.m+(buff.imune>0?0:CLAW))");
r("if(me2.ph||round.ill)return false;","if(me2.ph||round.ill||buff.imune>0)return false;");
r("*zapSlow()*","*zapSlow()*(buff.luz>0?1.3:1)*");
// helicopter: a repair needs the part
r("HELI_FIX=7,HELI_WAIT=70","HELI_FIX=7,HELI_WAIT=200");
r("heliSet('broken');play('spark',far(0,0,1500));say('O helicóptero quebrou! Alguém precisa consertar no heliporto.',5)","heliSet('broken');needPart();play('spark',far(0,0,1500));say('O helicóptero quebrou! Falta '+PART[HC.need].nm+' ('+partWhere(HC.need)+').',6)");
r("'E conserta o helicóptero'","have[HC.need]?'E conserta o helicóptero':'Falta a peça: '+(PART[HC.need]||PART.pa).nm+' ('+partWhere(HC.need||'pa')+')'");
r("if(HC.s==='broken'){if(!HC.fix)HC.fix=HELI_FIX}","if(HC.s==='broken'){if(!HC.fix&&have[HC.need])HC.fix=HELI_FIX}");
r("say('Helicóptero consertado',4)","delete have[HC.need];partDeal(HC.need);say('Helicóptero consertado',4)");
r("'Helicóptero quebrado: conserte em '+Math.ceil(HELI_WAIT-HC.t)+' s'","'Helicóptero quebrado: '+PART[HC.need||'pa'].nm+' ('+partWhere(HC.need||'pa')+') em '+Math.ceil(HELI_WAIT-HC.t)+' s'");
// duct hatches start shut
r("ry:g.rotation.y,open:1,want:1,hp:HATCH_HP","ry:g.rotation.y,open:0,want:0,hp:HATCH_HP");
// turrets overheat
r("const live=on[u.side]&&power>.5;u.area","const live=on[u.side]&&power>.5&&!u.jam;u.area");
r("u.hot=.6;if(!was&&z.dead)u.kl++}","u.hot=.6;if((u.heat+=HEAT.SHOT)>=100)turJam(u);if(!was&&z.dead)u.kl++}");
r("else{c.t=-1;on[s]=false;","else{c.t=-1;on[s]=false;for(const u of c.us)if(u.jam<0)turCool(u);");
r("!live?arm?'Aquecendo':'Parada':u.hot>0","u.jam?'Superaquecida':!live?arm?'Armando':'Parada':u.hot>0");
// lift: Q goes up, E goes down, F calls. Never the other way round
r("here?(n<4?'E desce ao '+nm(n+1)+liftTag(n+1):'E sobe ao '+nm(n-1))+(n&&n<4?', Q sobe ao '+nm(n-1):''):Math.abs(l.y-STOP[n])<5?'Entre no elevador':l.to===STOP[n]?'O elevador está vindo':'E chama o elevador',()=>send(here?(n<4?n+1:n-1):n));if(near&&near.id==='elevador'&&here&&n&&keys.KeyQ){keys.KeyQ=0;send(n-1)}}","here?'':Math.abs(l.y-STOP[n])<5?'Entre no elevador':l.to===STOP[n]?'O elevador está vindo':'F chama o elevador',()=>{});const cl=cand[cand.length-1];if(cl&&cl.id==='elevador'&&!cl.lift&&me2.ph<2&&power>.5){const away=Math.abs(l.y-STOP[n])>=5&&l.to!==STOP[n];if(here)cl.lift={up:n?()=>send(n-1):null,down:n<4?()=>send(n+1):null,tUp:n?'Sobe ao '+nm(n-1):'Já é o térreo',tDown:n<4?'Desce ao '+nm(n+1)+liftTag(n+1):'Último andar',tCall:null};else if(away)cl.lift={call:()=>send(n),tUp:null,tDown:null,tCall:'Chama o elevador'}}}");
r("if(near&&$('hint').textContent!==near.txt)$('hint').textContent=near.txt;","if(near&&$('hint').textContent!==near.txt)$('hint').textContent=near.txt;liftShow();");
r("if(e.code==='KeyE'&&near&&!e.repeat)act()","if(!e.repeat&&walk&&near&&/^Key[QEF]$/.test(e.code)&&!liftKey(e.code)&&e.code==='KeyE')act()");
r("E usa. Reinicie","E usa, no elevador Q sobe, E desce e F chama. Reinicie");
// fly-overs, each on its own
r("btn('opts','Caças e helicópteros',()=>{fly1('jet');fly1('heli')});","btn('opts','Caças passando',()=>fly1('jet'));btn('opts','Helicóptero passando',()=>fly1('heli'));");
r("q.snd=true;play('jet',","q.snd=true;if(0)play('jet',");r("Math.max(chopV,Math.min(1,spin/26)*far(","Math.max(0,Math.min(1,spin/26)*far(");
r("zapUse(it);cardUse(it);","zapUse(it);cardUse(it);lootUse(it);");
r("cardsDeal();const s=scatter(","cardsDeal();lootReset();wield('PISTOL');const s=scatter(");
r("if(round.ill)h.push(","lootHud(h);if(round.ill)h.push(");
r("cardTick(dt,t);","cardTick(dt,t);skyTick(dt,t);lootTick(dt,t);airSound(dt);");r("cardTick(1/30,t);","cardTick(1/30,t);skyTick(1/30,t);lootTick(1/30,t);airSound(1/30);");
r("let last=0;const frame=ms=>",readFileSync('v21-sky.js','utf8')+models+'\nconst BM={...DogModel(T),...NatureModels(T),...BoxModels(T)},PM=PartModels(T);\n'+readFileSync('v21-loot.js','utf8')+"let last=0;const frame=ms=>");
r("window.preview={CARD,","window.preview={SKY,skyNow:()=>sky,devils,banks,under,blocked,doseNow:()=>dose,lifeNow:()=>life,slots,wield,GUNS,wpn:()=>WPN,parts,have,PART,stash,buff,boon,boonStart,NOOK,GOOD,pal,turJam,airV,airSound,giveGood,near:()=>near,liftKey,hatches,CARD,");
// liquid slime, a clear lift shaft and breakers only on real walls
r("glowM=[];\n","glowM=[],slimeT={value:0};\n"+readFileSync('v21-slime.js','utf8'));
r("gooM=o=>new T.MeshStandardMaterial({color:'#3f8a12',emissive:'#3c9a08',emissiveIntensity:.42,alphaMap:gooT,transparent:true,opacity:o,roughness:.38,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})","gooM=o=>slimeMat('floor',100,100,o,gooN+=7.3)");
r("radS=streak(","radS=null;let gooN=0;const _s=streak(");
r("m=new T.MeshStandardMaterial({map:rad?radS:watS,emissive:rad?'#6fe01a':'#4a7f94',emissiveMap:rad?radS:watS,emissiveIntensity:rad?.85:.22,","m=rad?slimeMat('wall',92,h+8,0,x*.13+z*.07):new T.MeshStandardMaterial({map:watS,emissive:'#4a7f94',emissiveMap:watS,emissiveIntensity:.22,");
r("p=add(new T.PlaneGeometry(rad?74:96,h),m,x,y+4+h/2,z);p.rotation.y=yaw;","p=add(new T.PlaneGeometry(rad?92:96,rad?h+8:h),m,x,y+(rad?0:4)+h/2,z);p.rotation.y=yaw;if(rad)p.onBeforeRender=slimeSync;");
r("p.scale.x=sx;return p}","p.scale.x=sx;if(m.uniforms){m.uniforms.uZ.value.set(r*2,r*2);p.onBeforeRender=slimeSync}return p}");
r("skyTick(dt,t);","slimeT.value=t%600;skyTick(dt,t);");
r("q.e-q.b<90)continue;const o=ux","q.e-q.b<130)continue;const o=ux");
// nitrogen plant, code red, patients
const cut=(a,b,t)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<0||s.indexOf(a,i+1)>=0)throw Error('cut '+a);s=s.slice(0,i)+t+s.slice(j)};
cut("for(const[x,z]of[[320,300],[410,300]"," for(let i=0;i<14;i++){const m=new T.Sprite(","for(const[x,z]of[[320,300],[410,300],[500,300],[590,300],[720,-300],[640,-300],[560,-300],[480,-300],[738,-120],[738,0],[738,120]]){sol(X1(x),Z1(z),34,34,y,120);tanks.push({x:X1(x),z:Z1(z),room,box:{a:X1(x)-37,d:X1(x)+37,b:y,e:y+128,c:Z1(z)-37,f:Z1(z)+37}})}\n");
r("play('klaxon',.8);alarm=SEAL+2;","");r("play('klaxon',.9);play('steam',.5);alarm=SEAL+2;","play('steam',.5);");r("if(hit(WET))alarm=2;","");r("ev.q=0;alarm=3;","ev.q=0;");r("ev.hiss=false;alarm=3;","ev.hiss=false;");r("no elevador.',6);play('klaxon',.7);return true}","no elevador.',6);return true}");r("play('klaxon',v);play('steam',v);","play('steam',v);");r("on[c.side]=true;play('klaxon',.3*","on[c.side]=true;play('spark',.3*");r("r.t=0;alarm=6;play('klaxon',.7);say('O primeiro zumbi se levantou! Está anoitecendo...',7)","r.t=0;say('O primeiro zumbi se levantou! Acione o código vermelho.',7)");
r("rebooted=true;alarm=6;say('Sistema reiniciado! Suba ao heliporto, o helicóptero está esperando',9)","rebooted=true;say(HC.s==='gone'?'Sistema reiniciado! Chame o helicóptero com o código vermelho.':'Sistema reiniciado! Suba ao heliporto, o helicóptero está esperando',9)");
cut("btn('opts','Tocar sirene'","press(btn('opts','Som'","btn('opts','Código vermelho',()=>codeRed());\n");
r(":.65+Math.sin(t*2+s.g.position.x)*.2}",":0}");r("s.g.rotation.y+=dt*(loud?7:1.6)","s.g.rotation.y+=dt*(loud?7:0)");
r("if(HC.s!=='gone')return false;talk=null;call(HELP);","if(HC.s!=='gone')return false;talk=null;call(HC.first?[['base','Código vermelho! Precisamos de resgate!'],['suporte','Helicóptero a caminho, base. Aguentem firme.']]:HELP);HC.first=false;");
r("HC.s==='gone'?'E pede outro helicóptero pelo rádio'","HC.s==='gone'&&!HC.first?'E pede outro helicóptero pelo rádio'");r("if(HC.s==='gone'){heliCall();return}","if(HC.s==='gone'&&!HC.first){heliCall();return}");
r("gone:'Sem helicóptero: peça outro pelo rádio'","gone:HC.first?'O helicóptero só vem com o código vermelho':'Sem helicóptero: peça outro pelo rádio'");
r("const heliHud=()=>(","const heliHud=()=>HC.s==='gone'&&HC.first?(quietRound()?'':'Sem helicóptero: acione o código vermelho'):(");
r("const roundOff=()=>{if(round.st==='off')return;","const roundOff=()=>{if(round.st==='off')return;wield('RIFLE');if(HC.first){HC.first=false;heliSet('ok')}");
r("lootReset();wield('PISTOL');","lootReset();wardDeal();heliHold();red.cool=0;for(const s in consoles)if(consoles[s].want)flip(s);wield('PISTOL');");
r("lootUse(it);","lootUse(it);redUse(it);");r("lootHud(h);","lootHud(h);if(red.cool>0)h.push('Código vermelho recarrega em '+Math.ceil(red.cool)+' s');");
r("lootTick(dt,t);","lootTick(dt,t);cryoTick(dt,t);redTick(dt,t);wardTick(dt,t);");r("lootTick(1/30,t);","lootTick(1/30,t);cryoTick(1/30,t);redTick(1/30,t);wardTick(1/30,t);");
r("let last=0;const frame=ms=>",readFileSync('v21-cryo.js','utf8')+readFileSync('v21-red.js','utf8')+"let last=0;const frame=ms=>");
r("window.preview={","window.preview={hfx,cryo,cryoG,red,CRED,heliPuffs:()=>hfx.s.filter(q=>q.m.visible).length,codeRed,ward,wardDeal,seeps,alarmNow:()=>alarm,info:()=>R.info,");
// arsenal board: every gun has its own place to stand
r("const x=-59+i%2*118,y=i<2?100:60;","const x=[-82,26,-28,80][i],y=i<2?100:60;");r("g.position.set(-59+i%2*118,i<2?100:60,8)","g.position.set([-82,26,-28,80][i],i<2?100:60,8)");
// the burning helicopter has its own smoke
r("drawFire(b,p.x,p.y+92,p.z,.35*smooth(n/3),1,0,.7,dt,t)","drawFire(b,p.x,p.y+92,p.z,.35*smooth(n/3),0,0,.7,dt,t)");r("drawFire(b,p.x,p.y+22,p.z,h,k,smooth((n-22)/8),1.9,dt,t)","drawFire(b,p.x,p.y+22,p.z,h,0,1,1.9,dt,t)");
r("redTick(dt,t);","redTick(dt,t);heliFx(dt,t);");r("redTick(1/30,t);","redTick(1/30,t);heliFx(1/30,t);");
r("let last=0;const frame=ms=>",readFileSync('v21-heli.js','utf8')+"let last=0;const frame=ms=>");
// reactor and lab
r("const pillar=(s,c)=>{","const cores=[];const pillar=(s,c)=>{");r("if(m.userData.floating)sample=","cores.push(m);if(m.userData.floating)sample=");
r("const buff={ammo:0,","const buff={core:0,ammo:0,");r("if((u.heat+=HEAT.SHOT)>=100)","if(!(buff.core>0)&&(u.heat+=HEAT.SHOT)>=100)");
r("const act=()=>{if(near)","const act=()=>{if(core.game&&near&&(near.id==='ser'||near.id==='nucleo'))return gameHit();if(near)");
r("redUse(it);","redUse(it);coreUse(it);");r("lootHud(h);","lootHud(h);coreHud(h);");r("wardDeal();heliHold();","wardDeal();heliHold();Object.assign(core,{st:'calm',heat:0,next:120,has:{},game:null,manual:false});");
r("heliFx(dt,t);","heliFx(dt,t);coreTick(dt,t);");r("heliFx(1/30,t);","heliFx(1/30,t);coreTick(1/30,t);");
r("let last=0;const frame=ms=>",readFileSync('v21-core.js','utf8')+"let last=0;const frame=ms=>");
r("window.preview={","window.preview={core,CORE,coreAt,coreHot,items,");
writeFileSync('base3d.html',s);
