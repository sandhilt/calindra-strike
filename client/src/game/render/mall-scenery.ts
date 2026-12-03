import {
  RECYCLE_BIN_DEPTH_UNITS, RECYCLE_BIN_HEIGHT_UNITS, RECYCLE_BIN_WIDTH_UNITS,
  SALE_EASEL_DEPTH_UNITS, SALE_EASEL_WIDTH_UNITS, SALE_SLOT_MS, TICK_MS, saleOn, type MapProp,
} from '@calindra-strike/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawBlackFridayRibbon } from '../laptop/draw.ts';
import { drawEaselFace, drawEaselRibbon, EASEL_FACE_PX, EASEL_RIBBON_PX } from './easel-art.ts';
import { signCanvas } from './store-signs.ts';
import type { Parts } from './prop-parts.ts';
import type { PropGroup } from './props.ts';
import { canvasTexture } from './textures.ts';

type Easel = Extract<MapProp, { kind: 'saleEasel' }>;
type Ribbon = Extract<MapProp, { kind: 'saleRibbon' }>;
type Bin = Extract<MapProp, { kind: 'recycleBin' }>;

const EASEL_PANEL_HEIGHT = 40;
const EASEL_PRINT_WIDTH_UNITS = 28;
const EASEL_PRINT_HEIGHT_UNITS = 32;
const EASEL_RIBBON_HEIGHT_UNITS = EASEL_PRINT_HEIGHT_UNITS * EASEL_RIBBON_PX / EASEL_FACE_PX;
/**
 * How far the printed face floats off the panel, and the ribbon off the print. A 24 bit depth buffer from 1 to 12000 units
 * resolves about 0.06 units at 1000 and 0.25 at 2000, so a smaller gap flickers from across the mall; the polygon offsets
 * below settle what a gap cannot.
 */
export const EASEL_PRINT_LIFT_UNITS = 0.3;
export const EASEL_RIBBON_LIFT_UNITS = 0.3;
const EASEL_PANEL_THICKNESS_UNITS = 2;
const EASEL_FRAME = 0x242126;
const BIN_WOOD = 0x97643c;
const BIN_STEEL = 0xb8c0c7;
const BIN_INTERIOR = 0x262723;

/** The print (and the ribbon over it, with a stronger pull) always wins the depth test against the surface it lies on. */
function printedMesh(planes: THREE.PlaneGeometry[], texture: THREE.CanvasTexture): THREE.Mesh {
  const geometry = mergeGeometries(planes);
  for (const plane of planes) plane.dispose();
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map: texture, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
}

function label(ctx: CanvasRenderingContext2D, text: string, y: number, size: number, color: string, x = 64): void {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
}

function atlasRow(plane: THREE.PlaneGeometry, row: number, rows: number): void {
  const uv = plane.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - (0.02 + 0.96 * uv.getY(i))) / rows);
}

export function buildSaleEasels(items: readonly Easel[], statics: Parts): PropGroup | null {
  if (!items.length) return null;
  const brands = [...new Map(items.map(({ brand, percent }) => [brand, percent]))];
  const texture = canvasTexture(EASEL_FACE_PX, (ctx) => {
    brands.forEach(([brand, percent], row) => {
      ctx.save();
      ctx.translate(0, row * EASEL_FACE_PX);
      drawEaselFace(ctx, brand, percent, signCanvas(brand));
      ctx.restore();
    });
  }, false, EASEL_FACE_PX, EASEL_FACE_PX * brands.length);
  const ribbon = canvasTexture(EASEL_FACE_PX, drawEaselRibbon, false, EASEL_FACE_PX, EASEL_RIBBON_PX);

  const planes: THREE.PlaneGeometry[] = [];
  const instances: SaleRibbonInstance[] = [];
  const halfSpread = SALE_EASEL_DEPTH_UNITS / 2 - 1;
  const angle = Math.asin(halfSpread / EASEL_PANEL_HEIGHT);
  const middleY = Math.cos(angle) * EASEL_PANEL_HEIGHT / 2 + Math.sin(angle);
  const ribbonOffset = new THREE.Matrix4().makeTranslation(
    0, (EASEL_PRINT_HEIGHT_UNITS - EASEL_RIBBON_HEIGHT_UNITS) / 2, EASEL_RIBBON_LIFT_UNITS,
  );
  const ribbonScale = new THREE.Matrix4().makeScale(EASEL_PRINT_WIDTH_UNITS, EASEL_RIBBON_HEIGHT_UNITS, 1);
  for (const { x, y, z, yaw, brand } of items) {
    statics.at(x, y, z, yaw);
    const world = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    const row = brands.findIndex(([key]) => key === brand);
    for (const side of [-1, 1]) {
      const tilt = -side * angle;
      const middleZ = side * halfSpread / 2;
      statics.box(SALE_EASEL_WIDTH_UNITS, EASEL_PANEL_HEIGHT, EASEL_PANEL_THICKNESS_UNITS, EASEL_FRAME,
        { x: 0, y: middleY, z: middleZ, rot: [tilt, 0, 0] });
      // Along the panel's own normal, so the tilt does not eat into the gap.
      const reach = EASEL_PANEL_THICKNESS_UNITS / 2 + EASEL_PRINT_LIFT_UNITS;
      const face = new THREE.Matrix4().makeRotationX(tilt)
        .multiply(new THREE.Matrix4().makeRotationY(side < 0 ? Math.PI : 0))
        .setPosition(0, middleY - side * Math.sin(tilt) * reach, middleZ + side * Math.cos(tilt) * reach)
        .premultiply(world);
      const plane = new THREE.PlaneGeometry(EASEL_PRINT_WIDTH_UNITS, EASEL_PRINT_HEIGHT_UNITS);
      atlasRow(plane, row, brands.length);
      plane.applyMatrix4(face);
      planes.push(plane);
      instances.push({ brand, matrix: face.multiply(ribbonOffset).multiply(ribbonScale) });
    }
  }
  const overlay = saleRibbonBatch('sale-easel-ribbons', instances, ribbon);
  const object = new THREE.Group();
  object.add(printedMesh(planes, texture), overlay.object);
  return { ...overlay, object };
}

export function buildRecycleBins(items: readonly Bin[], statics: Parts): THREE.Mesh | null {
  if (!items.length) return null;
  const texture = canvasTexture(128, (ctx) => {
    ctx.fillStyle = '#cbd2d9';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#ecf0f3';
    ctx.fillRect(0, 0, 128, 5);
    ctx.fillRect(0, 64, 128, 5);
    label(ctx, 'ORGÂNICO', 29, 19, '#262723');
    label(ctx, 'SOBRA DE ALIMENTOS', 49, 10, '#34362e');
    label(ctx, '♻', 86, 22, '#13653b', 17);
    label(ctx, 'RECICLÁVEL', 87, 15, '#20382b', 76);
    label(ctx, 'PAPEL', 110, 8, '#144b97', 17);
    label(ctx, 'PLÁSTICO', 110, 8, '#9e2027', 49);
    label(ctx, 'METAL', 110, 8, '#775400', 83);
    label(ctx, 'VIDRO', 110, 8, '#13653b', 113);
  }, false);
  const planes: THREE.PlaneGeometry[] = [];
  const width = RECYCLE_BIN_WIDTH_UNITS;
  const depth = RECYCLE_BIN_DEPTH_UNITS;
  const height = RECYCLE_BIN_HEIGHT_UNITS;
  const lidY = height - 5;
  for (const { x, y, z, yaw } of items) {
    statics.at(x, y, z, yaw);
    statics.box(width, 28, depth, BIN_WOOD, { x: 0, y: 16, z: 0 });
    statics.box(width, 2, depth, BIN_STEEL, { x: 0, y: 1, z: 0 });
    statics.box(width - 2, 1, depth - 2, BIN_INTERIOR, { x: 0, y: 30.5, z: 0 });
    for (const side of [-1, 1]) {
      statics.box(width, 12, 6, BIN_WOOD, { x: 0, y: 36, z: side * (depth / 2 - 3) });
      statics.box(width, 2, 7, BIN_STEEL, { x: 0, y: lidY, z: side * (depth / 2 - 3.5) });
      statics.box(3, 12, depth - 12, BIN_WOOD, { x: side * (width / 2 - 1.5), y: 36, z: 0 });
      statics.box(4, 2, depth - 14, BIN_STEEL, { x: side * (width / 2 - 2), y: lidY, z: 0 });
    }
    statics.box(4, 12, depth - 12, BIN_WOOD, { x: 0, y: 36, z: 0 });
    statics.box(5, 2, depth - 14, BIN_STEEL, { x: 0, y: lidY, z: 0 });
    for (const side of [-1, 1]) {
      const panelX = -side * width / 4;
      for (const foot of [-1, 1]) statics.box(2, 3, 3, BIN_STEEL, { x: panelX + foot * 5, y: height - 2.5, z: 12 });
      statics.box(12, 2, 3, BIN_STEEL, { x: panelX, y: height - 1, z: 12 });
      const plane = new THREE.PlaneGeometry(26, 13);
      atlasRow(plane, side < 0 ? 0 : 1, 2);
      plane.rotateY(Math.PI);
      plane.translate(panelX, 31, -depth / 2 - EASEL_PRINT_LIFT_UNITS);
      plane.rotateY(yaw);
      plane.translate(x, y, z);
      planes.push(plane);
    }
  }
  return printedMesh(planes, texture);
}

export function buildSaleRibbons(items: readonly Ribbon[]): PropGroup | null {
  if (!items.length) return null;
  const texture = canvasTexture(512, (ctx) => drawBlackFridayRibbon(ctx, 512, 64, 0, 'storefront'), false, 512, 64);
  const instances = items.map(({ x, y, z, yaw, width, height, brand }) => ({
    brand,
    matrix: new THREE.Matrix4().makeRotationY(Math.PI + yaw).scale(new THREE.Vector3(width, height, 1)).setPosition(x, y, z),
  }));
  return saleRibbonBatch('sale-ribbons', instances, texture);
}

interface SaleRibbonInstance {
  brand: Ribbon['brand'];
  matrix: THREE.Matrix4;
}

function saleRibbonBatch(name: string, instances: readonly SaleRibbonInstance[], texture: THREE.CanvasTexture): PropGroup {
  const material = new THREE.MeshBasicMaterial({ map: texture, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, instances.length);
  mesh.name = name;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  let lastSlot = NaN;
  const update = (_dt: number, serverTick: number) => {
    const serverMs = serverTick * TICK_MS;
    const slot = Math.floor(serverMs / SALE_SLOT_MS);
    if (slot === lastSlot) return;
    lastSlot = slot;
    mesh.count = 0;
    for (const { brand, matrix } of instances) {
      if (saleOn(brand, serverMs)) mesh.setMatrixAt(mesh.count++, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };
  update(0, 0);
  return { object: mesh, update, setQuality() {} };
}
