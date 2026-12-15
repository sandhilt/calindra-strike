import type { MapBuilder } from './builder.ts';
import type { Mat } from './types.ts';

/**
 * The forge's own furniture: a furnace with a chimney, an anvil on its stump, a coal bin with barrels, an ingot pile, a
 * smokestack and a workbench, all in one quadrant's frame (it is replayed four times by `b.rotated`). Every piece is
 * cover no taller than a crate stack, or a short chimney, and stays out of the doorways, the plant discs and the
 * stairs, so the routes the bots and the plant sites rely on are the base map's (`shared/test/forja-forge.test.ts`).
 */

/** A hot opening glows warm white, the `lamp` look, so it never reads as the perimeter's `glow` neon. */
const HOT: Mat = 'lamp';
/** Rust brown that multiplies the barrel's metal texture (0xRRGGBB). */
const RUST = 0xc4876a;
/** The brick texture is pale cream; this multiplies it down to furnace red. */
const FURNACE_RED = 0x9a4a36;

interface FurnaceSpec {
  x: number;
  z: number;
}

/** A brick furnace facing +z (toward the yard), a hood over it and a chimney, with its mouth glowing. */
function furnace(b: MapBuilder, { x, z }: FurnaceSpec): void {
  const [w, d, h] = [72, 56, 64];
  b.block(x, z, w, d, h, 'brick', 0, { tint: FURNACE_RED });
  b.block(x, z, 60, 44, 28, 'charcoal', h);
  b.block(x, z, 24, 24, 68, 'charcoal', h + 28);
  b.deco(x - 14, 14, z + d / 2, x + 14, 40, z + d / 2 + 3, HOT);
  b.deco(x - 18, 10, z + d / 2, x + 18, 14, z + d / 2 + 3, 'charcoal');
}

/** An anvil on a stump: low enough to jump onto, which is how it is used as a step. */
function anvil(b: MapBuilder, x: number, z: number): void {
  b.block(x, z, 28, 28, 18, 'wood');
  b.block(x, z, 48, 20, 12, 'metal', 18);
  b.block(x + 30, z, 16, 12, 6, 'metal', 24);
}

/** A bin of coal with two rust barrels beside it. */
function coalBin(b: MapBuilder, x: number, z: number): void {
  b.block(x, z, 64, 48, 32, 'charcoal');
  b.deco(x - 26, 32, z - 18, x + 26, 35, z + 18, 'charcoal', 0x1a1a1a);
  b.block(x + 52, z - 8, 24, 24, 36, 'metal', 0, { tint: RUST });
  b.block(x + 44, z + 24, 24, 24, 36, 'metal', 0, { tint: RUST });
}

/** Three tiers of ingots, 14 units each, so one jump climbs all three. */
function ingotPile(b: MapBuilder, x: number, z: number): void {
  b.block(x, z, 56, 36, 14, 'metal', 0, { tint: 0xd8c9a0 });
  b.block(x, z, 40, 28, 14, 'metal', 14, { tint: 0xd8c9a0 });
  b.block(x, z, 24, 20, 14, 'metal', 28, { tint: 0xd8c9a0 });
}

/** A brick smokestack with a glowing band under its rim. */
function smokestack(b: MapBuilder, x: number, z: number): void {
  b.block(x, z, 40, 40, 144, 'brick', 0, { tint: FURNACE_RED });
  b.deco(x - 22, 112, z - 22, x + 22, 120, z + 22, HOT);
  b.block(x, z, 48, 48, 12, 'charcoal', 144);
}

/** A workbench with a vice and a bellows, for the inside of a warehouse. */
function workbench(b: MapBuilder, x: number, z: number): void {
  b.block(x, z, 112, 40, 36, 'metal', 0, { tint: 0x8d8d95 });
  b.block(x - 36, z, 16, 16, 12, 'charcoal', 36);
  b.block(x + 28, z, 40, 24, 16, 'wood', 36);
}

/** The forge's furniture of one quadrant, in that quadrant's frame (replayed four times by `b.rotated`). */
export function forgeYard(b: MapBuilder): void {
  b.landmark('Fornalha', 740, -640);
  furnace(b, { x: 770, z: -690 });
  anvil(b, 800, -620);
  coalBin(b, 1090, -700);
  ingotPile(b, 1250, -690);
  smokestack(b, 520, -1240);
  workbench(b, 1000, -1170);
}
