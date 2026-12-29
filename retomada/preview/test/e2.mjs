const near="const pad=()=>{const h=p.heli.getWorldPosition(p.heli.position.clone());p.go('heliporto');m.x=h.x+(m.x-h.x)*.0+105;m.z=h.z+60;p.run(.3)};";
const q="p.spill.next=p.zap.next=p.vent.next=p.gas.next=p.core.next=1e9;p.zs.forEach(z=>z.wait=1e9);p.boon.next=1e9;p.air1.jet.next=p.air1.heli.next=1e9;";
export default [
['sequence',near+q+`const o=[],f=p.tankF,s=p.sat;p.roundStart();p.round.st='night';${q}s.next=1e9;p.zs.forEach(z=>z.wait=1e9);
 o.push(p.HC.s,f.v);p.red.cool=0;o.push(p.codeRed());p.run(1);o.push(p.HC.s);
 put('patio',-540,700,0,0);for(let i=0;i<60&&p.HC.s!=='ok';i++)p.run(1);o.push(p.HC.s,R(p.HC.next),f.v);p.HC.next=1e9;
 put('bunker',60,0,0,0);
 const t=f.tanks[0];put('patio',t.x+30,t.z+75,0,.3);p.run(.1);o.push(p.near()?.txt);p.act();p.run(4.3);o.push(f.can);
 pad();p.run(.1);o.push(p.near()?.txt);p.act();p.run(4.3);o.push(f.v);p.run(.1);o.push(p.near()?.txt);return o`],
['board',near+"const o=[],f=p.tankF;p.tur.forEach(u=>u.jam=-1);f.v=70;f.can=true;pad();p.run(.1);o.push(p.near()?.txt);p.act();p.run(4.3);f.v=100;p.run(.1);o.push(p.near()?.txt);p.civs.forEach(c=>c.st='aboard');p.run(.1);o.push(p.near()?.txt);p.act();o.push(p.say());put('bunker',0,60,0,0);p.run(.1);o.push(p.near()?.txt);p.act();p.run(3.3);o.push(p.st.rebooted);pad();p.run(.1);p.act();o.push(p.st.fly);return o",1],
['turret',"p.go('patio');const u=p.tur.find(u=>u.jam);u.jam=-1;const h=p.heli.getWorldPosition(p.heli.position.clone());return p.tur.map(u=>R(Math.hypot(u.org.x-h.x,u.org.z-h.z))).sort((a,b)=>a-b).slice(0,3)"]];
