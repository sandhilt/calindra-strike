import { THREE, taper, osc, mix, bump, type Builder, type Pose } from './rig.ts';

export const name = 'Trojan';

export function build(b: Builder): void {
  const hide = 0x361d2e, fin = 0x8d3d47, iron = 0x221c2d, brass = 0x926440;
  const ink = 0x100d1c, light = 0x867d55, pearl = 0xd6d3c1;
  const oval = (color: THREE.ColorRepresentation, x: number, y: number, z: number, sx: number, sy: number, sz: number, rz: number = 0): void =>
    b.add(new THREE.SphereGeometry(1,12,7),color,{x,y,z,sx,sy,sz,rz});

  // The tail coils in the viewing plane, with the tip curling towards the glass.
  const points = [[3,-9,0],[9,-17,-2],[8,-26,0],[-1,-31,3],
    [-10,-28,5],[-12,-21,6],[-7,-17,7],[-2,-20,8],[-4,-24,9],[-7,-23,10]];
  b.bone('body', [1,-2,1]);
  b.bone('head', [4,17,0], 'body');
  b.bone('eye', [-7,20,9.5], 'head');
  b.bone('gaze', [-7,20,9.5], 'eye');
  b.bone('door', [5.4,-2,12.45], 'body');
  b.chain('tail', points, 14, 'body');
  const tail = taper(points,5,0.45,40,10);
  b.along('tail', null, () => b.add(tail,hide));
  const path = tail.parameters.path;
  for (let i=1; i<=11; i++) {
    const u=i/13, r=5-4.55*u;
    const ring=new THREE.TorusGeometry(r,0.19*r,5,10);
    ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),path.getTangentAt(u)));
    const {x,y,z}=path.getPointAt(u);
    b.along('tail', u, () => b.add(ring,i%3 ? brass : light,{x,y,z}));
  }

  b.on('body', () => {
    b.add(taper([[2,-6,0],[8,6,-2],[7,15,-2],[-3,20,1]],7,5.6,16,10),hide);
    oval(hide,1,-2,1,11,13,9,-0.12);
    // Scalloped dorsal fan and overlapping riveted barding.
    for (let i=0; i<5; i++) {
      const y=13-i*4.4, x=[7,8,8,7,6][i];
      b.bone('fan'+i, [x,y,-3], 'body');
      b.on('fan'+i, () => b.add(taper([[x,y,-3],[x+8,y+2,-4],[x+16-i,y+7-i,-6]],3.8,0.1,7,6),fin));
      oval(i%2 ? iron : brass,x,y,0,7,4.5,7,-0.32);
      oval(light,x+2,y-0.6,6.7,0.8,0.8,0.5);
    }
    for (const [y,r] of [[4,10],[-2,11],[-8,10]]) {
      b.cylinder(r-1,r+0.6,5.6,12,iron,{x:1,y,z:1,sz:0.91});
      b.cylinder(r+0.55,r+0.8,0.9,12,brass,{x:1,y:y-2.65,z:1,sz:0.91});
    }
    // A hinged inspection door, with two stowaways behind the lip.
    b.box(13,10,4,brass,{x:-1,y:-2,z:10});
    b.box(11.4,8.4,1,ink,{x:-1,y:-2,z:11.8});
    for (const [i,[x,y]] of [[-3.6,-1],[1.5,-3.4]].entries()) {
      b.bone('pair'+i, [x,y,12.4], 'body');
      b.on('pair'+i, () => {
        for (const s of [-1,1]) oval(light,x+s*1.05,y,12.4,0.73,1.05,0.4);
      });
    }
    b.cylinder(0.8,0.8,9,8,iron,{x:5.4,y:-2,z:12});
  });
  b.on('door', () => {
    b.box(11.5,9,1,brass,{x:8.27,y:-2,z:17,ry:-1.05});
    for (const y of [-4,-2,0]) b.box(6,0.85,0.5,iron,{x:7.8,y,z:17.3,ry:-1.05});
  });

  b.on('head', () => {
    oval(hide,-4,19,2,10,8.5,8,0.15);
    oval(iron,-3,23,1,10.8,5.6,8.5,0.12);
    for (let i=0;i<4;i++) {
      const x=-9+i*4;
      b.add(taper([[x,25,1],[x+2,29-i,0],[x+7,33-i*1.6,-2]],2.5,0.1,7,6),fin);
    }
    b.add(taper([[-8,18,4],[-13,16,8],[-21,12,14]],5,2.6,10,12),hide);
    const muzzle={x:-21,y:12,z:14,ry:-0.93,rx:0.59};
    b.add(new THREE.TorusGeometry(3,1,6,14),brass,muzzle);
    b.add(new THREE.CircleGeometry(2.7,14),ink,muzzle);
    oval(brass,-7,20,8,5.6,5.6,3);
    b.on('eye', () => oval(ink,-7,20,9.5,4.6,4.6,3));
    b.on('gaze', () => {
      oval(light,-7.4,20,11.4,2.7,2.7,1.8);
      oval(ink,-7.6,20,12.9,0.5,1.5,0.5);
    });
    for (let i=0;i<3;i++) oval(light,-1+i*1.7,18-i,9-i*0.8,0.55,0.55,0.55);
  });
}

// Calm: a slow sway, a coil that breathes, the fan rippling and the eyes scanning.
// Agitated: the body leans on the glass, the hatch bangs and the stowaways push out.
export function animate(pose: Pose, t: number, hot: number): void {
  const sway = mix(0.05, 0.11, hot) * osc(t, 1);
  pose.turn('body', mix(0.04, 0.16, hot) * (0.6 + 0.4 * osc(t, 1, 0.5)), 0, sway);
  pose.size('body', 1 + mix(0.012, 0.022, hot) * osc(t, 1, 0.25) + hot * 0.008 * osc(t, 4));
  pose.move('body', 0, 0, hot * 1.5 * (0.5 + 0.5 * osc(t, 2)));

  pose.turn('head', mix(0.03, 0.1, hot) * osc(t, 2, 0.2), mix(0.15, 0.35, hot) * osc(t, 1, 0.6), -0.5 * sway);

  // The coil loosens and tightens, and the bend travels down to the tip.
  const coil = mix(0.05, 0.1, hot) * (0.5 + 0.5 * osc(t, 1, 0.5));
  pose.wave('tail', (i, k) => { const a = coil * (0.3 + 0.7 * k); return [a * osc(t, 1, 0.25 - 0.4 * k), 0, a * osc(t, 1, -0.4 * k)]; });

  for (let i = 0; i < 5; i++) {
    const ripple = -0.18 * i;
    pose.turn('fan' + i, 0, mix(0.05, 0.14, hot) * osc(t, 2, ripple), mix(0.08, 0.2, hot) * osc(t, 2, ripple + 0.25));
  }

  const blink = Math.max(bump(t, 3.1, 0.22), bump(t, 5.2, 0.22), hot * bump(t, 1.4, 0.2));
  pose.size('eye', 1, 1 - 0.9 * blink, 1);
  const flick = hot * 0.25 * (bump(t, 2.2, 0.5) - bump(t, 4, 0.5));
  pose.turn('gaze', 0.08 * osc(t, 3, 0.1), mix(0.12, 0.3, hot) * osc(t, 2, 0.1) + flick, 0);

  // The hatch swings open and shut once per loop; when agitated it also slams shut.
  const open = 0.5 - 0.5 * osc(t, 1, 0.25);
  pose.turn('door', 0, -mix(0.35, 0.7, hot) * open + 0.9 * hot * bump(t, 1.3, 0.16), 0);

  for (let i = 0; i < 2; i++) {
    const out = (i ? bump(t, 4.6, 1.4) : bump(t, 2.4, 1.6)) * mix(1, 1.6, hot);
    pose.move('pair' + i, 0, 0, -0.5 + 1.8 * out);
    pose.turn('pair' + i, 0, 0.6 * out * osc(t, 2, i * 0.5), 0);
  }
}
