import { supplyKindAt, type SupplyKind, type SupplyPoint } from '@calindra-strike/shared';
import * as THREE from 'three';
import { EMPTY_SUPPLY_COLOR, SUPPLY_LOOKS, type SupplyLook } from './supply-look.ts';

const CRATE_UNITS = 30;
const HOVER_UNITS = 38;
const BOB_UNITS = 4;
const BEAM_UNITS = 140;
const RIBBON_UNITS = 7;
const KINDS: readonly SupplyKind[] = ['standard', 'blackFriday'];

function crateTexture(look: SupplyLook): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = look.crateCss;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = look.dotCss;
  for (let y = 12; y < 128; y += 24) for (let x = (y / 24) % 2 ? 12 : 0; x < 128; x += 24) g.fillRect(x + 6, y, 6, 6);
  g.fillStyle = '#ffc933';
  g.fillRect(54, 0, 20, 128);
  g.fillRect(0, 54, 128, 20);
  g.fillStyle = '#e0a800';
  g.fillRect(54, 54, 20, 20);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The materials one box kind is drawn with. Built once per kind, swapped onto the stands. */
interface KindMaterials {
  readonly texture: THREE.CanvasTexture;
  readonly crate: THREE.MeshStandardMaterial;
  readonly ribbon: THREE.MeshStandardMaterial;
  readonly beam: THREE.MeshBasicMaterial;
}

function materialsOf(look: SupplyLook): KindMaterials {
  const texture = crateTexture(look);
  return {
    texture,
    crate: new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.6 }),
    ribbon: new THREE.MeshStandardMaterial({ color: look.ribbon, emissive: look.ribbon, emissiveIntensity: 0.3, roughness: 0.4 }),
    beam: new THREE.MeshBasicMaterial({ color: look.glow, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  };
}

interface Stand {
  readonly crate: THREE.Group;
  readonly body: THREE.Mesh;
  readonly ribbons: readonly THREE.Mesh[];
  readonly ring: THREE.MeshBasicMaterial;
  readonly beam: THREE.Mesh;
  kind: SupplyKind;
}

/**
 * The supply stands of a map: a gift box hovering over each stand while it is full, with a short beam and a lit ring on
 * the floor. The usual box is pink, the Black Friday box black with gold; the kind of each stand comes from the server
 * clock (`supplyKindAt`), so no message is needed. The box is gone once taken and the dull ring marks the refill. A few
 * meshes per stand, so every graphics tier draws them.
 */
export class SuppliesView {
  readonly group = new THREE.Group();
  private readonly stands: Stand[];
  private readonly materials: Record<SupplyKind, KindMaterials> = {
    standard: materialsOf(SUPPLY_LOOKS.standard),
    blackFriday: materialsOf(SUPPLY_LOOKS.blackFriday),
  };

  constructor(private readonly points: readonly SupplyPoint[]) {
    this.stands = points.map((p) => {
      const body = new THREE.Mesh(new THREE.BoxGeometry(CRATE_UNITS, CRATE_UNITS, CRATE_UNITS));
      body.castShadow = true;
      const ribbons = this.bow();
      const crate = new THREE.Group();
      crate.add(body, ...ribbons);
      const ringMaterial = new THREE.MeshBasicMaterial({ color: SUPPLY_LOOKS.standard.glow, transparent: true, opacity: 0.7, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(34, 42, 32), ringMaterial);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, p.y + 11.5, p.z);
      const beamGeometry = new THREE.CylinderGeometry(12, 20, BEAM_UNITS, 12, 1, true);
      beamGeometry.translate(0, BEAM_UNITS / 2, 0);
      const beam = new THREE.Mesh(beamGeometry);
      beam.position.set(p.x, p.y + 11, p.z);
      this.group.add(crate, ring, beam);
      const stand: Stand = { crate, body, ribbons, ring: ringMaterial, beam, kind: 'standard' };
      this.paint(stand, this.materials.standard);
      return stand;
    });
  }

  /** Two loops and a knot on the lid, each a ribbon-coloured piece. */
  private bow(): THREE.Mesh[] {
    const top = CRATE_UNITS / 2;
    const loops = [-1, 1].map((side) => {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(6, RIBBON_UNITS / 3, 6, 14));
      loop.position.set(side * 6, top + 5, 0);
      loop.rotation.set(0, 0, side * 0.6);
      return loop;
    });
    const knot = new THREE.Mesh(new THREE.BoxGeometry(RIBBON_UNITS, RIBBON_UNITS, RIBBON_UNITS));
    knot.position.y = top + 3;
    return [...loops, knot];
  }

  /** `full[i]` says whether stand `i` can be taken now; `serverMs` picks each stand's box kind. */
  update(full: readonly boolean[], serverMs: number, elapsed: number): void {
    this.points.forEach((p, i) => {
      const stand = this.stands[i];
      const kind = supplyKindAt(serverMs, i);
      if (stand.kind !== kind) {
        this.paint(stand, this.materials[kind]);
        stand.kind = kind;
      }
      const ready = full[i] ?? true;
      stand.beam.visible = ready;
      stand.ring.color.setHex(ready ? SUPPLY_LOOKS[kind].glow : EMPTY_SUPPLY_COLOR);
      stand.ring.opacity = ready ? 0.7 : 0.35;
      stand.crate.visible = ready;
      stand.crate.rotation.y = elapsed * 1.2;
      stand.crate.position.set(p.x, p.y + HOVER_UNITS + Math.sin(elapsed * 2.2) * BOB_UNITS, p.z);
    });
  }

  private paint(stand: Stand, m: KindMaterials): void {
    stand.body.material = m.crate;
    for (const ribbon of stand.ribbons) ribbon.material = m.ribbon;
    stand.beam.material = m.beam;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
    });
    for (const kind of KINDS) {
      const m = this.materials[kind];
      m.crate.dispose();
      m.ribbon.dispose();
      m.beam.dispose();
      m.texture.dispose();
    }
    for (const s of this.stands) s.ring.dispose();
  }
}
