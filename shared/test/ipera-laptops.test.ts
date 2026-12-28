import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, type Box } from '../src/index.ts';
import { inRoom } from './semsunga-room.ts';

const ALUMINIUM = 0xc9ced6;
const LID_WIDTH_UNITS = 20;
const LID_HEIGHT_UNITS = 13;
const LID_THICKNESS_UNITS = 1;
const MIN_LOGO_PIECES = 3;
const EPSILON = 0.05;

const size = (box: Box) => ({ x: box.max.x - box.min.x, y: box.max.y - box.min.y, z: box.max.z - box.min.z });
const centre = (box: Box) => ({ x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, z: (box.min.z + box.max.z) / 2 });

for (const map of getMaps().filter((candidate) => candidate.id.startsWith('shopping'))) {
  test(`${map.id}: every iPera laptop carries the pear on the back of its lid`, () => {
    // Semsunga's laptop on its service counter carries no pear: semsunga-computers.test.ts checks it.
    const lids = map.boxes.filter((box) => {
      const s = size(box);
      return box.mat === 'metal' && box.tint === ALUMINIUM && Math.abs(s.x - LID_WIDTH_UNITS) < EPSILON && Math.abs(s.y - LID_HEIGHT_UNITS) < EPSILON && Math.abs(s.z - LID_THICKNESS_UNITS) < EPSILON && !inRoom(box);
    });
    assert.ok(lids.length >= 1, 'the iPera has a laptop');
    for (const lid of lids) {
      const lidAt = centre(lid);
      const screen = map.boxes.find((box) => box.mat === 'screen' && box.min.y > lid.min.y && box.max.y < lid.max.y && Math.abs(centre(box).x - lidAt.x) < EPSILON && Math.abs(centre(box).z - lidAt.z) < 1);
      assert.ok(screen, 'the lid has its screen');
      const towardScreen = Math.sign(centre(screen).z - lidAt.z);
      const logo = map.boxes.filter((box) => {
        const at = centre(box);
        return (
          box.mat === 'white' &&
          box.visible &&
          !box.solid &&
          Math.abs(at.x - lidAt.x) < LID_WIDTH_UNITS / 2 &&
          at.y > lid.min.y &&
          at.y < lid.max.y &&
          Math.sign(at.z - lidAt.z) === -towardScreen &&
          Math.abs(at.z - lidAt.z) < LID_THICKNESS_UNITS
        );
      });
      assert.ok(logo.length >= MIN_LOGO_PIECES, `a pear of at least ${MIN_LOGO_PIECES} boxes on the back of the lid at ${lidAt.x},${lidAt.z}, found ${logo.length}`);
    }
  });
}
