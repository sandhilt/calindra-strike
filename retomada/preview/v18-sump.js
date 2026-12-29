// flooded stretches of the mine: the floor dips, the rock comes down below the water line and the only way is a dive
for(const[i,q]of SUMP.entries()){const long=q[2]-q[0]>300,lv=long?-850:-863,a=q[0]*K,c=q[1]*K,d=q[2]*K,f=q[3]*K,mx=(a+d)/2,mz=(c+f)/2,k=i<2?1:-1;pools.push({a,c,d,f,y0:-972,max:0,fix:lv,y:lv,m:new T.Object3D()});
 if(!long){const m=add(new T.PlaneGeometry(d-a,f-c),waters[0].m.material,mx,lv,mz);m.rotation.x=-PI/2;waters.push({m,y:lv,a:.8})}
 // a guide rope with small lights, so a diver knows the way
 const n=long?9:4,pt=[];for(let j=0;j<=n;j++){const x=a+(d-a)*(.1+.8*j/n),e=j===0||j===n,y=e?lv+16:-938+Math.sin(j*2)*5;pt.push(new T.Vector3(x,y,c+13));add(new T.SphereGeometry(2.4,10,8),lit('#7dffe0'),x,y,c+13)}add(new T.TubeGeometry(new T.CatmullRomCurve3(pt),40,.8,5),std('#c9762b',{roughness:.9}),0,0,0);
 for(let j=0;j<(long?3:1);j++)lamp('#2fb7c4',1.05,430,a+(d-a)*(long?.25+j*.25:.5),-925,mz);
 for(let j=0;j<(long?14:5);j++){const o=add(new T.DodecahedronGeometry(6+j%4*4,0),std('#3f4a47',{roughness:.6,flatShading:true}),a+(d-a)*(.24+.52*((j*.618)%1)),-968,j%2?c+9:f-9);o.rotation.set(j,j*2,0)}
 placed=1;const face=k>0?0:PI,wz=k>0?c+2:f-2;for(const e of long?[-1,1]:[-k])sign('stop','TRECHO ALAGADO','Prenda a respiração',mx+e*((d-a)/2+46),-782,wz,face,64);placed=K}
