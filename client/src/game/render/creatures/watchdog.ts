import { THREE, taper, osc, mix, bump, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Watchdog';

export function build(b: Builder): void {
  const fur=0x59386b, pad=0x9a4e76, black=0x100f22, alloy=0x687896;
  const amber=0xae7f3c, lens=0x57afb1, white=0xfff4d7;
  const oval=(color: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rz = 0) =>
    b.add(new THREE.SphereGeometry(1,10,7),color,{x,y,z,sx,sy,sz,rz});

  // Tucked haunch, curved spine and forepaws folded under the chin.
  b.on(b.bone('body',[0,-15,0]),() => {
    b.add(taper([[-9,5,-1],[-13,-6,-4],[-6,-16,-6],[9,-16,-4],[15,-10,1]],10,11,20,12),fur);
    oval(fur,14,-10,1,12,14,12,-0.45);
    oval(pad,13,-13,9,8,10,6,-0.5);
    oval(fur,7,-20,11,10,5,6,0.1);
    for (const s of [-1,1]) {
      const x=-7+s*5.4;
      // Each forepaw is its own joint, so the two can paddle out of step.
      b.on(b.bone('paw'+s,[x,-4,4],'body'),() => {
        b.add(taper([[x,-4,4],[x+s*2,-11,9],[x,-15,15]],4.5,3.6,8,8),fur);
        oval(fur,x,-15,16,5.3,4.8,5);
        for (let i=-1;i<=1;i++) oval(pad,x+2.6*i,-16+0.8*i*i,20,1.5,1.8,1.5);
      });
    }
  });

  // The cable loops under the paws and ends in a blinking probe.
  const points=[[17,-8,-5],[28,-5,-2],[31,-15,2],[25,-25,9],[8,-29,14],
    [-12,-27,16],[-24,-20,12],[-26,-10,9],[-23,-6,10]];
  b.chain('tail',points,12);
  const tail=taper(points,2.9,1.45,38,8);
  b.along('tail',null,()=>b.add(tail,black));
  for (let i=1;i<16;i++) {
    const u=i/16, path=tail.parameters.path;
    const ring=new THREE.TorusGeometry(2.9-1.45*u,0.48,4,8);
    ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),path.getTangentAt(u)));
    const {x,y,z}=path.getPointAt(u);
    b.along('tail',u,() => {
      b.add(ring,i%4 ? alloy : amber,{x,y,z});
    });
  }
  b.along('tail',1,() => {
    oval(alloy,-23,-6,10,3,3,3);
    oval(amber,-21.4,-4.4,11.8,1.5,1.5,1.5);
  });

  b.on(b.bone('head',[-7,5,5]),() => {
    oval(fur,-7,7,7,15,13,12);
    for (const s of [-1,1]) {
      const x=-7+s*11;
      // Soft triangular ears with extendible aerials.
      const tip=x+s*7, y=s<0 ? 26 : 31;
      b.on(b.bone('ear'+s,[x,13,6],'head'),() => {
        b.add(taper([[x,13,6],[x+4*s,19,5],[tip,y-4,4]],6.5,1.3,8,9),fur);
        oval(pad,x+2*s,17,9,3.3,6.2,2,-s*0.55);
        b.on(b.bone('aerial'+s,[x+3*s,18,6],'ear'+s),() => {
          b.add(taper([[x+3*s,18,6],[tip,y-4,5],[tip+s*3,y,6]],1.4,0.55,7,6),alloy);
          oval(amber,tip+s*3,y,6,1.1,1.1,1.1);
        });
      });
      oval(alloy,x,4,12,3,4,3);
      oval(black,x,4,14.5,1.8,1.8,1);
      oval(amber,x,4,15.3,0.9,0.9,0.6);
    }

    // A single big camera with a focus ring: a dark lens, a lit iris and a small catchlight.
    for (const [r,z,h,c] of [[8.8,17,4,black],[8.1,19,2.5,alloy],[7.4,20.6,1.2,black]]) {
      b.cylinder(r,r,h,20,c,{x:-7,y:10,z,rx:Math.PI/2});
    }
    for (let i=0;i<16;i++) {
      const a=i*Math.PI/8;
      b.box(0.65,1,0.5,i===0 ? amber : black,{x:-7-7.7*Math.sin(a),y:10+7.7*Math.cos(a),z:20.35,rz:a});
    }
    b.on(b.bone('lens',[-7,10,21],'head'),() => {
      oval(black,-7,10,21,6.3,6.3,3);
      b.on(b.bone('gaze',[-7,10,21],'lens'),() => {
        oval(lens,-7,10,22.6,3.9,3.9,2.4);
        oval(black,-7,10,24.5,1.3,1.3,0.9);
        oval(white,-8.7,11.8,24.3,0.5,0.5,0.35);
      });
    });

    b.on(b.bone('jaw',[-7,4,12],'head'),() => {
      b.add(taper([[-18,4,12],[-15,-3,17],[-7,-5,20],[1,-3,17],[4,4,12]],2.6,2.6,16,8),alloy);
      oval(black,-7,-2,20,7,3,4);
      oval(pad,-5.6,-4.4,23,2.2,3.3,1.4,-0.16);
    });
    for (const s of [-1,1]) {
      oval(pad,-7+s*3.5,0.7,20,4.7,3.5,4.2);
      b.add(new THREE.ConeGeometry(1,2.7,6),white,{x:-7+s*5,y:-2,z:22.5,rx:Math.PI});
    }
    oval(black,-7,2,24,3.2,2,2);
    oval(white,-8,2.8,25.7,0.85,0.4,0.3);
  });
}

/**
 * Sleeping guard dog. Calm: it breathes curled up, the forepaws paddle in its sleep,
 * the aerials twitch, the cable wags and the camera opens twice a loop to scan.
 * Agitated: the head comes up, the jaw snaps, the ears go back and the cable stiffens and shakes.
 */
export function animate(pose: Pose, t: number, hot: number): void {
  // Breathing: slow and shallow when calm, deeper and quicker when agitated.
  pose.size('body', 1, 1 + mix(0.025, 0.05, hot) * osc(t, 2) + hot * 0.02 * osc(t, 6), 1);

  // Forepaws paddle in turn while it dreams, and stamp when agitated.
  for (const s of [-1, 1]) {
    const phase = s < 0 ? 0 : 0.5;
    pose.turn('paw' + s, mix(0.15 * osc(t, 2, phase), 0.22 * osc(t, 4, phase), hot));
  }

  // Head: a sleepy sway when calm, lifted and rigid towards the glass when agitated.
  pose.turn('head',
    mix(0.04 + 0.02 * osc(t, 2), -0.28 + 0.02 * osc(t, 6), hot),
    mix(0.12 * osc(t, 1), 0.03 * osc(t, 6), hot));

  // Jaw: a slack gape when calm, two quick snaps per loop when agitated.
  const snap = bump(t, 1.5, 0.45) + bump(t, 4.3, 0.45);
  pose.turn('jaw', mix(0.03 + 0.015 * osc(t, 2), 0.1, hot) + 0.45 * hot * snap);

  // Ears: a flick each when calm, pinned back and trembling when agitated.
  const pinned = mix(0, -0.55, hot) + hot * 0.06 * osc(t, 8);
  pose.turn('ear-1', pinned, 0, mix(0.3 * bump(t, 1.1, 0.7), 0.04 * osc(t, 6), hot));
  pose.turn('ear1', pinned, 0, -mix(0.3 * bump(t, 1.6, 0.7), 0.04 * osc(t, 6), hot));

  // Aerials: quick twitches when calm, rigid and buzzing when agitated.
  pose.turn('aerial-1', mix(0.05 * osc(t, 3), -0.3, hot) + hot * 0.2 * osc(t, 9),
    0, mix(0.6 * bump(t, 2.9, 0.45), 0.1 * osc(t, 9), hot));
  pose.turn('aerial1', mix(0.05 * osc(t, 3, 0.5), -0.3, hot) + hot * 0.2 * osc(t, 9, 0.5),
    0, -mix(0.6 * bump(t, 4.8, 0.45), 0.1 * osc(t, 9, 0.5), hot));

  // Camera: opens twice a loop and scans while calm; wide open and fixed on the viewer when agitated.
  const open = bump(t, 2.5, 2.6) + bump(t, 5.5, 1.4);
  const aperture = mix(open, 1, hot);
  const look = mix(open, 0, hot);
  pose.turn('lens', 0.1 * osc(t, 2) * look, 0.3 * osc(t, 1, 0.25) * look);
  pose.size('gaze', 0.3 + 0.7 * aperture, 0.3 + 0.7 * aperture, 1);
  pose.move('gaze', 0.6 * osc(t, 1, 0.5) * look + 0.1 * hot * osc(t, 6), 0.2 * osc(t, 2) * look, 0);

  // Cable: a wave runs down it, wagging slowly when calm, stiff and shaking when agitated.
  // Two bends along the chain: the joint angles cancel out, so the tip does not sag.
  const sway = mix(0.09, 0.03, hot), shake = hot * 0.05;
  pose.wave('tail', (i, k) => [0, 0, sway * osc(t, 1, -2 * k) + shake * osc(t, 8, -2 * k)]);
}
