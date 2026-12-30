import { THREE, taper, vec, osc, mix, bump, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Crawler';

const shell=0x17152a, metal=0x52526e, rubber=0x0b0917, sac=0x55346c;
const silk=0x79ffcd, optic=0xff6052, shine=0xffefb5;

const LEGS=[
  [[8,5,-5],[21,24,-11],[29,14,-15],[28,-2,-16]],
  [[10,2,0],[29,13,-4],[35,0,-5],[32,-16,-6]],
  [[10,-2,5],[29,3,8],[30,-15,11],[24,-26,13]],
  [[8,-6,9],[21,-6,16],[19,-22,20],[11,-31,22]],
];
const EYES=[[4.4,-6,21,4.2],[9.8,-2,17,2.6],[5,1.5,18,2.1],[10,-9,17,1.8]];
const EYE_TWITCH=[
  [[0.8,3.6],[1.9,4.7],[2.5,5.2],[1.3,4.1]],
  [[1.1,3.9],[0.5,3.2],[2.9,5.5],[2.2,4.9]],
];
const TAPS=[[0.9,2.1,3.8,4.9],[1.45,2.65,4.35,5.45]];

function strut(b: Builder, start: Point, end: Point, r0: number, r1: number, color: THREE.ColorRepresentation) {
  const a=vec(start), d=vec(end).sub(a);
  const {x,y,z}=a.addScaledVector(d,0.5);
  const g=new THREE.CylinderGeometry(r1,r0,d.length(),6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));
  b.add(g,color,{x,y,z});
}

function joint(b: Builder, [px, py, pz]: Point) {
  b.add(new THREE.IcosahedronGeometry(2.35),shell,{x:px,y:py,z:pz});
  b.cylinder(1.55,1.55,1,8,metal,{x:px,y:py,z:pz+2,rx:Math.PI/2});
  b.cylinder(0.85,0.85,0.5,6,silk,{x:px,y:py,z:pz+2.6,rx:Math.PI/2});
}

export function build(b: Builder): void {
  const oval=(color: THREE.ColorRepresentation,x: number,y: number,z: number,sx: number,sy: number,sz: number)=>
    b.add(new THREE.SphereGeometry(1,12,7),color,{x,y,z,sx,sy,sz});

  b.bone('body',[0,0,0]);
  b.bone('abdomen',[0,12,-7],'body');
  b.bone('silk',[0,32,-14],'abdomen');
  b.bone('head',[0,-4,9],'body');

  // A translucent-looking brood sac framed by dark longitudinal ribs.
  b.on('abdomen',() => {
    oval(sac,0,12,-7,15,17,13);
    oval(silk,0,15,-5,13.6,14.6,12.4);
    for (const s of [-1,1]) {
      for (const x of [4,10]) {
        b.add(taper([[s*3,28,-10],[s*x,25,-1],[s*x*1.25,17,x===4 ? 6.6 : 0],
          [s*x,9,6],[s*4,3,7]],1.45,2,14,7),sac);
      }
      for (let i=0;i<3;i++) {
        oval(shine,s*(7+i),21-i*3,5.1-i*0.2,1,1.25,0.8);
      }
    }
    b.add(taper([[0,26,-8],[0,30,-10],[0,32,-14]],3.5,1.2,6,8),metal);
  });
  b.on('silk',() => {
    b.add(new THREE.IcosahedronGeometry(1.4,1),silk,{y:32,z:-14});
  });

  b.on('body',() => {
    oval(shell,0,0,0,13,11,12);
  });

  // Eight independent hydraulic legs. The rear pair arches above the sac.
  for (let si=0;si<2;si++) {
    const s=si ? 1 : -1;
    for (let li=0;li<4;li++) {
      const [hip,knee,ankle,toe]=LEGS[li].map(([x,y,z])=>[s*x,y,z]);
      const h=b.bone('h'+si+li,hip,'body');
      const k=b.bone('k'+si+li,knee,h);
      const a=b.bone('a'+si+li,ankle,k);
      const [x,y,z]=knee;
      const piston=hip.map((v,j)=>v*0.42+knee[j]*0.58);
      b.on(h,() => {
        strut(b,hip,piston,2.9,2.4,metal);
        strut(b,piston,knee,1.8,1.15,rubber);
        b.add(taper([hip,[piston[0],piston[1]-2,piston[2]+3],[x,y,z+1]],0.55,0.35,7,5),silk);
        joint(b,knee);
      });
      b.on(k,() => {
        strut(b,knee,ankle,2,1.15,metal);
        joint(b,ankle);
      });
      b.on(a,() => {
        strut(b,ankle,toe,1.65,0.12,shell);
      });
    }
  }

  b.on('head',() => {
    oval(shell,0,-5,11,13,10,10);
    oval(rubber,0,-7,16,11,8,6);
  });
  for (let si=0;si<2;si++) {
    const s=si ? 1 : -1;
    for (let ei=0;ei<4;ei++) {
      const [dx,y,z,r]=EYES[ei], x=s*dx;
      b.on(b.bone('e'+si+ei,[x,y,z],'head'),() => {
        b.cylinder(r,r*1.12,3,12,metal,{x,y,z:z-0.8,rx:Math.PI/2});
        b.add(new THREE.TorusGeometry(r*0.87,r*0.16,4,12),rubber,{x,y,z:z+0.8});
        b.add(new THREE.SphereGeometry(r*0.79,10,6),optic,{x,y,z:z+1,sz:0.7});
        b.add(new THREE.IcosahedronGeometry(r*0.23,1),shine,{x:x-r*0.25,y:y+r*0.28,z:z+1+r*0.5});
      });
    }
    b.on(b.bone('f'+si,[s*5,-11,15],'head'),() => {
      b.add(taper([[s*5,-11,15],[s*6,-15,20],[s*4,-19,22],[s*1.6,-17,24]],2.4,0.08,10,7),metal);
    });
    b.on(b.bone('p'+si,[s*8,-10,14],'head'),() => {
      b.add(taper([[s*8,-10,14],[s*12,-13,19],[s*10,-16,23]],1.2,0.12,8,6),sac);
    });
  }
}

export function animate(pose: Pose, t: number, hot: number): void {
  // Negative rx rears the front up while lowering the high rear spinneret safely away from y=36.
  const bodyRx=mix(-0.04+0.04*osc(t,1,0.25),-0.22-0.05*osc(t,2),hot);
  pose.turn('body',
    bodyRx,
    mix(0.06*osc(t,1),0.05*osc(t,3),hot),
    mix(0.03*osc(t,2,0.1),0.04*osc(t,4),hot));
  pose.move('body',0,mix(-0.4+0.5*osc(t,2),-0.5+0.6*osc(t,2),hot),1.5*hot);

  // Brood sac pulses mostly in width/depth so the spinneret tip stays well below y=36.
  const sacPulse=mix(osc(t,2),osc(t,4),hot);
  const wScale=1+mix(0.075,0.105,hot)*sacPulse;
  const hScale=1+mix(0.035,0.05,hot)*sacPulse;
  pose.size('abdomen',wScale,hScale,wScale);
  pose.turn('abdomen',
    mix(-0.04+0.04*osc(t,2,0.25),-0.06+0.05*osc(t,4,0.25),hot),
    0,mix(0.03*osc(t,1),0.05*osc(t,3),hot));
  pose.size('silk',1+mix(0.16*osc(t,2,0.2),0.28*osc(t,6),hot));

  // Head scans slowly in calm; levels out as the body rears up to glare at the viewer.
  pose.turn('head',
    mix(0.07*osc(t,1,0.2),0.16+0.04*osc(t,4),hot),
    mix(0.14*osc(t,1),0.04*osc(t,5),hot),
    mix(0.05*osc(t,2,0.3),0.05*osc(t,4,0.2),hot));

  // Two alternating tetrapod groups feel the water in calm; front pair rises and taps glass when hot.
  for (let si=0;si<2;si++) {
    const s=si ? 1 : -1;
    for (let li=0;li<4;li++) {
      const ph=((si+li)%2)*0.5+li*0.08;
      if (li<3) {
        const w=osc(t,2,ph), brace=li===2 ? 0.16 : li===1 ? 0.06 : -0.08;
        pose.turn('h'+si+li,
          mix(0.04*osc(t,2,ph+0.1),(li===0 ? 0.12 : 0.04)+0.04*osc(t,4,ph),hot),
          -s*mix(0.1*osc(t,2,ph-0.18),0.05*osc(t,4,ph-0.15),hot),
          s*mix(0.14*w+0.04,brace+0.07*osc(t,4,ph),hot));
        // Keep mid knees curled inward from rest so the wide mid-rear ankles stay inside radius 40.
        pose.turn('k'+si+li,0,0,
          -s*mix(0.14+0.13*osc(t,2,ph-0.08),0.18+0.08*osc(t,4,ph-0.1),hot));
        pose.turn('a'+si+li,0,0,
          -s*mix(0.1+0.18*osc(t,2,ph-0.16),0.16+0.1*osc(t,4,ph-0.18),hot));
      } else {
        const taps=TAPS[si];
        const tap=bump(t,taps[0],0.55)+bump(t,taps[1],0.55)+bump(t,taps[2],0.55)+bump(t,taps[3],0.55);
        pose.turn('h'+si+li,
          mix(-0.1+0.13*osc(t,2,ph),-0.82-0.12*tap+0.03*osc(t,2,si*0.5),hot),
          -s*mix(0.1*osc(t,2,ph-0.18),0.12+0.08*tap,hot),
          s*mix(0.08+0.12*osc(t,2,ph),0.42-0.12*tap,hot));
        pose.turn('k'+si+li,
          mix(-0.06+0.14*osc(t,2,ph-0.08),0.18-0.28*tap,hot),0,
          s*mix(-(0.08+0.1*osc(t,2,ph-0.08)),-0.3+0.1*tap,hot));
        pose.turn('a'+si+li,
          mix(-0.05+0.16*osc(t,2,ph-0.16),0.15-0.22*tap,hot),0,
          -s*mix(0.06+0.12*osc(t,2,ph-0.16),0.15,hot));
      }
    }

    // Eight camera-lens eyes twitch and refocus; main lenses blink in calm, widen when agitated.
    for (let ei=0;ei<4;ei++) {
      const [t0,t1]=EYE_TWITCH[si][ei];
      const tw=bump(t,t0,0.3)+bump(t,t1,0.3);
      const dir=ei%2 ? 1 : -1;
      pose.turn('e'+si+ei,
        dir*0.13*tw+0.05*hot*osc(t,6,ei*0.2+si*0.3),
        s*dir*0.15*tw,0);
      const blink=ei===0 ? bump(t,si ? 4.4 : 2.3,0.34)*(1-0.8*hot) : 0;
      const lens=1+0.1*hot-0.14*tw*(1-hot);
      pose.size('e'+si+ei,
        lens,
        lens*(1-0.82*blink),
        1+0.26*tw+0.22*hot*osc(t,6,ei*0.25+si*0.5));
    }

    // Palps probe gently in calm; fangs and palps flare and tremble when agitated.
    const pOff=si ? 0.35 : 0;
    pose.turn('p'+si,
      mix(0.22*osc(t,2,pOff),-0.25+0.18*osc(t,6,pOff),hot),
      s*mix(0.18*osc(t,1,pOff+0.1),0.22+0.14*osc(t,5,pOff),hot),
      s*mix(0.14*osc(t,3,pOff),0.18*osc(t,6,pOff+0.2),hot));
    pose.turn('f'+si,
      mix(0.06*osc(t,2,pOff),-0.15+0.1*osc(t,6,0.25),hot),
      -s*mix(0.08*osc(t,2),0.1*osc(t,5),hot),
      s*mix(0.07*osc(t,2,0.25),0.28+0.12*osc(t,6),hot));
  }
}
