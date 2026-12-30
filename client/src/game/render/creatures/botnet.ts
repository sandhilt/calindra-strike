import { THREE, taper, osc, mix, bump, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Botnet';

const NODES = [[-26, 10, 4], [-3, 26, -2], [25, 13, 1], [20, -20, 5], [-18, -23, 2]];
// Unit axis (tx, ty) that swings each node inward in XY and forward toward the glass (+z).
const THRUST = NODES.map(([x, y]) => {
  const r = Math.hypot(x, y);
  return [y / r, -x / r];
});
const SAT_BLINK = [0.65, 1.85, 4.65, 1.25, 5.25];

export function build(b: Builder): void {
  const skin=0x492550, casing=0x25223e, rim=0x84669e, ink=0x0e0c1c;
  const signal=0x4eb094, iris=0xac625a, glint=0xfff9c8;
  const oval=(color: THREE.ColorRepresentation,x: number,y: number,z: number,sx: number,sy: number,sz: number) =>
    b.add(new THREE.SphereGeometry(1,9,6),color,{x,y,z,sx,sy,sz});

  b.bone('mother',[0,0,3]);
  b.bone('mEye',[0,0,15],'mother');
  b.bone('mPupil',[0,0,15],'mEye');

  // Each satellite has a soft cranium, a hard socket and a pupil looking inwards.
  // Cables stay rooted inside the mother's dome so her breathing scale does not balloon them.
  for (let k=0;k<NODES.length;k++) {
    const [x,y,z]=NODES[k];
    const pts=[[0,0,-4],[x*0.44-y*0.29,y*0.44+x*0.29,-8],
      [x*0.74-y*0.22,y*0.74+x*0.22,-4],[x,y,z]];
    b.chain('w'+k,pts,5);
    b.bone('sat'+k,[x,y,z],'w'+k+'4');
    b.bone('eye'+k,[x,y,z+5],'sat'+k);
    const wire=taper(pts,1.8,0.95,15,6);
    b.along('w'+k,null,() => b.add(wire,casing));
    for (const u of [0.52,0.68,0.79]) {
      const p=wire.parameters.path.getPointAt(u);
      b.along('w'+k,u,() => b.add(new THREE.IcosahedronGeometry(1.55),signal,{x:p.x,y:p.y,z:p.z}));
    }
    b.on('sat'+k,() => {
      oval(skin,x,y,z,6.8,6.6,6);
      oval(casing,x,y-1,z+2,6.6,5.8,5);
      b.add(new THREE.TorusGeometry(4.2,0.8,5,12),rim,{x,y,z:z+5});
      for (const s of [-1,1]) {
        b.cylinder(1.8,1.8,2.5,7,rim,{x:x+s*6,y:y-1,z:z+1,rz:Math.PI/2});
        b.add(taper([[x+s*2,y-5,z],[x+s*3,y-7,z+1],[x+s*1.5,y-8,z+3]],1,0.05,5,5),skin);
      }
    });
    b.on('eye'+k,() => {
      oval(signal,x,y,z+5,3.9,3.9,2.3);
      oval(ink,x-x/24,y-y/24,z+7,1.8,2.2,1);
      oval(glint,x-x/24-0.5,y-y/24+0.8,z+7.9,0.6,0.6,0.4);
    });
  }

  // The brood queen wears a five-port crown. Each port feeds one of the cables.
  const dome=[[0,-12],[6,-11],[11,-5],[14,3],[13,8],[9,12],[4,13],[0,13.5]];
  b.on('mother',() => {
    b.add(new THREE.LatheGeometry(dome.map((p) => new THREE.Vector2(p[0], p[1])),18),skin,{z:3});
    oval(casing,0,0,8,13,11,9);
    for (let i=-2;i<=2;i++) {
      const x=i*4.6,y=12-i*i,j=i+2;
      b.cylinder(1.9,2.2,4,8,rim,{x,y,z:7,rz:-i*0.24});
      b.on(b.bone('p'+j,[x+i*0.42,y+1.8,7],'mother'),() =>
        oval(signal,x+i*0.42,y+1.8,7,1.35,1.35,1.35));
      const tPts=[[x*0.86,-6,7],[x,-12+Math.abs(i),9],
        [x*0.82,-16+i*i,12],[x*0.65,-17+i*i,15]];
      b.chain('t'+j,tPts,2,'mother');
      b.along('t'+j,null,() => b.add(taper(tPts,1.85,0.1,9,6),skin));
    }
    for (const s of [-1,1]) {
      for (let i=0;i<3;i++) b.box(1,1.1+i,1.3,signal,{x:s*(9.5+i*1.25),y:-3+i*1.9,z:14-i});
    }
  });
  b.on('mEye',() => {
    b.add(new THREE.TorusGeometry(8.2,1.2,6,20),rim,{z:15});
    oval(iris,0,0,15,7.7,7.7,5);
  });
  b.on('mPupil',() => {
    oval(ink,0,0,19,3.5,6,2);
    oval(glint,-1.4,2.4,20.7,1.4,1.4,0.7);
  });
}

export function animate(pose: Pose, t: number, hot: number): void {
  // Smooth flat-top obedience window in calm where all five heads lock onto the viewer together.
  const ob=bump(t,3.2,2.0);
  const obey=ob*(2-ob);
  const lock=mix(obey,1,hot);
  const strike=bump(t,1.5,1.2)+bump(t,4.4,1.1);

  // Mother head breathes, sways and lunges forward toward the glass when agitated.
  const breath=1+mix(0.035*osc(t,2),0.045*osc(t,4)+0.04*strike,hot);
  pose.size('mother',breath,1/Math.sqrt(breath),breath);
  pose.move('mother',
    mix(0.4*osc(t,1,0.25),0.3*osc(t,4),hot),
    mix(0.8*osc(t,1),0.5*osc(t,2),hot),
    mix(0.5*obey,0.8+2.6*strike,hot));
  pose.turn('mother',
    mix(0.06*osc(t,1,0.25),0.05*osc(t,3)-0.06*strike,hot),
    mix(0.14*osc(t,1),0.05*osc(t,2),hot)*(1-0.75*lock),
    mix(0.05*osc(t,1,0.5),0.05*osc(t,4),hot));

  // Mother eye blinks slowly in calm, widens and glares unblinking when agitated.
  const mBlink=(bump(t,1.1,0.36)+bump(t,5.3,0.36))*(1-0.7*hot);
  const mWide=1+0.05*obey*(1-hot)+0.14*hot+0.08*hot*strike;
  pose.size('mEye',mWide,mWide*(1-0.88*mBlink),1+0.1*hot);
  pose.turn('mPupil',
    0.16*osc(t,1,0.3)*(1-lock),
    0.24*osc(t,1,0.1)*(1-lock),0);
  pose.size('mPupil',
    1+0.06*osc(t,2)+0.42*hot+0.15*hot*strike,
    1+0.04*osc(t,2)+0.08*hot,1);

  // Crown ports pulse like packets in calm and flash in sync when obeying or agitated.
  for (let j=0;j<5;j++) {
    const pScale=1+mix(0.22*osc(t,2,-j*0.18)+0.32*obey,0.24*osc(t,6)+0.35*strike,hot);
    pose.size('p'+j,pScale);
    const ph=j*0.19;
    pose.wave('t'+j,(_,f) => [
      mix(0.14*osc(t,1,ph-f*0.15),0.22*osc(t,4,ph-f*0.2)-0.25*strike,hot),
      0,
      mix(0.1*osc(t,2,ph+0.2-f*0.15),0.16*osc(t,5,ph-f*0.2),hot),
    ]);
  }

  // Five cables drift like balloons in calm, then whip and thrust their heads at the glass in sync.
  for (let k=0;k<5;k++) {
    const [x,y]=NODES[k], [tx,ty]=THRUST[k], ph=k*0.21;
    const thrustPerBone=mix(0.025*obey,0.045+0.052*strike,hot);
    let sx=0, sy=0, sz=0;
    pose.wave('w'+k,(i,f) => {
      const gain=0.55+0.55*f;
      const rx=thrustPerBone*tx
        +mix(0.022*osc(t,2,ph+0.3-i*0.16),0.04*gain*osc(t,4,ph-i*0.2),hot);
      const ry=thrustPerBone*ty
        +mix(0.022*osc(t,1,ph+0.25-i*0.15),0.04*gain*osc(t,3,ph+0.2-i*0.2),hot);
      const rz=mix(0.03*gain*osc(t,1,ph-i*0.15),0.052*gain*osc(t,5,ph-i*0.22),hot);
      sx+=rx; sy+=ry; sz+=rz;
      return [rx,ry,rz];
    });

    // Independent wandering gaze in calm; counter-rotates to stare straight at the viewer on lock.
    const free=1-lock;
    const wx=0.22*osc(t,1,k*0.23+0.1)+0.09*osc(t,2,k*0.37);
    const wy=0.36*osc(t,1,k*0.19+0.4)+0.13*osc(t,2,k*0.31);
    const wz=0.18*osc(t,1,k*0.29);
    pose.turn('sat'+k,
      -sx*lock+wx*free-lock*(y/115),
      -sy*lock+wy*free+lock*(x/115),
      -sz*lock+wz*free);
    const pulse=1+0.05*hot*strike;
    pose.size('sat'+k,pulse);

    const sBlink=bump(t,SAT_BLINK[k],0.34)*(1-0.85*hot);
    const eWide=1+0.06*obey*(1-hot)+0.1*hot+0.07*hot*strike;
    pose.size('eye'+k,eWide,eWide*(1-0.9*sBlink),1);
  }
}
