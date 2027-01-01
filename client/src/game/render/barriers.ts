import { barrierOpening, restingBarrier, slideShift, type BarrierDef, type BarrierState, type CardId } from '@calindra-strike/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { markTexture } from './uniforms.ts';

/** Colours shared across the base's blast doors, wall readers, fire shutters and duct grilles. */
const LEAF_STEEL_COLOR = 0x4a524d;
const LEAF_RIM_COLOR = 0x6b736e;
const LEAF_HAZARD_COLOR = 0xe2b220;
const LEAF_GLASS_COLOR = 0x16242a;
const EITRI_LIME_COLOR = 0x93d500;
const EITRI_WHITE_COLOR = 0xffffff;

const PANEL_BODY_COLOR = 0x55605a;
const PANEL_PAD_COLOR = 0x434d48;
const PANEL_DARK_COLOR = 0x1f2326;
const PANEL_SCREEN_COLOR = 0x124a3e;
const PANEL_ENTER_COLOR = 0x2fae5a;
const SENSOR_BODY_COLOR = 0x181c1e;

const SHUTTER_DARK_RED = 0x8d2a1e;
const SHUTTER_LIGHT_RED = 0xa8382a;
const SHUTTER_STRIPE_COLOR = 0xffd023;

const GRILLE_FRAME_COLOR = 0xc9a227;
const GRILLE_LOUVRE_COLOR = 0x6b7573;

const CARD_COLORS: Readonly<Record<CardId, number>> = {
  blue: 0x2f8bff,
  red: 0xe8352a,
  yellow: 0xe0a800,
  master: 0xa35bff,
  sandbox: 0xe05cf0,
};

type LampState = 'ready' | 'locked' | 'off';

const LAMP_COLORS: Readonly<Record<LampState, number>> = {
  ready: 0x58ff8a,
  locked: 0xff3426,
  off: 0x22221c,
};

/** Leaves sit inside 22.4-unit room walls (and 33.6-unit bunker walls for `panel`). */
const LEAF_THICKNESS_UNITS = 6;
const LEAF_CLEARANCE_UNITS = 0.5;
const ROOM_WALL_HALF_UNITS = 11.2;
const BUNKER_WALL_HALF_UNITS = 16.8;
const PANEL_SIDE_OFFSET_UNITS = 15;
const PANEL_HEIGHT_UNITS = 52;
const PANEL_EMBED_UNITS = 0.4;

const SHUTTER_SLATS = 8;
const SHUTTER_THICKNESS_UNITS = 5;
const SHUTTER_LIP_UNITS = 4;

/** Matches the preview hatch swing (~88 deg), clearing the duct mouth without clipping the wall behind. */
const GRILLE_SWING_RADIANS = 1.53;
/** Distinct from `LEAF_CLEARANCE_UNITS / 2` so a swung grille near a sliding leaf pocket never shares its bottom plane. */
const GRILLE_CLEARANCE_UNITS = 0.3;
const GRILLE_LOUVRES = 7;
const GRILLE_LOUVRE_TILT_RADIANS = 0.5;

const HAZARD_TILE_UNITS = 24;
const REFERENCE_DOOR_HEIGHT_UNITS = 112;

interface PartTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly rz?: number;
}

type BarrierRig =
  | {
    readonly motion: 'slide';
    readonly def: BarrierDef;
    readonly left: THREE.Group;
    readonly right: THREE.Group;
    readonly lamp: THREE.MeshBasicMaterial;
    lastOpening: number;
    lastLamp: LampState | null;
  }
  | {
    readonly motion: 'roll';
    readonly def: BarrierDef;
    readonly shutter: THREE.Group;
    readonly travel: number;
    readonly lamp: THREE.MeshBasicMaterial;
    lastOpening: number;
    lastLamp: LampState | null;
  }
  | {
    readonly motion: 'swing';
    readonly def: BarrierDef;
    readonly hinge: THREE.Group;
    readonly lamp: THREE.MeshBasicMaterial;
    lastOpening: number;
    lastLamp: LampState | null;
  };

const GATE_PLATE_COLOR = 0x4a5236;
const GATE_FRAME_COLOR = 0x2f3527;
const GATE_BAND_COLOR = 0xffd023;
const GATE_BAND_DARK_COLOR = 0x17170f;
const GATE_BANDS = 9;
/** From the middle of the gate to each face of its pillars, where the keypads hang (units). */
const GATE_PILLAR_HALF_UNITS = 42;

/** Smoothstep easing: accelerates out of the jamb and settles without lagging behind `barrierOpening`. */
function smooth(u: number): number {
  const t = u < 0 ? 0 : u > 1 ? 1 : u;
  return t * t * (3 - 2 * t);
}

/** Green when open or workable, red when shut and locked (card, sealed or unworkable fire shutter), dark without power. */
function lampState(def: BarrierDef, state: BarrierState, powered: boolean): LampState {
  if (!powered) return 'off';
  if (state.sealed) return 'locked';
  if (state.open) return 'ready';
  if (def.kind === 'card' || def.card !== undefined || def.kind === 'fire') return 'locked';
  return 'ready';
}

/** Poses it `opening` of the way, 0 to 1. Sliding leaves use the shared formula, which is also where a gate blocks. */
function applyOpening(rig: BarrierRig, opening: number): void {
  if (rig.motion === 'slide') {
    const offset = slideShift(rig.def, opening);
    rig.left.position.x = offset === 0 ? 0 : -offset;
    rig.right.position.x = offset;
    return;
  }
  const eased = smooth(opening);
  if (rig.motion === 'roll') {
    rig.shutter.position.y = eased * rig.travel;
    return;
  }
  rig.hinge.rotation.y = eased === 0 ? 0 : -eased * GRILLE_SWING_RADIANS;
}

function transformGeometry(geo: THREE.BufferGeometry, t: PartTransform): THREE.BufferGeometry {
  if (t.rx) geo.rotateX(t.rx);
  if (t.ry) geo.rotateY(t.ry);
  if (t.rz) geo.rotateZ(t.rz);
  if (t.x !== 0 || t.y !== 0 || t.z !== 0) geo.translate(t.x, t.y, t.z);
  return geo;
}

function normalizePiece(source: THREE.BufferGeometry, keepUv: boolean): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  if (geo !== source) source.dispose();
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  if (!keepUv) geo.deleteAttribute('uv');
  return geo;
}

function mergePieces(pieces: readonly THREE.BufferGeometry[], keepUv: boolean): THREE.BufferGeometry {
  const normalized = pieces.map((piece) => normalizePiece(piece, keepUv));
  const merged = mergeGeometries(normalized, false);
  for (const piece of normalized) piece.dispose();
  if (!merged) throw new Error('Failed to merge barrier geometry');
  merged.computeBoundingSphere();
  return merged;
}

/** Collects primitives with per-vertex colour so static sub-parts of one finish collapse into a single mesh. */
class ColoredBuilder {
  private readonly pieces: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, color: number, t: PartTransform): this {
    const geo = normalizePiece(source, false);
    transformGeometry(geo, t);
    const rgb = new THREE.Color(color);
    const count = geo.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) rgb.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.pieces.push(geo);
    return this;
  }

  box(w: number, h: number, d: number, color: number, t: PartTransform): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, t);
  }

  cylinder(r: number, h: number, segments: number, color: number, t: PartTransform): this {
    return this.add(new THREE.CylinderGeometry(r, r, h, segments), color, t);
  }

  merge(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.pieces, false);
    for (const piece of this.pieces) piece.dispose();
    this.pieces.length = 0;
    if (!merged) throw new Error('Failed to merge coloured barrier geometry');
    merged.computeBoundingSphere();
    return merged;
  }
}

/** Chamfered slab whose bevel sits inside `(w, h, d)`, so overlays mount cleanly on the flat `±d/2` faces. */
function beveledBox(w: number, h: number, d: number, bevel: number): THREE.BufferGeometry {
  const b = Math.min(bevel, w * 0.2, h * 0.2, d * 0.2);
  const hw = w / 2 - b;
  const hh = h / 2 - b;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();
  const depth = Math.max(0.1, d - b * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
    curveSegments: 1,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Box with UVs scaled in world units so diagonal hazard stripes keep a 45-degree angle on every door width. */
function worldUvBox(w: number, h: number, d: number, tileUnits: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const scale = 1 / tileUnits;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]] as const;
  const uv = geo.getAttribute('uv');
  for (let f = 0; f < 6; f++) {
    const [across, up] = faces[f];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * across * scale, uv.getY(i) * up * scale);
    }
  }
  return geo;
}

/** Tileable diagonal hazard stripes in white and charcoal so the material tint supplies the yellow. */
function createHazardTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#1e1c17';
  for (let offset = -64; offset <= 64; offset += 32) {
    g.beginPath();
    g.moveTo(offset, 0);
    g.lineTo(offset + 14, 0);
    g.lineTo(offset + 78, 64);
    g.lineTo(offset + 64, 64);
    g.closePath();
    g.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function createFireStencilTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#e8ead8';
  g.font = '700 42px "Saira Condensed", Arial Narrow, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('PORTA CORTA-FOGO', 256, 32, 488);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildLeafMetal(side: -1 | 1, leafW: number, height: number, hasWindow: boolean): THREE.BufferGeometry {
  const leafH = Math.max(8, height - LEAF_CLEARANCE_UNITS);
  const cy = height / 2;
  const cx = side * (leafW / 2);
  const halfT = LEAF_THICKNESS_UNITS / 2;
  const yScale = height / REFERENCE_DOOR_HEIGHT_UNITS;
  const inset = Math.min(3, leafW * 0.1, leafH * 0.05);
  const bar = Math.min(1.6, inset * 0.6);
  const rimDepth = 0.7;
  const builder = new ColoredBuilder();

  builder.add(beveledBox(leafW, leafH, LEAF_THICKNESS_UNITS, 1), LEAF_STEEL_COLOR, { x: cx, y: cy, z: 0 });

  const horizW = Math.max(2, leafW - inset * 2);
  const vertH = Math.max(2, leafH - inset * 2 - bar * 2);
  const bottomY = LEAF_CLEARANCE_UNITS / 2 + inset + bar / 2;
  const topY = height - LEAF_CLEARANCE_UNITS / 2 - inset - bar / 2;
  const sideX = leafW / 2 - inset - bar / 2;
  const winW = Math.min(12, leafW * 0.45);
  const winH = Math.min(8, leafH * 0.14);
  const frameBar = 1.2;
  const winY = 70 * yScale;

  for (const face of [-1, 1] as const) {
    const rimZ = face * (halfT + rimDepth / 2);
    builder
      .box(horizW, bar, rimDepth, LEAF_RIM_COLOR, { x: cx, y: bottomY, z: rimZ })
      .box(horizW, bar, rimDepth, LEAF_RIM_COLOR, { x: cx, y: topY, z: rimZ })
      .box(bar, vertH, rimDepth, LEAF_RIM_COLOR, { x: cx - sideX, y: cy, z: rimZ })
      .box(bar, vertH, rimDepth, LEAF_RIM_COLOR, { x: cx + sideX, y: cy, z: rimZ });

    // Bolt heads sit cleanly outside the rim or plate faces so no cap shares a plane with its mount.
    const rimBoltDepth = 0.35;
    const rimBoltZ = face * (halfT + rimDepth + rimBoltDepth / 2);
    for (const frac of [-0.35, 0, 0.35]) {
      builder
        .cylinder(1, rimBoltDepth, 6, LEAF_RIM_COLOR, { x: cx + frac * leafW, y: bottomY, z: rimBoltZ, rx: Math.PI / 2 })
        .cylinder(1, rimBoltDepth, 6, LEAF_RIM_COLOR, { x: cx + frac * leafW, y: topY, z: rimBoltZ, rx: Math.PI / 2 });
    }
    const bandW = leafW >= 30 ? leafW - 20 : Math.max(4, leafW * 0.5);
    const edgeBoltOffset = Math.max(inset + bar + 1.5, leafW / 2 - 8.5);
    const edgeBoltDepth = 0.5;
    const edgeBoltZ = face * (halfT + edgeBoltDepth / 2);
    if (edgeBoltOffset - 1.1 > bandW / 2 && edgeBoltOffset + 1.1 < leafW / 2 - inset - bar) {
      for (const y of [22, 40, 72, 92]) {
        const by = y * yScale;
        builder
          .cylinder(1, edgeBoltDepth, 6, LEAF_RIM_COLOR, { x: cx - edgeBoltOffset, y: by, z: edgeBoltZ, rx: Math.PI / 2 })
          .cylinder(1, edgeBoltDepth, 6, LEAF_RIM_COLOR, { x: cx + edgeBoltOffset, y: by, z: edgeBoltZ, rx: Math.PI / 2 });
      }
    }

    if (hasWindow) {
      const frameDepth = 0.8;
      const frameZ = face * (halfT + frameDepth / 2);
      const outerW = winW + frameBar * 2;
      builder
        .box(outerW, frameBar, frameDepth, LEAF_RIM_COLOR, { x: cx, y: winY + winH / 2 + frameBar / 2, z: frameZ })
        .box(outerW, frameBar, frameDepth, LEAF_RIM_COLOR, { x: cx, y: winY - winH / 2 - frameBar / 2, z: frameZ })
        .box(frameBar, winH, frameDepth, LEAF_RIM_COLOR, { x: cx - winW / 2 - frameBar / 2, y: winY, z: frameZ })
        .box(frameBar, winH, frameDepth, LEAF_RIM_COLOR, { x: cx + winW / 2 + frameBar / 2, y: winY, z: frameZ });
    }
  }

  return builder.merge();
}

function buildLeafHazard(side: -1 | 1, leafW: number, height: number): THREE.BufferGeometry {
  const cx = side * (leafW / 2);
  const yScale = height / REFERENCE_DOOR_HEIGHT_UNITS;
  const bandW = leafW >= 30 ? leafW - 20 : Math.max(4, leafW * 0.5);
  const bandH = Math.max(3, 14 * yScale);
  const bandDepth = 0.5;
  const zOffset = LEAF_THICKNESS_UNITS / 2 + bandDepth / 2;
  const pieces: THREE.BufferGeometry[] = [];
  for (const face of [-1, 1] as const) {
    for (const y of [23 * yScale, height - 23 * yScale]) {
      pieces.push(transformGeometry(worldUvBox(bandW, bandH, bandDepth, HAZARD_TILE_UNITS), { x: cx, y, z: face * zOffset }));
    }
  }
  return mergePieces(pieces, true);
}

function buildLeafGlass(side: -1 | 1, leafW: number, height: number): THREE.BufferGeometry {
  const leafH = Math.max(8, height - LEAF_CLEARANCE_UNITS);
  const cx = side * (leafW / 2);
  const winW = Math.min(12, leafW * 0.45);
  const winH = Math.min(8, leafH * 0.14);
  const winY = 70 * (height / REFERENCE_DOOR_HEIGHT_UNITS);
  const glassDepth = 0.4;
  const zOffset = LEAF_THICKNESS_UNITS / 2 + glassDepth / 2;
  const pieces = ([-1, 1] as const).map((face) =>
    transformGeometry(new THREE.BoxGeometry(winW, winH, glassDepth), { x: cx, y: winY, z: face * zOffset }),
  );
  return mergePieces(pieces, false);
}

function buildLeafMark(side: -1 | 1, leafW: number, height: number): THREE.BufferGeometry {
  const leafH = Math.max(8, height - LEAF_CLEARANCE_UNITS);
  const cx = side * (leafW / 2);
  const size = Math.min(13, leafW * 0.35, leafH * 0.2);
  const markY = 52 * (height / REFERENCE_DOOR_HEIGHT_UNITS);
  const zOffset = LEAF_THICKNESS_UNITS / 2 + 0.1;
  const pieces = ([-1, 1] as const).map((face) =>
    transformGeometry(new THREE.PlaneGeometry(size, size), { x: cx, y: markY, z: face * zOffset, ry: face > 0 ? 0 : Math.PI }),
  );
  return mergePieces(pieces, true);
}

/** Transforms a front-facing (+z) part onto both sides of a wall of half-thickness `halfWall`. */
function bothWallFaces(
  halfWall: number,
  place: (face: -1 | 1, toWall: (x: number, y: number, z: number) => PartTransform) => void,
): void {
  for (const face of [-1, 1] as const) {
    place(face, (x, y, z) => ({ x: face * x, y, z: face * (halfWall + z), ry: face > 0 ? 0 : Math.PI }));
  }
}

function buildKeypadBody(halfWall: number): THREE.BufferGeometry {
  const builder = new ColoredBuilder();
  const bodyDepth = 4 + PANEL_EMBED_UNITS;
  const bodyZ = (4 - PANEL_EMBED_UNITS) / 2;
  const rows = [0.6, -1.6, -3.8, -6];
  const cols = [-3, 0, 3];

  bothWallFaces(halfWall, (_, at) => {
    builder
      .add(beveledBox(12, 18, bodyDepth, 0.5), PANEL_BODY_COLOR, at(0, 0, bodyZ))
      .box(7, 3, 0.4, PANEL_SCREEN_COLOR, at(-1.2, 5, 4.2));
    rows.forEach((ry, r) => {
      cols.forEach((kx, c) => {
        const enter = r === rows.length - 1 && c === cols.length - 1;
        builder.cylinder(0.85, 0.5, 8, enter ? PANEL_ENTER_COLOR : PANEL_DARK_COLOR, {
          ...at(kx, ry, 4.25),
          rx: Math.PI / 2,
        });
      });
    });
  });

  return builder.merge();
}

function buildCardReaderBody(halfWall: number): THREE.BufferGeometry {
  const builder = new ColoredBuilder();
  const bodyDepth = 4 + PANEL_EMBED_UNITS;
  const bodyZ = (4 - PANEL_EMBED_UNITS) / 2;

  bothWallFaces(halfWall, (_, at) => {
    builder
      .add(beveledBox(12, 18, bodyDepth, 0.5), PANEL_BODY_COLOR, at(0, 0, bodyZ))
      .box(7, 9, 1.2, PANEL_PAD_COLOR, at(0, -1, 4.6))
      .box(5.5, 0.6, 0.5, PANEL_DARK_COLOR, at(0, 1.8, 5.45))
      .add(new THREE.TorusGeometry(1.2, 0.18, 6, 12), PANEL_DARK_COLOR, at(0, -2.5, 5.4));
    for (const [bx, by] of [[-5, -7.5], [5, -7.5], [-5, 7.5], [5, 7.5]] as const) {
      builder.cylinder(0.45, 0.3, 6, PANEL_DARK_COLOR, { ...at(bx, by, 4.15), rx: Math.PI / 2 });
    }
  });

  return builder.merge();
}

function buildWallBoxPair(w: number, h: number, d: number, y: number, zCenter: number, halfWall: number): THREE.BufferGeometry {
  const pieces: THREE.BufferGeometry[] = [];
  bothWallFaces(halfWall, (_, at) => {
    pieces.push(transformGeometry(new THREE.BoxGeometry(w, h, d), at(0, y, zCenter)));
  });
  return mergePieces(pieces, false);
}

/** One leaf of a vehicle gate: a plate with beams, posts and braces, and a hazard band on both faces. `side` is -1 for the left leaf. */
function buildGateLeaf(side: -1 | 1, width: number, height: number): THREE.BufferGeometry {
  const builder = new ColoredBuilder();
  const w = width - 1;
  const x = side * width / 2;
  builder.box(w - 4, height - 14, 6, GATE_PLATE_COLOR, { x, y: height / 2, z: 0 });
  for (const y of [10, height / 2, height - 10]) builder.box(w, 14, 14, GATE_FRAME_COLOR, { x, y, z: 0 });
  for (const u of [-1, 0, 1]) builder.box(12, height - 8, 13, GATE_FRAME_COLOR, { x: x + u * (w / 2 - 7), y: height / 2, z: 0 });
  for (const u of [-1, 1]) for (const share of [0.29, 0.73]) {
    builder.box(6, Math.hypot(w / 2, height * 0.4), 9, GATE_FRAME_COLOR, { x: x + u * w / 4, y: height * share, z: 0, rz: Math.atan2(w / 2 - 10, height * 0.4) * -u });
  }
  const band = w / GATE_BANDS;
  for (const face of [-1, 1]) for (let i = 0; i < GATE_BANDS; i++) {
    builder.box(band, 13, 5, i % 2 === 1 ? GATE_BAND_COLOR : GATE_BAND_DARK_COLOR, { x: x + (i - (GATE_BANDS - 1) / 2) * band, y: 40, z: face * 5.6 });
  }
  return builder.merge();
}

function buildGateMark(side: -1 | 1, width: number, height: number): THREE.BufferGeometry {
  return mergePieces([0, Math.PI].map((ry) =>
    transformGeometry(new THREE.PlaneGeometry(46, 46), { x: side * width / 2, y: height * 0.62, z: ry === 0 ? 8.4 : -8.4, ry })), true);
}

function buildFireShutterGeometry(width: number, height: number): THREE.BufferGeometry {
  const builder = new ColoredBuilder();
  const slatPitch = height / SHUTTER_SLATS;
  const slatW = Math.max(2, width - 1);
  const slatH = Math.max(1, slatPitch - 1);
  const stripeW = Math.max(1, width - 4);
  const stripeH = Math.min(5, Math.max(1, slatH - 1));
  const stripeDepth = 0.5;
  const stripeZ = SHUTTER_THICKNESS_UNITS / 2 + stripeDepth / 2;

  for (let i = 0; i < SHUTTER_SLATS; i++) {
    const y = slatPitch * (i + 0.5);
    builder.box(slatW, slatH, SHUTTER_THICKNESS_UNITS, i % 2 === 1 ? SHUTTER_DARK_RED : SHUTTER_LIGHT_RED, { x: 0, y, z: 0 });
    if (i === 1) {
      for (const face of [-1, 1] as const) {
        builder.box(stripeW, stripeH, stripeDepth, SHUTTER_STRIPE_COLOR, { x: 0, y, z: face * stripeZ });
      }
    }
  }
  return builder.merge();
}

function buildFireStencilGeometry(width: number, height: number, halfWall: number): THREE.BufferGeometry {
  const planeW = Math.max(10, width - 20);
  const pieces: THREE.BufferGeometry[] = [];
  bothWallFaces(halfWall, (_, at) => {
    pieces.push(transformGeometry(new THREE.PlaneGeometry(planeW, 7), at(0, height + 10, 5.5)));
  });
  return mergePieces(pieces, true);
}

function buildGrilleFrameGeometry(width: number, height: number): THREE.BufferGeometry {
  const innerH = Math.max(2, height - 6);
  const latchX = Math.max(4, width - 7);
  const pieces = [
    transformGeometry(new THREE.BoxGeometry(width, 3, 3), { x: width / 2, y: 1.5, z: 0 }),
    transformGeometry(new THREE.BoxGeometry(width, 3, 3), { x: width / 2, y: height - 1.5, z: 0 }),
    transformGeometry(new THREE.BoxGeometry(3, innerH, 3), { x: 1.5, y: height / 2, z: 0 }),
    transformGeometry(new THREE.BoxGeometry(3, innerH, 3), { x: width - 1.5, y: height / 2, z: 0 }),
    transformGeometry(new THREE.BoxGeometry(7, 5, 6), { x: latchX, y: height / 2, z: 0 }),
  ];
  return mergePieces(pieces, false);
}

function buildGrilleLouvresGeometry(width: number, height: number): THREE.BufferGeometry {
  const innerW = Math.max(2, width - 6);
  const innerH = Math.max(2, height - 6);
  const pieces: THREE.BufferGeometry[] = [];
  for (let i = 1; i <= GRILLE_LOUVRES; i++) {
    pieces.push(transformGeometry(new THREE.BoxGeometry(innerW, 1.6, 4), {
      x: width / 2,
      y: (height * i) / (GRILLE_LOUVRES + 1),
      z: 0,
      rx: GRILLE_LOUVRE_TILT_RADIANS,
    }));
  }
  for (const frac of [0.33, 0.66]) {
    pieces.push(transformGeometry(new THREE.BoxGeometry(2, innerH, 2), { x: width * frac, y: height / 2, z: -1.5 }));
  }
  return mergePieces(pieces, false);
}

/**
 * The doors, fire shutters and duct grilles of Base Militar. Static parts are merged and shared across barriers of the
 * same shape, lamps update in place without lights or per-frame allocations, and unchanged barriers are skipped.
 */
export class BarrierView {
  readonly group = new THREE.Group();
  private readonly rigs: BarrierRig[];
  private readonly sharedGeometries = new Map<string, THREE.BufferGeometry>();
  private readonly sharedMaterials = new Map<string, THREE.Material>();
  private readonly lampMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private disposed = false;

  constructor(defs: readonly BarrierDef[]) {
    this.group.name = 'barriers';
    this.rigs = defs.map((def, index) => this.buildBarrier(def, index));
    // Place every barrier in its resting pose before the first snapshot arrives, while leaving caches cold for `update`.
    for (const rig of this.rigs) {
      const rest = restingBarrier(rig.def);
      applyOpening(rig, barrierOpening(rig.def, rest, 0));
      rig.lamp.color.setHex(LAMP_COLORS[lampState(rig.def, rest, true)]);
    }
  }

  /** Syncs every barrier's drawn opening and status lamp with the authoritative states at `tick`. */
  update(states: readonly BarrierState[], tick: number, powered: boolean): void {
    for (let i = 0; i < this.rigs.length; i++) {
      const state = states[i];
      if (!state) continue;
      const rig = this.rigs[i];
      const opening = barrierOpening(rig.def, state, tick);
      const lamp = lampState(rig.def, state, powered);
      if (opening === rig.lastOpening && lamp === rig.lastLamp) continue;
      if (opening !== rig.lastOpening) {
        rig.lastOpening = opening;
        applyOpening(rig, opening);
      }
      if (lamp !== rig.lastLamp) {
        rig.lastLamp = lamp;
        rig.lamp.color.setHex(LAMP_COLORS[lamp]);
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    for (const geometry of this.sharedGeometries.values()) geometry.dispose();
    this.sharedGeometries.clear();
    for (const material of this.sharedMaterials.values()) material.dispose();
    this.sharedMaterials.clear();
    for (const lamp of this.lampMaterials) lamp.dispose();
    this.lampMaterials.length = 0;
    for (const texture of this.ownedTextures) texture.dispose();
    this.ownedTextures.length = 0;
    this.rigs.length = 0;
  }

  private geometry(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    const cached = this.sharedGeometries.get(key);
    if (cached) return cached;
    const built = make();
    this.sharedGeometries.set(key, built);
    return built;
  }

  private material<T extends THREE.Material>(key: string, make: () => T): T {
    const cached = this.sharedMaterials.get(key);
    if (cached) return cached as T;
    const built = make();
    this.sharedMaterials.set(key, built);
    return built;
  }

  private createLampMaterial(): THREE.MeshBasicMaterial {
    const lamp = new THREE.MeshBasicMaterial({ color: LAMP_COLORS.off });
    this.lampMaterials.push(lamp);
    return lamp;
  }

  private trackTexture(texture: THREE.Texture | null): THREE.Texture | null {
    if (texture) this.ownedTextures.push(texture);
    return texture;
  }

  private buildBarrier(def: BarrierDef, index: number): BarrierRig {
    const root = new THREE.Group();
    root.name = `barrier-${def.kind}-${index}`;
    root.position.set(def.x, def.y, def.z);
    this.group.add(root);
    if (def.kind === 'grille') return this.buildGrille(def, root);
    if (def.kind === 'fire') return this.buildFire(def, root);
    if (def.kind === 'gate') return this.buildGate(def, root);
    return this.buildSliding(def, root);
  }

  private buildSliding(def: BarrierDef, root: THREE.Group): BarrierRig {
    if (def.along === 'z') root.rotation.y = Math.PI / 2;
    const leafW = Math.max(4, def.width / 2);
    const sizeKey = `${leafW}x${def.height}`;
    const leafMetalMat = this.material('leaf-metal', () => new THREE.MeshStandardMaterial({
      vertexColors: true, metalness: 0.6, roughness: 0.5,
    }));
    const hazardMat = this.material('leaf-hazard', () => {
      const map = this.trackTexture(createHazardTexture());
      return new THREE.MeshStandardMaterial({
        color: LEAF_HAZARD_COLOR,
        ...(map ? { map } : {}),
        metalness: 0.25,
        roughness: 0.55,
      });
    });
    const glassMat = this.material('leaf-glass', () => new THREE.MeshStandardMaterial({
      color: LEAF_GLASS_COLOR, metalness: 0.35, roughness: 0.12,
    }));
    const markMat = typeof document !== 'undefined'
      ? this.material(def.kind === 'auto' ? 'mark-white' : 'mark-lime', () => {
        const color = def.kind === 'auto' ? EITRI_WHITE_COLOR : EITRI_LIME_COLOR;
        // `markTexture()` is a shared cache owned by `uniforms.ts`, so `BarrierView` does not dispose it.
        return new THREE.MeshStandardMaterial({
          map: markTexture(),
          color,
          emissive: color,
          emissiveIntensity: 0.2,
          roughness: 0.8,
          alphaTest: 0.5,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
      })
      : null;

    const makeLeaf = (side: -1 | 1, hasWindow: boolean): THREE.Group => {
      const leaf = new THREE.Group();
      leaf.name = side < 0 ? 'leaf-left' : 'leaf-right';
      const sideKey = `${side < 0 ? 'L' : 'R'}:${sizeKey}`;

      const metal = new THREE.Mesh(
        this.geometry(`leaf-metal:${sideKey}`, () => buildLeafMetal(side, leafW, def.height, hasWindow)),
        leafMetalMat,
      );
      metal.name = 'leaf-metal';
      metal.castShadow = true;
      metal.receiveShadow = true;
      leaf.add(metal);

      const hazard = new THREE.Mesh(
        this.geometry(`leaf-hazard:${sideKey}`, () => buildLeafHazard(side, leafW, def.height)),
        hazardMat,
      );
      hazard.name = 'leaf-hazard';
      hazard.receiveShadow = true;
      leaf.add(hazard);

      if (hasWindow) {
        const glass = new THREE.Mesh(
          this.geometry(`leaf-glass:${sideKey}`, () => buildLeafGlass(side, leafW, def.height)),
          glassMat,
        );
        glass.name = 'leaf-glass';
        glass.receiveShadow = true;
        leaf.add(glass);
      }

      if (markMat) {
        const mark = new THREE.Mesh(
          this.geometry(`leaf-mark:${sideKey}`, () => buildLeafMark(side, leafW, def.height)),
          markMat,
        );
        mark.name = 'eitri-mark';
        leaf.add(mark);
      }

      root.add(leaf);
      return leaf;
    };

    const left = makeLeaf(-1, true);
    const right = makeLeaf(1, false);
    const lamp = this.createLampMaterial();

    if (def.kind === 'auto') {
      const sensorMat = this.material('sensor-body', () => new THREE.MeshStandardMaterial({
        color: SENSOR_BODY_COLOR, metalness: 0.35, roughness: 0.55,
      }));
      // Stand proud of the 4.2-unit lintel hazard stripes on room walls while remaining embedded in plain walls.
      const sensorHousing = new THREE.Mesh(
        this.geometry('auto-sensor', () => buildWallBoxPair(26, 8, 6, 0, 2.4, ROOM_WALL_HALF_UNITS)),
        sensorMat,
      );
      sensorHousing.name = 'auto-sensor';
      sensorHousing.position.set(0, def.height + 7, 0);
      sensorHousing.receiveShadow = true;
      root.add(sensorHousing);

      const lampMesh = new THREE.Mesh(
        this.geometry('auto-lamp', () => buildWallBoxPair(14, 3, 0.6, 0, 5.7, ROOM_WALL_HALF_UNITS)),
        lamp,
      );
      lampMesh.name = 'lamp';
      lampMesh.position.set(0, def.height + 7, 0);
      root.add(lampMesh);
    } else {
      const halfWall = def.kind === 'panel' ? BUNKER_WALL_HALF_UNITS : ROOM_WALL_HALF_UNITS;
      const panelX = def.width / 2 + PANEL_SIDE_OFFSET_UNITS;
      const panelY = Math.min(PANEL_HEIGHT_UNITS, def.height * 0.5);
      const panelMat = this.material('panel-body', () => new THREE.MeshStandardMaterial({
        vertexColors: true, metalness: 0.5, roughness: 0.52,
      }));
      const bodyGeo = def.kind === 'panel'
        ? this.geometry(`keypad:${halfWall}`, () => buildKeypadBody(halfWall))
        : this.geometry(`card-reader:${halfWall}`, () => buildCardReaderBody(halfWall));
      const bodyMesh = new THREE.Mesh(bodyGeo, panelMat);
      bodyMesh.name = def.kind === 'panel' ? 'keypad' : 'card-reader';
      bodyMesh.position.set(panelX, panelY, 0);
      bodyMesh.receiveShadow = true;
      root.add(bodyMesh);

      if (def.kind === 'card') {
        const card = def.card ?? 'blue';
        const stripeMat = this.material(`card-stripe:${card}`, () => new THREE.MeshBasicMaterial({ color: CARD_COLORS[card] }));
        const stripeMesh = new THREE.Mesh(
          this.geometry(`card-stripe-geo:${halfWall}`, () => buildWallBoxPair(8.6, 2, 0.8, -7, 4.4, halfWall)),
          stripeMat,
        );
        stripeMesh.name = 'card-stripe';
        stripeMesh.position.set(panelX, panelY, 0);
        root.add(stripeMesh);
      }

      const lampY = def.kind === 'panel' ? 7.4 : 7.2;
      const lampMesh = new THREE.Mesh(
        this.geometry(`panel-lamp:${halfWall}:${lampY}`, () => buildWallBoxPair(2.6, 1.4, 0.6, lampY, 4.3, halfWall)),
        lamp,
      );
      lampMesh.name = 'lamp';
      lampMesh.position.set(panelX, panelY, 0);
      root.add(lampMesh);
    }

    return {
      motion: 'slide',
      def,
      left,
      right,
      lamp,
      lastOpening: Number.NaN,
      lastLamp: null,
    };
  }

  private buildGate(def: BarrierDef, root: THREE.Group): BarrierRig {
    if (def.along === 'z') root.rotation.y = Math.PI / 2;
    const leafW = def.width / 2;
    const metal = this.material('gate-metal', () => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.6 }));
    const [left, right] = ([-1, 1] as const).map((side) => {
      const leaf = new THREE.Group();
      leaf.name = side < 0 ? 'leaf-left' : 'leaf-right';
      const body = new THREE.Mesh(this.geometry(`gate-leaf:${side}`, () => buildGateLeaf(side, leafW, def.height)), metal);
      body.name = 'gate-leaf';
      body.castShadow = true;
      body.receiveShadow = true;
      leaf.add(body);
      if (typeof document !== 'undefined') {
        const mark = new THREE.Mesh(this.geometry(`gate-mark:${side}`, () => buildGateMark(side, leafW, def.height)),
          this.material('gate-mark', () => new THREE.MeshStandardMaterial({ map: markTexture(), color: EITRI_LIME_COLOR, roughness: 0.8, alphaTest: 0.5 })));
        mark.name = 'eitri-mark';
        leaf.add(mark);
      }
      root.add(leaf);
      return leaf;
    });
    const lamp = this.createLampMaterial();
    const panelX = def.width / 2 + PANEL_SIDE_OFFSET_UNITS;
    const keypad = new THREE.Mesh(this.geometry('gate-keypad', () => buildKeypadBody(GATE_PILLAR_HALF_UNITS)),
      this.material('panel-body', () => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.52 })));
    keypad.name = 'keypad';
    const lampMesh = new THREE.Mesh(this.geometry('gate-lamp', () => buildWallBoxPair(2.6, 1.4, 0.6, 7.4, 4.3, GATE_PILLAR_HALF_UNITS)), lamp);
    lampMesh.name = 'lamp';
    for (const mesh of [keypad, lampMesh]) {
      mesh.position.set(panelX, PANEL_HEIGHT_UNITS, 0);
      root.add(mesh);
    }
    return { motion: 'slide', def, left, right, lamp, lastOpening: Number.NaN, lastLamp: null };
  }

  private buildFire(def: BarrierDef, root: THREE.Group): BarrierRig {
    if (def.along === 'z') root.rotation.y = Math.PI / 2;
    const sizeKey = `${def.width}x${def.height}`;
    const shutterMat = this.material('fire-shutter', () => new THREE.MeshStandardMaterial({
      vertexColors: true, metalness: 0.5, roughness: 0.55,
    }));
    const headerMat = this.material('fire-header', () => new THREE.MeshStandardMaterial({
      color: SHUTTER_DARK_RED, metalness: 0.4, roughness: 0.55,
    }));

    const shutter = new THREE.Group();
    shutter.name = 'shutter';
    const slats = new THREE.Mesh(
      this.geometry(`fire-slats:${sizeKey}`, () => buildFireShutterGeometry(def.width, def.height)),
      shutterMat,
    );
    slats.name = 'shutter-slats';
    slats.castShadow = true;
    slats.receiveShadow = true;
    shutter.add(slats);
    root.add(shutter);

    const header = new THREE.Mesh(
      this.geometry(`fire-header:${sizeKey}`, () => buildWallBoxPair(Math.max(4, def.width - 1), 14, 6, def.height + 9, 2.4, ROOM_WALL_HALF_UNITS)),
      headerMat,
    );
    header.name = 'fire-header';
    header.receiveShadow = true;
    root.add(header);

    if (typeof document !== 'undefined') {
      const stencilMat = this.material('fire-stencil', () => {
        const map = this.trackTexture(createFireStencilTexture());
        return new THREE.MeshStandardMaterial({
          ...(map ? { map } : {}),
          transparent: true,
          depthWrite: false,
          roughness: 0.9,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
      });
      const stencil = new THREE.Mesh(
        this.geometry(`fire-stencil:${sizeKey}`, () => buildFireStencilGeometry(def.width, def.height, ROOM_WALL_HALF_UNITS)),
        stencilMat,
      );
      stencil.name = 'fire-stencil';
      root.add(stencil);
    }

    const lamp = this.createLampMaterial();
    const lampMesh = new THREE.Mesh(
      this.geometry(`fire-lamp:${def.height}`, () => buildWallBoxPair(16, 2, 0.6, def.height + 4, 5.7, ROOM_WALL_HALF_UNITS)),
      lamp,
    );
    lampMesh.name = 'lamp';
    root.add(lampMesh);

    return {
      motion: 'roll',
      def,
      shutter,
      travel: Math.max(0, def.height - SHUTTER_LIP_UNITS),
      lamp,
      lastOpening: Number.NaN,
      lastLamp: null,
    };
  }

  private buildGrille(def: BarrierDef, root: THREE.Group): BarrierRig {
    // Preview grilles run along local +x from the hinge and swing into +z; turning by -PI/2 aligns `along: 'z'` with the duct mouth.
    root.rotation.y = def.swingYaw ?? (def.along === 'z' ? -Math.PI / 2 : 0);
    const grilleH = Math.max(8, def.height - GRILLE_CLEARANCE_UNITS * 2);
    const sizeKey = `${def.width}x${grilleH}`;
    const frameMat = this.material('grille-frame', () => new THREE.MeshStandardMaterial({
      color: GRILLE_FRAME_COLOR, metalness: 0.5, roughness: 0.5,
    }));
    const louvreMat = this.material('grille-louvre', () => new THREE.MeshStandardMaterial({
      color: GRILLE_LOUVRE_COLOR, metalness: 0.7, roughness: 0.35,
    }));

    const hinge = new THREE.Group();
    hinge.name = 'grille-hinge';
    hinge.position.set(-def.width / 2, GRILLE_CLEARANCE_UNITS, 0);
    root.add(hinge);

    const frame = new THREE.Mesh(
      this.geometry(`grille-frame:${sizeKey}`, () => buildGrilleFrameGeometry(def.width, grilleH)),
      frameMat,
    );
    frame.name = 'grille-frame';
    frame.castShadow = true;
    frame.receiveShadow = true;
    hinge.add(frame);

    const louvres = new THREE.Mesh(
      this.geometry(`grille-louvres:${sizeKey}`, () => buildGrilleLouvresGeometry(def.width, grilleH)),
      louvreMat,
    );
    louvres.name = 'grille-louvres';
    louvres.castShadow = true;
    louvres.receiveShadow = true;
    hinge.add(louvres);

    const lamp = this.createLampMaterial();
    const lampMesh = new THREE.Mesh(
      this.geometry('grille-lamp', () => new THREE.BoxGeometry(2.4, 1.4, 6.6)),
      lamp,
    );
    lampMesh.name = 'lamp';
    lampMesh.position.set(Math.max(4, def.width - 7), grilleH / 2 + 1, 0);
    hinge.add(lampMesh);

    return {
      motion: 'swing',
      def,
      hinge,
      lamp,
      lastOpening: Number.NaN,
      lastLamp: null,
    };
  }
}
