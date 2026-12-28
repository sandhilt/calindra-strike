import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, type Object3D } from 'three';
import { coplanarFaces } from './coplanar-faces.ts';

/** A mark is a ball of this radius with a pole of this height, drawn over everything (units). */
const MARK_RADIUS_UNITS = 5;
const MARK_POLE_UNITS = 70;
const MARK_COLOR = 0xff00ff;

/**
 * Marks the faces under `root` that z-fight, for the studio's **marcar faces que piscam** row, and returns how many it marked and what takes
 * the marks away again. A pair with one side pulled toward the eye does not flicker, so it gets no mark. The check runs once, when the
 * row is switched on: things that move afterwards keep the mark where they were.
 */
export function markFlickerFaces(root: Object3D): { count: number; unmark(): void } {
  const hits = coplanarFaces(root).filter((hit) => !hit.pulled);
  const marks = new Group();
  marks.name = 'flicker-marks';
  const ball = new SphereGeometry(MARK_RADIUS_UNITS, 8, 6);
  const pole = new CylinderGeometry(1, 1, MARK_POLE_UNITS, 6).translate(0, MARK_POLE_UNITS / 2, 0);
  const material = new MeshBasicMaterial({ color: MARK_COLOR, depthTest: false, fog: false });
  for (const { at } of hits) {
    const mark = new Group();
    mark.position.set(at[0], at[1], at[2]);
    mark.add(new Mesh(ball, material), new Mesh(pole, material));
    marks.add(mark);
  }
  marks.renderOrder = 999;
  root.add(marks);
  return {
    count: hits.length,
    unmark() {
      marks.removeFromParent();
      for (const owned of [ball, pole, material]) owned.dispose();
    },
  };
}
