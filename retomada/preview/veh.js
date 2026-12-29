// Jeep and trucks, modelled in "f" coordinates: f is forward, y is up, x is to the side. The nose ends at -z.
// Every part goes into one geometry per material, so a vehicle costs about ten draw calls.
const VEH=(()=>{
 const V3=T.Vector3,rnd=(()=>{let s=7;return()=>(s=(s*16807)%2147483647)/2147483647})();
 // ---- painted, woven and rubber surfaces
 const tex=(n,draw,rep=1)=>{const c=document.createElement('canvas');c.width=c.height=n;draw(c.getContext('2d'),n);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rep,rep);t.anisotropy=8;return t};
 const srgb=t=>{t.encoding=T.sRGBEncoding;return t};
 const blob=(g,n,x,y,r,col)=>{const p=[];for(let i=0;i<11;i++){const a=i/11*2*PI,q=r*(.55+rnd()*.75);p.push([x+Math.cos(a)*q*1.5,y+Math.sin(a)*q])}g.fillStyle=col;for(const ox of[-n,0,n])for(const oy of[-n,0,n]){g.beginPath();p.forEach((q,i)=>{const w=p[(i+1)%11],mx=(q[0]+w[0])/2+ox,my=(q[1]+w[1])/2+oy;i?g.quadraticCurveTo(q[0]+ox,q[1]+oy,mx,my):g.moveTo(mx,my)});const q=p[0],w=p[1];g.quadraticCurveTo(q[0]+ox,q[1]+oy,(q[0]+w[0])/2+ox,(q[1]+w[1])/2+oy);g.fill()}};
 const grain=(g,n,k,a,b)=>{for(let i=0;i<k;i++){g.fillStyle=rnd()<.5?a:b;g.fillRect(rnd()*n,rnd()*n,1+rnd()*2,1+rnd()*2)}};
 const camo=srgb(tex(512,(g,n)=>{g.fillStyle='#69754a';g.fillRect(0,0,n,n);for(let i=0;i<9;i++)blob(g,n,rnd()*n,rnd()*n,44+rnd()*34,'#46532f');for(let i=0;i<7;i++)blob(g,n,rnd()*n,rnd()*n,34+rnd()*26,'#5d4c33');for(let i=0;i<5;i++)blob(g,n,rnd()*n,rnd()*n,18+rnd()*18,'#25291d');
  grain(g,n,5200,'#00000018','#ffffff10');for(let i=0;i<46;i++){const x=rnd()*n,y=rnd()*n;g.strokeStyle=i%3?'#a8ab8c44':'#2a221a66';g.lineWidth=.8;g.beginPath();g.moveTo(x,y);g.lineTo(x+(rnd()-.5)*46,y+(rnd()-.5)*12);g.stroke()}}));
 const weave=srgb(tex(256,(g,n)=>{g.fillStyle='#77754f';g.fillRect(0,0,n,n);for(let i=0;i<n;i+=2){g.fillStyle=i%4?'#00000014':'#ffffff0c';g.fillRect(i,0,1,n);g.fillRect(0,i,n,1)}for(let i=0;i<34;i++){const x=rnd()*n,y=rnd()*n,q=g.createRadialGradient(x,y,2,x,y,40);q.addColorStop(0,i%2?'#3a352233':'#a39c7422');q.addColorStop(1,'#0000');g.fillStyle=q;g.fillRect(x-40,y-40,80,80)}}));
 const plank=srgb(tex(256,(g,n)=>{for(let i=0;i<4;i++){g.fillStyle=['#806643','#745b3b','#8a6f4a','#6d5436'][i];g.fillRect(0,i*64,n,64);g.fillStyle='#2a1f12';g.fillRect(0,i*64,n,3);for(let j=0;j<26;j++){g.fillStyle='#3c2c1a30';g.fillRect(rnd()*n*.6,i*64+rnd()*64,60+rnd()*120,1)}}}));
 const M=(o,v=true)=>new T.MeshStandardMaterial({vertexColors:v,...o});
 const mat={paint:M({map:camo,metalness:.18,roughness:.68}),dark:M({color:'#30342b',metalness:.45,roughness:.6}),steel:M({color:'#7d817a',metalness:.75,roughness:.42}),rubber:M({color:'#1d1d1b',roughness:.96}),
  canvas:M({map:weave,roughness:.97,side:T.DoubleSide}),seat:M({color:'#4c4a30',roughness:.92}),wood:M({map:plank,roughness:.9}),rust:M({color:'#6b4a30',metalness:.35,roughness:.85}),red:M({color:'#a11d14',roughness:.35,emissive:'#5a0a05',emissiveIntensity:.6}),
  amber:M({color:'#c97a1c',roughness:.35,emissive:'#5a2f05',emissiveIntensity:.4}),lens:M({color:'#f3ecd0',metalness:.1,roughness:.12,emissive:'#8f8767',emissiveIntensity:.35}),
  glass:new T.MeshStandardMaterial({color:'#1b2a2c',metalness:.6,roughness:.08,transparent:true,opacity:.5,side:T.DoubleSide,depthWrite:false})};
 // ---- a kit collects parts and joins them per material
 const kit=()=>{const parts={},push=(m,g,x=0,y=0,f=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>{const o=new T.Object3D();o.position.set(x,y,-f);o.rotation.set(rx,ry,rz);o.scale.set(sx,sy,sz);o.updateMatrix();const q=(g.index?g.toNonIndexed():g.clone()).applyMatrix4(o.matrix);(parts[m]=parts[m]||[]).push(q);return q};
  const K2={push,
   box:(m,w,h,l,x,y,f,rx=0,ry=0,rz=0)=>push(m,new T.BoxGeometry(w,h,l),x,y,f,rx,ry,rz),
   rod:(m,r,l,x,y,f,ax='y',n=10,r2=r)=>push(m,new T.CylinderGeometry(r2,r,l,n),x,y,f,ax==='f'?-PI/2:0,0,ax==='x'?-PI/2:0),
   bar:(m,r,a,b,n=8)=>{const p=new V3(a[0],a[1],-a[2]),q=new V3(b[0],b[1],-b[2]),d=q.clone().sub(p),L=d.length(),g=new T.CylinderGeometry(r,r,L,n);g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new V3(0,1,0),d.normalize())));const c=p.add(q).multiplyScalar(.5);return push(m,g,c.x,c.y,-c.z)},
   pipe:(m,r,pts,n=24)=>push(m,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new V3(p[0],p[1],-p[2])),false,'catmullrom',.15),n,r,7,false)),
   // a side profile in (f,y), w thick, centred on x
   side:(m,pts,w,x,holes=[],bev=0)=>{const s=new T.Shape(pts.map(p=>new T.Vector2(p[0],p[1])));for(const h of holes)s.holes.push(new T.Path(h.map(p=>new T.Vector2(p[0],p[1]))));const g=new T.ExtrudeGeometry(s,{depth:w-2*bev,bevelEnabled:bev>0,bevelSize:bev,bevelThickness:bev,bevelSegments:2,curveSegments:10});g.translate(0,0,-(w-2*bev)/2);g.rotateY(PI/2);return push(m,g,x)},
   // a front profile in (x,y), l long, centred on f
   front:(m,pts,l,f,holes=[],bev=0,rx=0,y=0)=>{const s=new T.Shape(pts.map(p=>new T.Vector2(p[0],p[1])));for(const h of holes)s.holes.push(new T.Path(h.map(p=>new T.Vector2(p[0],p[1]))));const g=new T.ExtrudeGeometry(s,{depth:l-2*bev,bevelEnabled:bev>0,bevelSize:bev,bevelThickness:bev,bevelSegments:2,curveSegments:10});g.translate(0,0,-(l-2*bev)/2);return push(m,g,0,y,f,rx)},
   // skin over cross sections [f,[[x,y]...]], open or closed at the ends
   loft:(m,secs,cap=true,close=false)=>{const v=[],tri=(a,b,c)=>v.push(...a,...b,...c),P=(s,i)=>[s[1][i][0],s[1][i][1],-s[0]],n=secs[0][1].length;for(let j=0;j<secs.length-1;j++)for(let i=0;i<(close?n:n-1);i++){const k=(i+1)%n,a=P(secs[j],i),b=P(secs[j],k),c=P(secs[j+1],k),d=P(secs[j+1],i);tri(a,b,c);tri(a,c,d)}
    if(cap)for(const s of[secs[0],secs[secs.length-1]]){const t=T.ShapeUtils.triangulateShape(s[1].map(p=>new T.Vector2(...p)),[]);for(const q of t){const a=P(s,q[0]),b=P(s,q[1]),c=P(s,q[2]);tri(a,b,c);tri(a,c,b)}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.computeVertexNormals();return push(m,g)},
   done:(mud,top)=>{const g=new T.Group();for(const m in parts){const L=parts[m],n=L.reduce((a,q)=>a+q.attributes.position.count,0),p=new Float32Array(n*3),o=new Float32Array(n*3),u=new Float32Array(n*2),c=new Float32Array(n*3);let i=0;for(const q of L){p.set(q.attributes.position.array,i*3);o.set(q.attributes.normal.array,i*3);i+=q.attributes.position.count}
     // flat projection keeps the camouflage the same size on every panel, and mud climbs from the ground
     for(let j=0;j<n;j++){const x=p[j*3],y=p[j*3+1],z=p[j*3+2],a=Math.abs(o[j*3]),b=Math.abs(o[j*3+1]),d=Math.abs(o[j*3+2]),s=m==='wood'?1/34:m==='canvas'?1/40:1/105;if(b>=a&&b>=d){u[j*2]=x*s;u[j*2+1]=z*s}else if(a>=d){u[j*2]=z*s;u[j*2+1]=y*s}else{u[j*2]=x*s;u[j*2+1]=y*s}
      const h=Math.max(0,1-y/mud)*(.75+.25*Math.sin(x*.7+z*.31)),k=.72+.28*Math.min(1,y/top),w=o[j*3+1]<-.5?.55:1;c[j*3]=(k*(1-h)+.62*h)*w;c[j*3+1]=(k*(1-h)+.5*h)*w;c[j*3+2]=(k*(1-h)+.36*h)*w}
     const q=new T.BufferGeometry();q.setAttribute('position',new T.BufferAttribute(p,3));q.setAttribute('normal',new T.BufferAttribute(o,3));q.setAttribute('uv',new T.BufferAttribute(u,2));q.setAttribute('color',new T.BufferAttribute(c,3));q.computeBoundingSphere();const e=new T.Mesh(q,mat[m]);if(m==='glass')e.renderOrder=2;g.add(e)}return g}};return K2};
 const arc=(cx,cy,r,a0,a1,n=12)=>Array.from({length:n+1},(_,i)=>{const a=(a0+(a1-a0)*i/n)*PI/180;return[cx+Math.cos(a)*r,cy+Math.sin(a)*r]});
 // tyre with rounded shoulders and lugs, dished rim, hub and nuts; s is the outer side
 const wheel=(k,x,f,r,w,s,rim=true)=>{const h=w/2,L=[[r*.6,-h*.82],[r*.8,-h],[r*.93,-h*.9],[r*.975,-h*.55],[r*.975,h*.55],[r*.93,h*.9],[r*.8,h],[r*.6,h*.82]].map(p=>new T.Vector2(...p));k.push('rubber',new T.LatheGeometry(L,30),x,r,f,0,0,PI/2);
  const n=Math.round(r*1.15);for(let i=0;i<n;i++)for(const q of[-1,1]){const a=(i+(q>0?.5:0))/n*2*PI,g=new T.BoxGeometry(h*.98,r*.075,r*.105);g.rotateY(q*.42);g.translate(q*h*.5,r*.985,0);g.rotateX(a);k.push('rubber',g,x,r,f)}
  if(!rim)return;const o=x+s*h*.55;k.push('paint',new T.LatheGeometry([[0,-1],[r*.28,-1],[r*.34,0],[r*.44,-h*.35],[r*.52,-h*.3],[r*.56,h*.25],[r*.62,h*.35]].reverse().map(p=>new T.Vector2(...p)),24),o,r,f,0,0,-s*PI/2);k.push('dark',new T.CylinderGeometry(r*.62,r*.62,1,24),x,r,f,0,0,PI/2);k.rod('dark',r*.17,h*.9,o+s*h*.3,r,f,'x',12);k.rod('steel',r*.09,h*.5,o+s*h*.75,r,f,'x',8);for(let i=0;i<8;i++){const a=i/8*2*PI;k.rod('steel',r*.035,1.6,o+s*1,r+Math.sin(a)*r*.26,f+Math.cos(a)*r*.26,'x',6)}};
 const headlight=(k,x,y,f,r)=>{k.rod('paint',r*1.18,r*1.1,x,y,f-r*.4,'f',18);k.push('lens',new T.SphereGeometry(r,16,8,0,2*PI,0,PI/2),x,y,f+r*.1,-PI/2,0,0,1,.35,1);k.push('dark',new T.TorusGeometry(r*1.08,r*.13,6,20),x,y,f+r*.18)};
 const jerry=(k,x,y,f,ry=0)=>{const g=new T.BoxGeometry(5,14,10);k.push('paint',g,x,y+7,f,0,ry);const c=Math.cos(ry),s=Math.sin(ry);for(const q of[-1,1])for(const e of[-1,1])k.push('dark',new T.BoxGeometry(.5,14.5,.9),x+q*2.6*c+e*3*s,y+7,f+q*2.6*s-e*3*c,0,ry,e*.62*0);k.box('dark',1.2,1.4,8,x,y+15.6,f,0,ry);k.rod('dark',1.3,1.8,x+3.4*s,y+15,f-3.4*c,'y',8)};
 const tow=(k,x,y,f,s=1)=>k.push('dark',new T.TorusGeometry(2.6,.8,6,12,PI*1.5),x,y,f,0,PI/2,s>0?0:PI);
 const chair=(k,x,y,f,w=16)=>{k.box('seat',w,4.5,15,x,y,f,.06);k.box('seat',w,18,4,x,y+10,f-8.5,-.16);for(const q of[-1,1])k.bar('dark',.8,[x+q*w*.45,y-7,f+5],[x+q*w*.45,y,f-6])};
 const helm=(k,x,y,f,r=7)=>{k.push('dark',new T.TorusGeometry(r,.75,7,22),x,y,f,-.55);for(let i=0;i<3;i++){const a=i/3*2*PI+PI/2;k.bar('dark',.45,[x,y,f],[x+Math.cos(a)*r,y+Math.sin(a)*r*.85,f+Math.sin(a)*r*.52])}k.bar('dark',.9,[x,y,f],[x,y-9,f+13])};

 // ================= jeep: 126 long, open tub, windscreen, pintle gun =================
 const jeepBuild=()=>{const k=kit(),R=16,FA=41,RA=-37;
  for(const s of[-1,1]){wheel(k,s*28,FA,R,11,s);wheel(k,s*28,RA,R,11,s);
   // tub side with a real door cut and rear arch
   k.side('paint',[[-60,24],[-60,51],[-22,51],[-19,49],[-16,42],[-12,33],[-8,30],[7,30],[11,33],[14,43],[16,49],[19,51.5],[23,51.5],[23,23],[-17,23],...arc(RA,16,20.5,20,160,14)],3,s*31.8,[],.6);
   k.pipe('dark',.75,[[s*33.2,50.8,-59],[s*33.2,50.8,-23],[s*33.2,42,-15.5],[s*33.2,31,-8.5],[s*33.2,31,7.5],[s*33.2,43,14.5],[s*33.2,51,20]],40);
   // wheel box, front fender with arch and rolled edge
   k.box('paint',11,2,46,s*25.5,38,RA-1);k.box('paint',2,15,46,s*20.5,31,RA-1);
   k.side('paint',[[21,41],[27,43.5],[56,42.5],[61,40],[62.5,34],[60.5,34],...arc(FA,16,21,60,124,12),[21,33]],14,s*27,[],.8);k.box('paint',3,16,34,s*20.5,34,FA);
   k.box('dark',4,1.5,24,s*33.5,24.5,-1);k.bar('dark',.8,[s*33,24,9],[s*33,30,9]);k.bar('dark',.8,[s*33,24,-11],[s*33,30,-11]);
   headlight(k,s*14.5,40,58.6,4.6);k.rod('amber',1.7,1.6,s*27,45,56,'y',10);k.rod('red',2,1.4,s*27,45,-61,'f',10);k.push('dark',new T.TorusGeometry(2.2,.4,5,12),s*27,45,-61.5);
   // mirror, grab handle, tie hooks, latch
   k.bar('dark',.6,[s*31,54,17],[s*39,62,18]);k.box('dark',1.5,8,6,s*39.5,64,18,0,PI/2+.15*s);k.box('steel',.3,6.6,5,s*39.5,64,17.1,0,PI/2+.15*s);k.pipe('steel',.55,[[s*33.4,46,-28],[s*35.4,46,-30],[s*35.4,46,-44],[s*33.4,46,-46]],14);for(const f of[-55,-26])k.push('dark',new T.TorusGeometry(1.4,.4,5,10),s*33.8,38,f,0,PI/2);k.box('dark',1,4,2.4,s*21.6,43,38);
   for(const f of[FA,RA]){for(let i=0;i<4;i++)k.box('dark',3.4,.8,34-i*7,s*17,17.5+i,f)}
   tow(k,s*18,19,66);tow(k,s*18,19,-65,-1)}
  // frame, axles, belly
  for(const s of[-1,1])k.box('dark',4,5,118,s*14,22,0);for(const f of[FA,RA]){k.rod('dark',2.4,48,0,16,f,'x',10);k.push('dark',new T.SphereGeometry(5.5,12,8),0,16,f)}k.bar('dark',1.4,[3,18,RA+4],[3,20,FA-5]);k.rod('rust',3.6,24,-10,17,-8,'f',12);k.pipe('rust',1.2,[[-10,17,-20],[-12,16,-40],[-20,16,-62]],14);
  k.box('dark',62,2,82,0,25.5,-18);k.box('paint',60,24,2,0,38,-59.4);k.box('paint',60,2.2,2.6,0,51,-59.4);
  // cowl, bonnet, slotted grille
  k.loft('paint',[[13,[[-31,25],[-31,48],[-27,53],[0,54.5],[27,53],[31,48],[31,25]]],[23,[[-30,25],[-30,47],[-25,52],[0,53.5],[25,52],[30,47],[30,25]]]]);
  k.loft('paint',[[22,[[-22,28],[-22.5,46],[-18,51],[0,52.6],[18,51],[22.5,46],[22,28]]],[42,[[-20.5,28],[-20.8,45],[-16.8,49.6],[0,51.2],[16.8,49.6],[20.8,45],[20.5,28]]],[58,[[-19.5,28],[-19.6,43],[-15.6,47.4],[0,48.8],[15.6,47.4],[19.6,43],[19.5,28]]]]);
  k.bar('dark',.5,[0,53.6,23],[0,49.2,57]);for(const s of[-1,1])for(let i=0;i<4;i++)k.box('dark',.8,5,1.3,s*21.2,38.5,33+i*3.4);
  {const slot=x=>[[x-1.15,29],[x-1.15,44],[x+1.15,44],[x+1.15,29]];k.front('paint',[[-21,25],[-21.5,44],[-17,49],[17,49],[21.5,44],[21,25]],2.4,58.8,[-7.2,-3.6,0,3.6,7.2].map(slot),.5);k.box('dark',30,17,1,0,36.5,56.6)}
  k.box('dark',62,6,4,0,22,65);k.rod('dark',4,16,0,27.5,63.5,'x',14);k.rod('steel',2.7,17,0,27.5,63.5,'x',12);k.box('dark',5,9,6,10.5,27,63.5);k.box('dark',5,9,6,-10.5,27,63.5);k.box('dark',26,5,3,0,21,-63);k.push('dark',new T.TorusGeometry(3.2,1,7,14),0,20,-66.5,0,PI/2);
  // windscreen frame leaning back
  {const y0=53,y1=76,lean=x=>17-(x-y0)*.24,F=(a,b)=>k.bar('paint',1.3,a,b);F([-28,y0,17],[-28,y1,lean(y1)]);F([28,y0,17],[28,y1,lean(y1)]);F([-28,y1,lean(y1)],[28,y1,lean(y1)]);F([-28,y0+1,17],[28,y0+1,17]);F([0,y0,17],[0,y1,lean(y1)]);for(const s of[-1,1]){k.box('glass',26,22,.5,s*14,64.5,lean(64.5),.235);k.bar('dark',.4,[s*14,y1-2,lean(y1)+1.6],[s*6,y0+7,lean(y0+7)+1.4])}}
  k.box('dark',54,8,3,0,47,11.5);for(const x of[-15,-9,-19])k.push('steel',new T.CylinderGeometry(2,2,.6,14),x,48,9.8,PI/2);helm(k,-14,52,3);k.bar('dark',.7,[-1,27,4],[1,41,0]);k.push('dark',new T.SphereGeometry(1.5,8,6),1,42,0);k.bar('dark',.6,[4,27,2],[5,38,-1]);
  chair(k,-14,33,-9);chair(k,14,33,-9);
  // gun on a pedestal, with shield, belt box and grips
  k.rod('dark',3.4,42,0,46,-32,'y',12,2.2);k.rod('dark',7,2,0,27,-32,'y',14);for(let i=0;i<3;i++){const a=i/3*2*PI+.5;k.bar('dark',1,[Math.sin(a)*13,27,-32+Math.cos(a)*13],[0,44,-32])}
  k.box('dark',4,8,6,0,69,-32);k.box('dark',5,7,26,0,76,-31);k.box('dark',3.6,2,16,0,80.4,-33);k.rod('steel',1.7,34,0,76.4,-2,'f',12,1.5);for(let i=0;i<7;i++)k.push('dark',new T.TorusGeometry(2.1,.45,5,12),0,76.4,-16+i*3);k.rod('dark',2.3,5,0,76.4,16,'f',10);for(const s of[-1,1]){k.box('paint',14,22,1,s*10.6,78,-15,-.12,s*.22);k.bar('dark',.9,[s*2,76,-44],[s*3,76,-49]);k.box('dark',1.8,6,1.8,s*3,76,-49)}k.box('dark',22,2,1.4,0,83.5,-15.8);k.bar('dark',.9,[0,80,-20],[0,83.5,-16]);for(const s of[-1,1])k.bar('dark',.8,[s*2.4,76,-22],[s*9,74,-15.6]);k.box('paint',7,9,12,9,73,-30);for(let i=0;i<6;i++)k.rod('amber',.7,4,3.4+i*.6,78.6-i*.3,-30,'f',6);
  // back seat, roll hoop, spare wheel, cans, tools, whip aerial
  k.box('seat',36,4,13,0,35,-51);k.box('seat',36,14,3.5,0,44,-57,-.12);
  k.pipe('dark',1.5,[[-29,40,-22],[-28.6,66,-23],[-25,71,-23],[25,71,-23],[28.6,66,-23],[29,40,-22]],44);for(const s of[-1,1])k.bar('dark',1.2,[s*27.6,68,-23],[s*29,50,-52]);
  k.push('rubber',new T.TorusGeometry(10.5,4.6,10,26),-8,42,-65.5);k.push('paint',new T.CylinderGeometry(8,8,4,20),-8,42,-64.5,PI/2);k.rod('dark',2,6,-8,42,-65.5,'f',8);for(let i=0;i<5;i++){const a=i/5*2*PI;k.rod('steel',.7,1,-8+Math.cos(a)*4.6,42+Math.sin(a)*4.6,-67,'f',6)}k.box('dark',9,1.4,8,18,33,-64);jerry(k,18,33.6,-64,PI/2);
  k.bar('wood',.9,[33.9,34,-18],[33.9,34,14]);k.box('steel',.9,8,9,34.4,34,18);k.bar('wood',.8,[-33.9,35,-18],[-33.9,35,12]);k.box('steel',1.4,7,3.4,-34.4,35,13);
  k.rod('dark',1.5,5,-28,54,-57,'y',8);k.pipe('dark',.35,[[-28,56,-57],[-28.5,86,-58],[-30,112,-62]],16);
  const g=k.done(26,60);eitri(13,g,0,51.9,-37,0,-PI/2+.075);for(const s of[-1,1])eitri(11,g,s*33.75,43,30-1.5+9,s*PI/2);const t=stencil('CS-07',18,6);t.position.set(0,22,-67.3);t.rotation.y=PI;g.add(t);return g};

 // ================= six-wheel truck: 236 long, bonnet, glazed cab, four bodies =================
 const truckBuild=kind=>{const k=kit(),R=20,FA=84,RA=[-50,-92];
  for(const s of[-1,1]){wheel(k,s*36,FA,R,14,s);for(const f of RA){wheel(k,s*38.5,f,R,11,s);wheel(k,s*26,f,R,11,s,false)}
   k.box('dark',4.5,8,222,s*17,34,0);k.box('dark',7,1.2,222,s*15.5,38,0);
   // leaf springs and axle ends
   for(let i=0;i<5;i++){k.box('dark',5,1.1,46-i*8,s*20,27+i*1.2,FA);k.box('dark',5,1.1,58-i*10,s*20,30-i*1.2,-71)}
   // front fender with arch
   k.side('paint',[[50,41],[56,50],[63,54.5],[106,54.5],[112,51],[114.5,44],[114.5,37],[109,37],...arc(FA,20,25.5,42,140,14),[50,38]],19,s*35,[],1);k.pipe('dark',.8,[[s*44.8,37,113],[s*44.8,45,113.5],[s*44.8,53,109],[s*44.8,54,64],[s*44.8,49,55],[s*44.8,41,51]],30);
   // running board and steps
   k.box('dark',13,2,26,s*38,35,38);for(let i=0;i<5;i++)k.box('steel',11,.5,1,s*38,36.2,29+i*4.6);k.box('dark',10,1.6,16,s*39,24,38);for(const f of[31,45])k.bar('dark',.8,[s*39,24,f],[s*39,35,f]);
   // cab side with a window you can see through, door seam, handle, hinges
   const win=[[35,75],[60,75],[57,96],[35,96]];k.side('paint',[[24,38],[24,101],[28,104],[57,104],[60,101],[66,74],[70,71],[70,38]],3.2,s*37.4,[win],.6);k.side('glass',win,.4,s*37);k.pipe('dark',.5,[[s*39.2,40,32],[s*39.2,99,32],[s*39.2,99,58.5],[s*39.2,73,65.5],[s*39.2,40,65.5],[s*39.2,40,32]],60);k.box('steel',1.6,1.6,6,s*40,66,37);for(const y of[48,68])k.box('dark',1.4,4,2.6,s*39.6,y,66);
   for(const y of[74,97])k.box('dark',.8,1,25,s*39.3,y,47);
   // mirrors, corner lamps
   k.pipe('dark',.7,[[s*38,97,62],[s*49,97,66],[s*49,72,66],[s*39,70,66]],24);k.box('dark',1.8,16,8,s*49,85,66,0,PI/2+.12*s);k.box('steel',.3,14,6.6,s*49,85,64.8,0,PI/2+.12*s);
   headlight(k,s*33,48,113.6,6.2);for(let i=-1;i<2;i++)k.bar('dark',.5,[s*33+i*3.6,41,118],[s*33+i*3.6,55,118]);for(const y of[41,55])k.bar('dark',.7,[s*33-7,y,118],[s*33+7,y,118]);k.rod('amber',2,1.8,s*40,56.4,104,'y',10);tow(k,s*20,28,120);
   // rear lamps, flaps, reflectors
   k.box('dark',13,6,2,s*33,38,-117);k.rod('red',2.2,1.4,s*30,38,-118.4,'f',10);k.rod('amber',2,1.4,s*36,38,-118.4,'f',10);k.box('rubber',24,19,.8,s*33,24,-113,.08);for(const f of[8,-108])k.rod('amber',1.7,.8,s*44.6,46,f,'x',10);tow(k,s*14,30,-120,-1)}
  for(const f of[-112,-71,-20,24,70])k.box('dark',34,6,5,0,34,f);for(const f of[FA,...RA]){k.rod('dark',2.8,64,0,20,f,'x',10);k.push('dark',new T.SphereGeometry(7.5,14,10),f===FA?5:0,20,f)}k.bar('dark',1.8,[0,22,RA[0]+7],[0,30,22]);k.bar('dark',1.8,[0,20,RA[1]+7],[0,20,RA[0]-7]);
  // tapering bonnet, louvres, latches, grille and brush guard
  k.loft('paint',[[69,[[-27,40],[-28,68],[-22,74],[0,76.5],[22,74],[28,68],[27,40]]],[90,[[-24.5,40],[-25.2,65.5],[-19.8,71.2],[0,73.4],[19.8,71.2],[25.2,65.5],[24.5,40]]],[111,[[-22,40],[-22.4,62],[-17.4,67.4],[0,69.4],[17.4,67.4],[22.4,62],[22,40]]]]);k.bar('dark',.6,[0,77,69],[0,69.9,110]);
  for(const s of[-1,1]){for(let i=0;i<7;i++)k.box('dark',.9,9,1.7,s*(26.2-i*.4),60,77+i*4,0,0,0);k.box('steel',1,3.4,2,s*25.6,51,80);k.box('steel',1,3.4,2,s*23.6,51,104);k.bar('dark',.7,[s*21,74.2,76],[s*21,76.2,82])}
  k.front('paint',[[-23.5,38],[-24,62],[-18.5,69],[18.5,69],[24,62],[23.5,38]],3,111.6,[[[-18,43],[-18,61],[-15,64],[15,64],[18,61],[18,43]]],.6);k.box('dark',36,22,1,0,53.5,109.6);for(let i=0;i<9;i++)k.box('dark',1.3,21,2,-16+i*4,53.5,112);
  for(const x of[-22,-11,0,11,22])k.bar('dark',.95,[x,36,117.6],[x,62,117.6]);for(const y of[44,54,62])k.bar('dark',.95,[-22,y,117.6],[22,y,117.6]);k.front('dark',[[-44,27],[-44,35],[-41,37],[41,37],[44,35],[44,27]],5,117.5,[],1);
  // cab: roof, back wall, windscreen, cowl
  k.box('dark',74,2,46,0,39,47);k.loft('paint',[[23,[[-38.5,101],[-38,104.5],[-30,107],[0,108],[30,107],[38,104.5],[38.5,101]]],[56,[[-38.5,101],[-38,104.5],[-30,107],[0,108],[30,107],[38,104.5],[38.5,101]]],[62.5,[[-38.5,100],[-38,102],[-30,103.6],[0,104.4],[30,103.6],[38,102],[38.5,100]]]]);
  k.front('paint',[[-37,38],[-37,102],[37,102],[37,38]],2.4,24.4,[[[-14,78],[-14,95],[14,95],[14,78]]]);k.box('glass',28,17,.4,0,86.5,24.4);k.box('paint',74,34,2.4,0,56,69);k.loft('paint',[[66,[[-38,70],[-38,73.5],[0,76],[38,73.5],[38,70]]],[71,[[-37,69],[-37,71],[0,74.5],[37,71],[37,69]]]]);
  {const y0=74,y1=101,F=y=>66.5-(y-y0)*.24,b=(a,c)=>k.bar('paint',1.5,a,c);for(const x of[-36.5,0,36.5])b([x,y0,F(y0)],[x,y1,F(y1)]);b([-36.5,y1,F(y1)],[36.5,y1,F(y1)]);b([-36.5,y0+1,F(y0)],[36.5,y0+1,F(y0)]);for(const s of[-1,1]){k.box('glass',35,26,.5,s*18,87.5,F(87.5),.235);k.bar('dark',.5,[s*22,y0+2,F(y0)+1.6],[s*11,y0+17,F(y0+17)+1.6]);k.bar('dark',.9,[s*12,y0+16,F(y0+16)+1.6],[s*9.6,y0+20,F(y0+20)+1.6])}}
  for(const x of[-26,-9,9,26])k.rod('amber',1.7,2,x,107.6,57,'y',10);
  k.box('dark',70,9,4,0,69,63);helm(k,-18,74,54,8);chair(k,-18,52,40,18);k.box('seat',30,4.5,15,14,52,40,.06);k.box('seat',30,20,4,14,63,31,-.16);k.bar('dark',.8,[0,40,54],[2,62,50]);k.push('dark',new T.SphereGeometry(1.8,8,6),2,63,50);
  // tank, battery box, air tank, exhaust stack with guard, air cleaner, spare wheel
  k.rod('paint',10,30,-37,29,8,'f',20);for(const f of[-2,18])k.push('steel',new T.TorusGeometry(10.2,.6,5,22),-37,29,f);k.rod('dark',2.4,2,-40,39.6,14,'y',10);k.box('paint',16,17,22,37,29,9);k.box('dark',1,13,18,45.3,29,9);k.rod('dark',5,24,24,27,-16,'f',14);
  k.pipe('rust',2.6,[[30,42,20],[36,46,19],[36.5,60,18.5],[36.5,122,18.5],[37,126,15]],34);k.rod('steel',4.3,34,36.5,84,18.5,'y',14);for(let i=0;i<7;i++)for(let j=0;j<8;j++){const a=j/8*2*PI;k.box('dark',1.2,2.6,1.2,36.5+Math.cos(a)*4.1,71+i*4.4,18.5+Math.sin(a)*4.1,0,-a)}k.rod('dark',8,15,-28,84,17.5,'y',16);k.rod('dark',9,3,-28,92.5,17.5,'y',16);k.pipe('dark',2.6,[[-28,76,17.5],[-27,62,18],[-22,56,22]],12);
  k.rod('dark',1.7,5,-34,106,27,'y',8);k.pipe('dark',.4,[[-34,108,27],[-34.6,136,25],[-37,160,19]],16);
  const plate=[],B0=-117,B1=12,L=B1-B0,mid=(B0+B1)/2;
  const deck=(wood=true)=>{k.box('dark',84,3,L,0,42.5,mid);k.box(wood?'wood':'paint',84,1.6,L,0,44.8,mid);for(let i=0;i<7;i++)k.box('dark',88,3.4,3,0,41,B0+6+i*(L-12)/6);for(const s of[-1,1])k.box('paint',2,6,L,s*44,43,mid)};
  // pressed steel sides with ribs, seats and tailgate
  const sides=(h=20)=>{for(const s of[-1,1]){k.box('paint',1.8,h,L,s*43,45.5+h/2,mid);for(let i=0;i<8;i++)k.box('paint',2.2,h,3.4,s*44.6,45.5+h/2,B0+4+i*(L-8)/7);k.box('paint',3.4,2.4,L,s*43.4,46+h,mid);k.box('dark',.8,1,L-4,s*44.6,52,mid)}
   k.box('paint',86,h,1.8,0,45.5+h/2,B1);k.box('paint',86,h,1.8,0,45.5+h/2,B0);for(let i=0;i<6;i++)k.box('paint',3.4,h,2.2,-37.5+i*15,45.5+h/2,B0-1.6);k.box('paint',88,2.4,3.4,0,46+h,B0);for(const s of[-1,1]){k.box('steel',2,5,2,s*41,62,B0-2.6);k.pipe('steel',.4,[[s*44,63,B0-1],[s*46,56,B0-2],[s*42,50,B0-2.4]],10)}};
  if(kind==='canvas'){deck();sides();
   for(const s of[-1,1])for(let j=0;j<3;j++)k.box('wood',1.6,4.6,L-6,s*42,71+j*6.4,mid);for(const s of[-1,1]){k.box('wood',11,1.6,L-14,s*35,60,mid);for(let i=0;i<5;i++)k.bar('dark',.7,[s*31,45,B0+14+i*25],[s*31,60,B0+14+i*25])}
   // tarp sags between five bows and ripples along the hem
   const prof=(sag,f)=>{const p=[];for(let i=0;i<=22;i++){const u=i/22,a=PI*u,c=Math.cos(a),q=Math.sin(a),x=Math.sign(c)*Math.pow(Math.abs(c),.42)*(44.6-sag*.8),y=86+Math.pow(q,.62)*(33-sag*1.5)+Math.sin(f*.21+i)*.35;p.push([x,y])}return[[44.8+Math.sin(f*.5)*.8,67],...p,[-44.8-Math.sin(f*.5+1)*.8,67]]};const secs=[],n=32;for(let i=0;i<=n;i++){const f=B0-1+(L+2)*i/n,u=i/n*4%1;secs.push([f,prof(Math.sin(PI*u)*2.4,f)])}k.loft('canvas',secs,false);
   k.front('canvas',prof(1,0).map(p=>[p[0]*.985,p[1]-.8]),.8,B1);for(let i=0;i<=4;i++){const f=B0+1+(L-2)*i/4;k.pipe('dark',.9,prof(1.6,0).filter((_,j)=>j%2===0).map(p=>[p[0]*.97,p[1]-1.2,f]),50)}
   for(const s of[-1,1])for(let i=0;i<14;i++)k.bar('seat',.35,[s*45.3,68,B0+4+i*(L-8)/13],[s*45.4,60,B0+4+i*(L-8)/13+(i%2?3:-3)]);
   // rolled rear flap
   k.rod('canvas',4.2,78,0,112,B0-2,'x',14);for(const x of[-22,22])k.push('seat',new T.TorusGeometry(4.6,.6,5,14),x,112,B0-2,0,PI/2);for(const s of[-1,1])k.loft('canvas',[[B0-1,[[s*44,67],[s*44,100],[s*38,110]]],[B0-3,[[s*35,67],[s*36,100],[s*33,110]]]],false);
   k.box('wood',22,14,22,-14,52.6,-84);k.box('wood',18,12,20,14,51.6,-60,0,.3);jerry(k,8,45.6,-104);jerry(k,16,45.6,-104)}
  if(kind==='tank'){deck(false);
   // elliptical tank, straps, manholes, walkway, ladder and hose tubes
   const E=(s,n=36)=>Array.from({length:n},(_,i)=>{const a=-i/n*2*PI;return[Math.cos(a)*41*s,76+Math.sin(a)*28*s]}),F0=B0+5,F1=B1-3;k.loft('paint',[[F0-5,E(.55)],[F0-3,E(.82)],[F0,E(.97)],[F0+3,E(1)],[F1-3,E(1)],[F1,E(.97)],[F1+3,E(.82)],[F1+5,E(.55)]],true,true);
   for(const u of[.12,.38,.62,.88]){const f=F0+(F1-F0)*u,E2=s=>Array.from({length:37},(_,i)=>{const a=i/36*2*PI;return[Math.cos(a)*41*s,76+Math.sin(a)*28*s,f]});k.pipe('dark',1.1,E2(1.012),72);k.box('dark',62,8,5,0,49,f)}
   k.box('dark',22,1,L-26,0,105,mid);for(const s of[-1,1]){k.bar('steel',.7,[s*11,110,F0+12],[s*11,110,F1-12]);for(let i=0;i<4;i++)k.bar('steel',.6,[s*11,104,F0+12+i*(F1-F0-24)/3],[s*11,110,F0+12+i*(F1-F0-24)/3])}for(const f of[-86,-52,-18]){k.rod('steel',9,4,0,106,f,'y',20);k.rod('dark',7.6,1.4,0,108.6,f,'y',18);k.box('dark',12,1.4,1.6,0,110,f)}
   for(const s of[-1,1])k.bar('steel',.8,[30+s*5,43,B0-1.4],[26+s*4,97,B0+1]);for(let i=0;i<7;i++)k.bar('steel',.6,[24.6-i*.45,50+i*7,B0-1+i*.3],[35.2-i*.5,50+i*7,B0-1+i*.3]);
   k.box('paint',26,18,8,-14,56,B0-1);k.box('dark',22,14,.8,-14,56,B0-5.4);for(const x of[-20,-9]){k.rod('steel',2.4,4,x,53,B0-7,'f',12);k.push('red',new T.TorusGeometry(3,.55,5,14),x,60,B0-6.6)}
   for(const s of[-1,1]){k.rod('dark',4.6,L-20,s*39,51,mid,'f',14);k.rod('steel',4.8,2,s*39,51,B0+9,'f',14)}k.rod('red',3.4,16,41,51.5,16,'y',12)}
  if(kind==='cargo'){deck();sides(16);
   for(const s of[-1,1]){for(let i=0;i<6;i++)k.box('paint',2.4,26,3,s*42,74,B0+6+i*(L-12)/5);for(let j=0;j<3;j++)k.box('wood',1.6,5,L-4,s*42.6,67+j*8,mid)}
   const crate=(x,y,f,w,h,l,ry=0)=>{const c=Math.cos(ry),s=Math.sin(ry),P=(dx,df)=>[x+dx*c-df*s,f+dx*s+df*c];k.box('wood',w,h,l,x,y+h/2,f,0,ry);for(const q of[-1,1])for(const e of[-1,1]){const[a,b]=P(q*(w/2-1),e*(l/2-1));k.box('seat',3,h+1,3,a,y+h/2,b,0,ry)}for(const e of[-1,1])for(const t of[2,h-2]){const[a,b]=P(0,e*l/2);k.box('seat',w,2.6,1.4,a,y+t,b,0,ry);const[m,n]=P(e*w/2,0);k.box('seat',1.4,2.6,l,m,y+t,n,0,ry)}};
   crate(-21,45.6,-6,34,27,32);crate(20,45.6,-7,36,30,30);crate(-20,72.6,-6,28,18,26,.12);crate(-20,45.6,-44,36,32,34);crate(22,45.6,-42,32,24,32,-.05);crate(21,69.6,-42,30,16,28,.08);crate(20,45.6,-92,34,22,30,.06);
   for(const[x,f]of[[-27,-78],[-10,-80],[-26,-98],[-9,-99]]){k.rod('paint',8,24,x,58,f,'y',18);for(const y of[50,58,66])k.push('dark',new T.TorusGeometry(8.1,.5,5,18),x,y,f,PI/2);k.rod('steel',1.4,1,x+3,70.4,f,'y',8)}
   for(const f of[-6,-43]){k.pipe('seat',.9,[[-43,62,f],[-38,79,f],[-33,f===-6?92:79,f],[-4,f===-6?92:79,f],[4,f===-6?77:87,f],[36,f===-6?77:87,f],[40,74,f],[43,62,f]],50)}jerry(k,0,45.6,-108);jerry(k,-7,45.6,-108)}
  if(kind==='radar'){deck(false);
   // signals shelter: ribbed box, door, steps, cooling unit, vents, cable reels
   const s0=B0+2,s1=-48,sm=(s0+s1)/2,sl=s1-s0;k.box('paint',82,52,sl,0,72,sm);for(const s of[-1,1]){for(let i=0;i<6;i++)k.box('paint',1.4,50,2.4,s*41.4,72,s0+3+i*(sl-6)/5);for(const y of[47.5,97])k.box('dark',1.6,2,sl+1,s*41.4,y,sm)}k.box('paint',86,2.4,sl+4,0,99,sm);for(let i=0;i<4;i++)k.box('dark',80,1,1.6,0,100.6,s0+10+i*15);
   k.box('dark',28,44,1,-14,69,s0-.4);k.box('paint',25.6,41.6,1.4,-14,69,s0-1);k.box('glass',10,8,.6,-14,81,s0-1.9);k.bar('steel',.7,[-4,66,s0-2.4],[-4,74,s0-2.4]);k.box('dark',22,18,9,23,84,s0-4);for(let i=0;i<6;i++)k.box('steel',19,.9,.8,23,77+i*2.8,s0-8.8);k.push('steel',new T.TorusGeometry(6,.6,5,18),23,58,s0-1);for(let i=0;i<3;i++)k.box('dark',22,1.4,6,-14,41-i*9,s0-3-i*2);for(const q of[-1,1])k.bar('dark',.7,[-14+q*10,44,s0-1],[-14+q*10,22,s0-8]);
   for(const s of[-1,1]){k.box('dark',1,12,20,s*41.6,84,-62);for(let i=0;i<4;i++)k.box('steel',1,1,18,s*42.2,80+i*2.8,-62)}
   // generator, cable drum, mast base
   k.box('paint',34,26,24,-22,59,-30);for(let i=0;i<6;i++)k.box('dark',26,1.3,.8,-22,51+i*3.4,-17.8);k.rod('rust',1.8,16,-32,78,-34,'y',10);k.push('dark',new T.CylinderGeometry(12,12,2,20),16,58,-34,0,0,PI/2);k.push('dark',new T.CylinderGeometry(12,12,2,20),30,58,-34,0,0,PI/2);k.rod('rubber',9,12,23,58,-34,'x',18);k.pipe('rubber',.8,[[23,66,-30],[10,50,-26],[4,48,-10],[0,56,-2]],24);
   k.rod('dark',14,5,0,48,-4,'y',22);k.rod('paint',8,32,0,66,-4,'y',18,6);k.rod('steel',5,34,0,96,-4,'y',16);for(let i=0;i<4;i++){const a=i*PI/2+.78;k.bar('dark',1.1,[Math.cos(a)*22,46,-4+Math.sin(a)*13],[0,76,-4])}
   for(const s of[-1,1]){k.rod('dark',2.6,34,s*41,31,-20,'y',10);k.box('dark',12,1.6,12,s*41,14,-20)}}
  const g=k.done(30,90),D=(w,h,txt,x,y,f,ry,col)=>{const t=stencil(txt,w,h,col);t.position.set(x,y,-f);t.rotation.y=ry;g.add(t)};
  for(const s of[-1,1]){eitri(17,g,s*39.7,57,-49,s*PI/2);if(kind==='canvas')eitri(24,g,s*46.2,86,52,s*PI/2);if(kind==='tank'){eitri(26,g,s*41.9,78,52,s*PI/2);D(40,10,'INFLAMÁVEL',s*42.2,74,-88,s*PI/2,'#e9c22c')}if(kind==='cargo')eitri(13,g,s*45.9,54,52,s*PI/2);if(kind==='radar'){eitri(26,g,s*42.6,72,86,s*PI/2)}}
  D(24,6,{canvas:'CS-114',tank:'CS-208',cargo:'CS-131',radar:'CS-302'}[kind],0,32,120.2,PI);D(20,5.4,'CALINDRA',-30,32,120.2,PI);
  if(kind==='radar'){// the dish turns on its own
   const q=kit();q.rod('dark',7,8,0,4,0,'y',16);q.box('dark',10,16,12,0,14,0);const rib=(x,y)=>[x,30+y,8-(x*x)/170-(y*y)/80];const n=14,sec=[];for(let i=0;i<=n;i++){const x=-50+100*i/n,h=22*Math.sqrt(Math.max(.18,1-(x/54)**2));q.pipe('steel',.5,[-1,-.5,0,.5,1].map(v=>{const p=rib(x,v*h);return[p[0],p[1],-p[2]+8]}),10)}
   for(let j=-4;j<=4;j++){const y=j*5.2,w=50*Math.sqrt(Math.max(.12,1-(y/23.5)**2));q.pipe('steel',.45,Array.from({length:9},(_,i)=>{const p=rib(-w+2*w*i/8,y);return[p[0],p[1],-p[2]+8]}),26)}for(const s of[-1,1]){q.bar('dark',1.2,[s*4,20,0],[s*22,30,3]);q.bar('dark',.8,[s*30,18,6],[0,28,30])}q.box('paint',7,9,7,0,29,31);q.bar('dark',1,[0,14,4],[0,26,29]);const d=q.done(.01,1);d.position.set(0,112,4);g.add(d);g.userData.dish=d}
  return g};
 const cache={},copy=(n,f)=>{const s=cache[n]||(cache[n]=f()),g=s.clone(true);if(s.userData.dish){g.userData={dish:g.children[s.children.indexOf(s.userData.dish)]};dishes.push(g.userData.dish)}g.scale.setScalar(VS);return g},dishes=[],VS=1.15;
 // the old jeep pointed at +x and the trucks at -z: both are kept, so the placements stay the same
 return{dishes,VS,truck:(kind='canvas')=>copy(kind,()=>truckBuild(kind)),jeep:()=>{const w=new T.Group(),g=copy('jeep',jeepBuild);g.rotation.y=-PI/2;w.add(g);return w}}})();
const truck=VEH.truck,jeep=VEH.jeep;
