import { readFileSync, writeFileSync } from 'node:fs';
let s=readFileSync('base3d-v17.html','utf8');
const r=(a,b,m=1)=>{const n=s.split(a).length-1;if(n!==m)throw Error(n+' x '+a.slice(0,90));s=s.split(a).join(b)};
// the new jeep and trucks take the place of the block models
const i=s.indexOf("const truck=(kind='canvas')=>"),j=s.indexOf('const fuel=()=>');if(i<0||j<i)throw Error('trucks');
s=s.slice(0,i)+readFileSync('veh.js','utf8').replaceAll('</script','<\\/script')+s.slice(j);
// they are 15% larger, so their collision grows with them
r("b(x-118,0,z-46,x+118,104,z+46,GREEN,{ghost:1})","b(x-136,0,z-57,x+136,132,z+57,GREEN,{ghost:1})");
r("[-1236,-596,-1144,-364,104],[806,-634,936,-566,62]","[-1247,-616,-1133,-344,132],[796,-640,944,-560,64]");
r("wall(BX*k+(k>0?620:-820),0,GZ*k+(k>0?-430:230),BX*k+(k>0?820:-620),100,GZ*k+(k>0?-230:430));",`wall(BX*k+(k>0?609:-831),0,GZ*k+(k>0?-475:185),BX*k+(k>0?831:-609),132,GZ*k+(k>0?-185:475));
  // a jeep on patrol with its lights on, watching the road
  {const X0=880,Z0=250,q=at(jeep(),X0,0,Z0,-.32,g);for(const e of[-14.5,14.5]){const c=add(new T.ConeGeometry(46,300,20,1,true),air('#ffe9bd',.05),0,0,0,q);c.geometry.translate(0,-150,0);c.geometry.rotateZ(PI/2);c.position.set(68,46,e*1.15);c.rotation.z=-.07;add(new T.SphereGeometry(5.6,12,8),lit('#fff3d0'),66,46,e*1.15,q).scale.x=.4}wall(BX*k+(k>0?X0-84:-X0-84),0,GZ*k+(k>0?Z0-62:-Z0-62),BX*k+(k>0?X0+84:-X0+84),64,GZ*k+(k>0?Z0+62:-Z0+62))}`);
r("radioTick(dt);mineTick(dt,t);","radioTick(dt);for(const d of VEH.dishes)d.rotation.y+=dt*.7;mineTick(dt,t);");
r("window.preview={HC,","window.preview={VEH,HC,");
// a second jeep per side, parked in the open corner of the yard
r("at(jeep(),870*k,0,-600*k,h+PI);","at(jeep(),870*k,0,-600*k,h+PI);at(jeep(),1250*k,0,-1190*k,h+PI/2);");
r("[796,-640,944,-560,64]","[796,-640,944,-560,64],[1210,-1264,1290,-1116,64]");
// flooded mine stretches
r("const MINE=[1,-1]","const SUMP=[1,-1].flatMap(k=>[[220,460,760,560],[1220,150,1430,250]].map(([a,c,d,f])=>[Math.min(a*k,d*k),Math.min(c*k,f*k),Math.max(a*k,d*k),Math.max(c*k,f*k)])),dry=p=>!SUMP.some(s=>p[0]>s[0]*K-10&&p[0]<s[2]*K+10&&p[2]>s[1]*K-20&&p[2]<s[3]*K+20);const MINE=[1,-1]");
r("for(const q of MINE){box(q[0],-876,q[1],q[2],-860,q[3],ro);",`for(const s of SUMP){const N=7,L=s[2]-s[0],w=Math.min(15,L/21),E=w*N+28;for(let i=0;i<N;i++){const y=-860-16*(i+1);box(s[0]+w*i,-990,s[1],s[0]+w*(i+1),y,s[3],ro);box(s[2]-w*(i+1),-990,s[1],s[2]-w*i,y,s[3],ro)}box(s[0]+w*N,-990,s[1],s[2]-w*N,-972,s[3],ro);box(s[0]+E,-886,s[1],s[2]-E,-732,s[3],ro);box(s[0]-10,-990,s[1]-20,s[2]+10,-860,s[1],ro);box(s[0]-10,-990,s[3],s[2]+10,-860,s[3]+20,ro);box(s[0]-10,-990,s[1],s[0],-876,s[3],ro);box(s[2],-990,s[1],s[2]+10,-876,s[3],ro)}
for(const q of MINE){const s=SUMP.find(s=>s[0]>=q[0]&&s[2]<=q[2]&&s[1]>=q[1]&&s[3]<=q[3]);if(s){box(q[0],-876,q[1],s[0],-860,q[3],ro);box(s[2],-876,q[1],q[2],-860,q[3],ro)}else box(q[0],-876,q[1],q[2],-860,q[3],ro);`);
r("if(n%3===0){const[x3,z3]=pt(u+8,W2-20);","if(n%3===0&&dry([pt(u+8,W2-20)[0],0,pt(u+8,W2-20)[1]])){const[x3,z3]=pt(u+8,W2-20);");
r("{roughness:1}),wood);many(","{roughness:1}),wood.filter(dry));many(");
r("roughness:.45}),rail);","roughness:.45}),rail.flatMap(p=>{const s=SUMP.find(s=>p[3]>99&&Math.abs(p[2]-(s[1]+s[3])/2*K)<60&&p[0]-p[3]/2<s[0]*K&&p[0]+p[3]/2>s[2]*K);if(!s)return[p];const a=p[0]-p[3]/2,d=p[0]+p[3]/2,q=(u,v)=>[(u+v)/2,p[1],p[2],v-u,p[4],p[5]];return[q(a,s[0]*K),q(s[2]*K,d)]}));");
r("[1420,200,PI/2,1],[300,512,PI/2,0]]","[1150,-40,0,1],[108,512,PI/2,0]]");r("w(600,559,-860,PI,0);w(300,461,-860,0,0);","w(860,559,-860,PI,0);w(170,461,-860,0,0);");
r("p.y=p.y0+flood*p.max;","p.y=p.fix!==undefined?p.fix+flood*100:p.y0+flood*p.max;");
r("nitrogenio:['S2 Nitrogênio'","alagada:['Mina alagada',172,518,-PI/2,-860],nitrogenio:['S2 Nitrogênio'");
r("else if(me.vy===0&&!blocked(me.x+x,me.y+18,me.z+z)","else if((me.vy===0||dep>8)&&!blocked(me.x+x,me.y+18,me.z+z)");
// damage icons
r("const hurtMe=(n,why)=>{if(!walk||me2.ph>1)return;","const hurtMe=(n,why,kind)=>{if(!walk||me2.ph>1)return;hitBy(kind);");
for(const[t,k,n]of[['Você caiu na lava','lava',2],['Você foi soterrado','pedra',1],['Você morreu por radiação','rad',1],['Você foi atingido por um raio','raio',1],['Você congelou na sala de resfriamento','frio',1],['Você pisou numa mina. Reiniciando você...','bomba',1],['Você morreu queimado','fogo',2],['O helicóptero explodiu com você perto','bomba',1]])r("'"+t+"')","'"+t+"','"+k+"')",n);
r("if(man)life-=dt*h*(H===34?5:14);","if(man){life-=dt*h*(H===34?5:14);hitBy('fogo')}");
r("say('Pingou radiação em você',1.6);","hitBy('rad',1);say('Pingou radiação em você',1.6);");
r("lamp('#ffb35a',.95,360,x3,c+92,z3).em=n%2===0","const l=lamp('#ffb35a',.95,360,x3,c+92,z3);lanterns.push({l,m:g.material})");r("const MINE=[1,-1]","const lanterns=[],MINE=[1,-1]");
r("std('#54443a',{roughness:1,flatShading:true}),rocks);","std('#54443a',{roughness:1,flatShading:true}),rocks.filter(dry));");
// civilians
r("hatchUse(it);","hatchUse(it);civUse(it);");r("if(power>.5&&me2.ph<2)l.to=STOP[i]","if(power>.5&&me2.ph<2&&!civWait(l))l.to=STOP[i]");
r("rebooted?board():say('Reinicie o sistema no terminal antes de fugir',4)","civLeft().length?say(civMsg(),5):rebooted?board():say('Reinicie o sistema no terminal antes de fugir',4)");
r("ok:'E embarca no helicóptero'}","ok:civLeft().length?'Só decola com todos os civis ('+civIn()+'/'+civs.filter(c=>c.st!=='lost').length+')':'E embarca no helicóptero'}");
r("if(flood>0)h.push('Água: '","if(walk&&civs.length)h.push('Civis a bordo: '+civIn()+'/'+civs.filter(c=>c.st!=='lost').length+(civLeft().length?'. '+civMsg():''));if(flood>0)h.push('Água: '");
r("const home=()=>{","const home=()=>{civReset();");
r("Reinicie o sistema no bunker e fuja pelo heliporto.'","Reinicie o sistema no bunker, reúna os civis (há alguns no subsolo) e fuja pelo heliporto.'");
// shock event
r("let last=0;const frame=ms=>",readFileSync('v18-extra.js','utf8')+readFileSync('v18-sump.js','utf8')+readFileSync('v18-civ.js','utf8')+readFileSync('v18-lights.js','utf8')+readFileSync('v18-dmg.js','utf8')+readFileSync('v18-duct.js','utf8')+"let last=0;const frame=ms=>");
r("accidents(dt,t);hatchTick(dt)","accidents(dt,t);zapTick(dt,t);civTick(dt,t);dmgTick(dt,t);mineLight(dt,t);ventTick(dt,t);hatchTick(dt)");r("accidents(1/30,t);hatchTick(1/30)","accidents(1/30,t);zapTick(1/30,t);civTick(1/30,t);dmgTick(1/30,t);mineLight(1/30,t);ventTick(1/30,t);hatchTick(1/30)");
r("*drag()*(1-","*drag()*zapSlow()*(1-");r("hatchUse(it);civUse(it);","hatchUse(it);civUse(it);zapUse(it);");
r("z.cube.visible=z.ice>0;continue}","z.cube.visible=z.ice>0;continue}if(z.zap>0){z.zap-=dt;z.g.rotation.z=Math.sin(t*70+z.ph)*.09;z.g.arms.forEach((a,i)=>a.rotation.x=1.2+Math.sin(t*61+i*2)*.5);continue}");
r("if(flood>0)h.push('Água: '","if(zap.s&&zap.t<ZAP.END)h.push(power<.5?'Cabo solto sem energia':'Risco de choque: '+Math.ceil(ZAP.END-zap.t)+' s');if(flood>0)h.push('Água: '");
r("spill:!!spill.q};","spill:!!spill.q,shock:!!zap.s};");
r("window.preview={VEH,","window.preview={VEH,vent,VENT,ventSpots,ventStart,ventIn,inDuct,lanterns,mineFail,SUMP,dmgOn,hitBy,surfaceAt,civs,trail,civMsg,zap,ZAP,zapSpots,zapStart,zapCut,");
writeFileSync('base3d.html',s);
