import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import type { BarrierDef, CardId } from '@calindra-strike/shared';
import { CARD_META } from '../base/texts.ts';

const SIGN_WIDTH_UNITS = 80;
const SIGN_HEIGHT_UNITS = 16;
/** From the top of the doorway to the middle of the sign: over the hazard stripe and under the roof (units). */
const SIGN_RISE_UNITS = 24;
/** The Sandbox ceiling is 18 units over its doorway, so its sign hangs right on the edge (units). */
const LOW_CEILING_RISE_UNITS: Partial<Record<CardId, number>> = { sandbox: 9.5 };
/** From the middle of the wall, 11.2 units thick each way, to the face of the sign (units). */
const SIGN_OUT_UNITS = 13;
const TILE_WIDTH_PX = 640;
const TILE_HEIGHT_PX = 128;

type CardDoor = BarrierDef & { readonly card: CardId };
const asksForCard = (door: BarrierDef): door is CardDoor => door.card !== undefined;

/** "da enfermaria" as the sign writes it: ENFERMARIA. */
export const signTitle = (name: string): string => name.replace(/^d[oae]s? /, '').toUpperCase();

/** One tile: the card's colour and symbol on the left, the room and the card it asks for beside them. */
function drawTile(g: CanvasRenderingContext2D, { name, card }: CardDoor, top: number): void {
  const { colour, symbol, name: cardName } = CARD_META[card];
  g.fillStyle = '#12181a';
  g.fillRect(0, top, TILE_WIDTH_PX, TILE_HEIGHT_PX);
  g.fillStyle = colour;
  g.fillRect(0, top, TILE_HEIGHT_PX, TILE_HEIGHT_PX);
  g.fillRect(0, top + TILE_HEIGHT_PX - 12, TILE_WIDTH_PX, 12);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.font = '700 92px Arial, sans-serif';
  g.fillText(symbol, 64, top + 92);
  g.textAlign = 'left';
  g.font = '700 58px "Saira Condensed", "Arial Narrow", Arial, sans-serif';
  g.fillText(signTitle(name), 150, top + 58, 470);
  g.font = '600 42px Barlow, Arial, sans-serif';
  g.fillText(`Cartão ${cardName}`, 150, top + 102, 470);
}

function drawAtlas(tiles: readonly CardDoor[]): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = TILE_WIDTH_PX;
  canvas.height = TILE_HEIGHT_PX * tiles.length;
  const g = canvas.getContext('2d');
  if (!g) return null;
  tiles.forEach((door, i) => drawTile(g, door, i * TILE_HEIGHT_PX));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * A sign over both sides of every door that asks for a card, readable from across the yard. One draw call: the rooms share
 * an atlas with one tile per name. It shines by itself, so a blackout leaves it readable.
 */
export class DoorSignsView {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(barriers: readonly BarrierDef[]) {
    const doors = barriers.filter(asksForCard);
    const tiles = doors.filter((door, i) => doors.findIndex((other) => other.name === door.name) === i);
    const faces = doors.flatMap((door) => {
      const tile = tiles.findIndex(({ name }) => name === door.name);
      const front = door.along === 'x' ? 0 : Math.PI / 2;
      return [front, front + Math.PI].map((yaw) => {
        const face = new THREE.PlaneGeometry(SIGN_WIDTH_UNITS, SIGN_HEIGHT_UNITS);
        const uv = face.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (tile + 1 - uv.getY(i)) / tiles.length);
        return face.rotateY(yaw).translate(
          door.x + Math.sin(yaw) * SIGN_OUT_UNITS, door.y + door.height + (LOW_CEILING_RISE_UNITS[door.card] ?? SIGN_RISE_UNITS), door.z + Math.cos(yaw) * SIGN_OUT_UNITS,
        );
      });
    });
    const merged = mergeGeometries(faces, false);
    for (const face of faces) face.dispose();
    if (!merged) throw new Error('No card door to sign');
    this.mesh = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ map: drawAtlas(tiles) }));
    this.mesh.name = 'door-signs';
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
  }
}
