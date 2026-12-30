import { THREE, taper, osc, mix, bump, type Builder, type Pose } from './rig.ts';

export const name = 'Worm';

export function build(b: Builder): void {
  const skin=0x592551, band=0x30223f, steel=0x76628c, dark=0x100e20;
  const pulse=0x67ffef, gold=0xffbd48, ivory=0xfff6d8;
  const points=[[11,17,10],[5,22,2],[-9,23,-3],[-19,16,-3],[-17,7,0],
    [-4,1,3],[13,-3,5],[20,-11,3],[16,-21,0],[5,-25,0],[-12,-25,2]];
  b.chain('spine',points,20);
  b.bone('head',points[0],'spine0');
  b.bone('mouth',[12,14,17],'head');
  b.bone('teeth',[12,14,22],'mouth');
  const spine=taper(points,6,3,50,10);
  b.along('spine',null,()=>b.add(spine,skin));
  const path=spine.parameters.path;
  for (let i=1;i<=19;i++) {
    const u=i/20, r=7.6-3.8*u;
    const align=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),path.getTangentAt(u));
    const {x,y,z}=path.getPointAt(u);
    const shell=new THREE.SphereGeometry(1,10,7).scale(r,r,4.4).applyQuaternion(align);
    b.along('spine',u,() => {
      b.add(shell,i%3 ? skin : band,{x,y,z});
      b.add(new THREE.TorusGeometry(r,0.55,5,12).applyQuaternion(align),i%3 ? pulse : steel,{x,y,z});
    });
  }

  // A lamprey sucker with an inner row of inward-pointing ceramic teeth.
  b.on('head',() => {
    b.add(new THREE.SphereGeometry(10,16,10),band,{x:12,y:16,z:11,sy:0.95});
  });
  b.on('mouth',() => {
    b.add(new THREE.CylinderGeometry(8.5,8,4,18),steel,{x:12,y:14,z:19,rx:Math.PI/2});
    b.add(new THREE.CircleGeometry(7.8,20),dark,{x:12,y:14,z:21.1});
    for (const [r,t,z,color] of [[8,1.25,21,band],[7,0.55,22,pulse],[3,0.45,21.3,skin]]) {
      b.add(new THREE.TorusGeometry(r,t,6,20),color,{x:12,y:14,z});
    }
    b.on('teeth',() => {
      for (let i=0;i<14;i++) {
        const a=i*Math.PI/7;
        b.add(new THREE.ConeGeometry(0.82,i%2 ? 2.1 : 3.2,5),ivory,
          {x:12+5.7*Math.sin(a),y:14-5.7*Math.cos(a),z:22,rz:a});
      }
    });
  });
  for (const s of [-1,1]) {
    const x=12+s*5.3;
    b.on(b.bone('eye'+s,[12+s*4,20,12],'head'),() => {
      b.add(taper([[12+s*4,20,12],[x,24,15],[x,26,18]],2.8,2,6,7),skin);
      for (const [r,z,c] of [[4,18,band],[3.15,19.6,gold],[1.65,21.5,dark],[0.6,23,ivory]]) {
        b.add(new THREE.SphereGeometry(r,10,6),c,{x:x-(r<1 ? 0.6 : 0),y:r<1 ? 26.8 : 26,z});
      }
    });
  }

  // Eight contacts, strain relief and the raised spring clip of an Ethernet plug.
  b.along('spine',1,() => {
    for (let i=0;i<4;i++) b.box(1.6,7+i,7,band,{x:-10-i*2,y:-25,z:2});
    b.box(12,12,9,steel,{x:-22,y:-25,z:2});
    b.box(8,10,1,dark,{x:-24.3,y:-25,z:6.6});
    for (let i=0;i<8;i++) b.box(6.5,0.75,0.6,gold,{x:-25,y:-29.2+i*1.2,z:7.3});
    b.box(4,2,4,band,{x:-25,y:-18.5,z:2});
    b.box(13,1.3,4,steel,{x:-20,y:-16.5,z:2,rz:0.26});
    b.box(2,3,4,pulse,{x:-15,y:-16,z:2});
  });
}

export function animate(pose: Pose, t: number, hot: number): void {
  const strike=hot*(bump(t,1.5,1.25)+bump(t,4.6,1.05));
  const sway=mix(2.4*osc(t,1),1.6*osc(t,3),hot);
  const reach=1.5*osc(t,2)+6*strike;
  // Apply differences along the hierarchy so the thrust fades into the first bend.
  let previous=1;
  for (let i=0;i<20;i++) {
    const name='spine'+i, phase=-i/8;
    const swell=1+mix(0.09*osc(t,2,phase),0.08*osc(t,4,phase),hot);
    pose.size(name,swell/previous);
    previous=swell;
    const weight=i===0 ? 1 : i<=6 ? -1/6 : 0;
    pose.move(name,weight*sway,-weight*strike,weight*reach);
  }
  const flick=bump(t,2.3,0.8)-bump(t,2.85,0.7);
  pose.turn('spine19',0,0.24*osc(t,2)+0.32*flick+hot*0.22*osc(t,6),0.12*osc(t,3));
  pose.turn('head',0.09*osc(t,2,0.2),mix(0.24,0.09,hot)*osc(t,1,0.2),0.08*osc(t,2));
  const gape=mix(0.9+0.1*osc(t,2),1.02+0.23*strike,hot);
  pose.size('mouth',gape,gape,1);
  pose.turn('teeth',0,0,0.65*osc(t,1)+hot*1.3*osc(t,3));
  for (const s of [-1,1]) {
    // The left eye blinks a beat before the right one, so the pair never shuts in step.
    const lid=s>0 ? 0.12 : 0;
    const blink=Math.min(1,bump(t,3.1+lid,0.36)+bump(t,5.4+lid,0.36));
    pose.size('eye'+s,1-0.9*blink);
    pose.turn('eye'+s,0.12*osc(t,2,s*0.1),0,-s*(0.16+0.17*osc(t,2,s*0.08)+0.25*strike));
  }
}
