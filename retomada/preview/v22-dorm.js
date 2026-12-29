// both dormitories, left in a hurry. The equipment lies here, so everybody passes by at the start of a round
const dorm={g:new T.Group(),lamps:[]};S.add(dorm.g);
{const DM=DormModels(T),bake=new Map(),mw=new T.Matrix4();
 // every mesh of both rooms goes into one instanced mesh per shape and material
 const put=(g,x,z,ry,k,hx,hz,h)=>{x*=k;z*=k;g.position.set(x,0,z);g.rotation.y=ry+(k>0?0:PI);g.updateMatrixWorld(true);g.traverse(o=>{if(!o.isMesh)return;const id=o.geometry.uuid+o.material.uuid;if(!bake.has(id))bake.set(id,[o.geometry,o.material,[]]);bake.get(id)[2].push(o.matrixWorld.clone())});if(h)solids.push({a:x-hx,b:0,c:z-hz,d:x+hx,e:h,f:z+hz,done:1})};
 both(k=>{put(DM.mapTable(),-1769,-1130,PI/2,k,21,41,33);put(DM.noticeBoard(),-1790,-1130,PI/2,k);put(DM.footlocker(),-1691,-1240,0,k,18,10,15);put(DM.footlocker(),-1565,-1240,.16,k,18,11,15);put(DM.washstand(),-1178,-985,-PI/2,k,14,31,36);put(DM.cardTable(),-1335,-965,PI+.2,k,22,22,28);put(DM.kitPile(),-1326,-1366,0,k,22,14,13);
  for(const x of[-1752,-1652]){const b=RM.bunkBed();b.position.set(x*k,0,-944*k);b.rotation.y=k>0?PI:0;dorm.g.add(b);solids.push({a:x*k-32,b:22,c:-944*k-45,d:x*k+32,e:30,f:-944*k+45,done:1},{a:x*k-32,b:68,c:-944*k-45,d:x*k+32,e:76,f:-944*k+45,done:1})}
  put(DM.footlocker(),-1752,-1012,PI-.1,k,18,10,15);dorm.lamps.push(lamp('#ffc875',.9,230,-1752*k,52,-1105*k))});
 for(const[g,m,l]of bake.values()){const q=new T.InstancedMesh(g,m,l.length);l.forEach((x,i)=>q.setMatrixAt(i,x));q.frustumCulled=false;dorm.g.add(q)}}
