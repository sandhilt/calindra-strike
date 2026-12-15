import * as THREE from 'three';

/** Distances (units, tuning values) and heights of the pillars the viewer's scope lens looks at, so zoom and depth show. */
const PILLARS: ReadonlyArray<readonly [x: number, z: number, height: number, color: string]> = [
  [0, -260, 40, '#e8503a'], [-60, -420, 70, '#f0c040'], [70, -600, 90, '#3aa0e8'], [-140, -800, 120, '#8be83a'], [160, -1000, 150, '#c05ae8'],
];

/**
 * A small stand-in world for the weapon viewer, which has no map: a sky, a floor and pillars down the line of sight, so a
 * sniper's scope lens has a picture to show. Disposed with `dispose`.
 */
export function lensBackdrop(): { scene: THREE.Scene; dispose: () => void } {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9ec4e6');
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshBasicMaterial({ color: '#6f8f55' }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -60;
  scene.add(floor);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const materials = PILLARS.map(([, , , color]) => new THREE.MeshBasicMaterial({ color }));
  PILLARS.forEach(([x, z, height], i) => {
    const pillar = new THREE.Mesh(geometry, materials[i]);
    pillar.scale.set(24, height, 24);
    pillar.position.set(x, -60 + height / 2, z);
    scene.add(pillar);
  });
  return {
    scene,
    dispose() {
      floor.geometry.dispose();
      (floor.material as THREE.Material).dispose();
      geometry.dispose();
      for (const material of materials) material.dispose();
    },
  };
}
