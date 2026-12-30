import { THREE, taper, osc, mix, bump, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Kernel';

const husk=0x201c35, plate=0x493956, bevel=0xb17754, seed=0xa13959;
const pupil=0x100d22, fire=0xffcd55, spark=0xfff7c2;

// The front ring has eight petals, the back ring seven, each at its own angle round the core.
const frontAngle=(i: number)=>(i+0.5)*Math.PI/4;
const backAngle=(i: number)=>i*2*Math.PI/7;
// Each petal turns on a joint at its foot, on a ring of radius r at height y.
const footAt=(a: number,r: number,y: number): Point=>[Math.sin(a)*r,y,Math.cos(a)*r];

// Closed, keeled petals. Each station gives height, distance from the axis and half-width.
type Station = readonly [y: number, r: number, w: number];

function petal(b: Builder, angle: number, stations: readonly Station[], color: THREE.ColorRepresentation): void {
  const s=Math.sin(angle), c=Math.cos(angle);
  const point=(x: number,y: number,r: number): number[]=>[s*r+c*x,y,c*r-s*x];
  const positions: number[] = [], indices: number[] = [], ridge: number[][] = [];
  for (const [y,r,w] of stations) {
    const k=positions.length/3;
    const thickness=0.32*w;
    positions.push(...point(-w,y,r),...point(0,y,r+thickness),
      ...point(w,y,r),...point(0,y,r-thickness));
    ridge.push(point(0,y,r+thickness));
    if (!k) continue;
    for (let j=0;j<4;j++) {
      const a=k+j, d=k+(j+1)%4;
      indices.push(a-4,d-4,a,a,d-4,d);
    }
  }
  const last=positions.length/3-4;
  indices.push(0,1,2,0,2,3,last,last+2,last+1,last,last+3,last+2);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  b.add(geo,color);
  b.add(taper(ridge,0.85,0.24,14,5),bevel);
  const [x,y,z]=ridge[3];
  b.add(new THREE.OctahedronGeometry(1.6,1),fire,{x,y,z,sy:1.55});
}

// Tilts a petal about its own tangent by theta radians; positive opens it outward.
// Pose.turn takes XYZ Euler angles, so this is Ry(a)·Rx(theta)·Ry(-a) written out.
function tiltPetal(pose: Pose, name: string, a: number, theta: number) {
  const sa=Math.sin(a), ca=Math.cos(a), s=Math.sin(theta), c=Math.cos(theta);
  pose.turn(name, Math.atan2(s*ca, sa*sa+ca*ca*c), Math.asin(sa*ca*(c-1)), Math.atan2(-sa*s, ca*ca+sa*sa*c));
}

export function build(b: Builder): void {
  const oval=(color: THREE.ColorRepresentation,x: number,y: number,z: number,sx: number,sy: number,sz: number)=>
    b.add(new THREE.SphereGeometry(1,14,8),color,{x,y,z,sx,sy,sz});

  for (let i=0;i<8;i++) {
    const a=frontAngle(i), h=13-16*Math.cos(a);
    b.on(b.bone('front'+i,footAt(a,3,-24)),()=>petal(b,a,[[-24,3,1],[-17,10,4],[-9,15,6.3],[-6+h*0.43,18,6],
      [-3+h*0.75,19,4],[h,17,0.15]],husk));
  }
  for (let i=0;i<7;i++) {
    const a=backAngle(i), h=-2-12*Math.cos(a);
    b.on(b.bone('back'+i,footAt(a,2,-26)),()=>petal(b,a,[[-26,2,0.8],[-22,10,4.6],[-19,18,8],[-18+(h+14)*0.42,24,8.8],
      [-16+(h+14)*0.76,29,5],[h,32,0.2]],plate));
  }
  // Root socket and loose golden filaments.
  for (const [y,r,c] of [[-23,8,husk],[-25,6,bevel],[-27,5,husk]]) {
    b.cylinder(r,r-1,2.2,12,c,{y});
  }
  for (let i=-2;i<=2;i++) {
    b.add(taper([[i*1.6,-27,0],[i*2,-30,1],[i*3-1,-33+i*i,3],[i*4,-35+i*i,5]],0.95,0.1,8,5),bevel);
  }

  b.bone('core',[0,0,0]);
  b.on('core',()=>{
    const core=[[0,-15],[8,-10],[12,-3],[13,5],[11,12],[7,16],[3,19],[0,23]];
    b.add(new THREE.LatheGeometry(core.map(p=>new THREE.Vector2(p[0],p[1])),20),seed,{z:2});
    b.add(taper([[0,16,2],[1,22,3],[6,26,2],[5,31,0]],3.4,0.08,12,8),fire);
    b.add(taper([[0,17,2],[-4,22,3],[-7,24,1]],2.4,0.06,9,7),seed);
    for (const s of [-1,1]) {
      b.add(taper([[s*2,16,8],[s*6,13,9],[s*10,9,10],[s*11,3,9]],0.64,0.28,10,5),fire);
      oval(spark,s*2,16,8,0.9,0.9,0.9);
    }
    for (let i=-2;i<=2;i++) oval(fire,i*2.25,-5+0.3*i*i,14,0.56,0.9,0.55);
  });
  // The eye sits in the core; its pupil is a child so it follows the gaze.
  b.bone('eye',[0,5,14],'core');
  b.bone('pupil',[0,5,18],'eye');
  b.on('eye',()=>{
    oval(husk,0,5,12,10,9,5);
    oval(fire,0,5,14,8.6,7.7,5);
  });
  b.on('pupil',()=>{
    oval(pupil,0,5,18,2.7,6.4,2.3);
    oval(spark,-1.3,7.5,20,1.3,1.3,0.75);
  });
}

export function animate(pose: Pose, t: number, hot: number): void {
  // The core breathes slowly when calm and double-beats when agitated.
  pose.size('core',1+mix(0.025*osc(t,1),0.05*osc(t,2),hot));

  // Front ring: calm, each petal opens a beat after its neighbour, so the wave runs round the core.
  // Agitated: it slams shut to a slit, then bursts open.
  for (let i=0;i<8;i++) {
    const calm=0.13*osc(t,1,-i/8);
    const fury=-0.3*bump(t,1+0.04*i,0.9)+0.3*bump(t,2.4+0.04*i,1.1)+0.12*osc(t,3,-i/8);
    tiltPetal(pose,'front'+i,frontAngle(i),mix(calm,fury,hot));
  }
  // Back ring: half a cycle behind the front ring when calm, so one ring opens while the other closes.
  for (let i=0;i<7;i++) {
    const calm=0.09*osc(t,1,0.5-i/7);
    const fury=-0.2*bump(t,1.2+0.05*i,0.9)+0.12*bump(t,2.6+0.05*i,1.1)+0.08*osc(t,3,-i/7);
    tiltPetal(pose,'back'+i,backAngle(i),mix(calm,fury,hot));
  }

  // Calm: the eye scans side to side and blinks twice a loop. Agitated: it stares at the glass and bulges on the burst.
  const blink=(1-hot)*Math.min(1,bump(t,2.6,0.32)+bump(t,5.1,0.32));
  pose.turn('eye',0.1*osc(t,2,0.25),mix(0.22*osc(t,1,0.25),0.05*osc(t,3),hot),0);
  const bulge=1+0.22*hot*bump(t,2.4,1.2);
  pose.size('eye',bulge,bulge*(1-0.9*blink),bulge);
}
