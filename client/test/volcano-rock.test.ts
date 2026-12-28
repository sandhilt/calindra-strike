import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { basaltMaterial, remakeVolcanoSurfaces, type VolcanoSurface } from '../src/game/render/volcano-rock.ts';
import { rainReach } from '../src/game/render/rain-wet.ts';
import { WetGround } from '../src/game/render/wet-ground.ts';
import type { LavaDetail } from '../src/game/render/volcano-lava.ts';

// The chunks the basalt and the wet hook splice into, as three's standard fragment and vertex shaders name them.
const VERTEX_STUB = '#include <project_vertex>\n';
const FRAGMENT_STUB = '#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <emissivemap_fragment>\n';

/** The shader text the material composes when three compiles it, without a GL context. */
function compose(material: THREE.MeshStandardMaterial): { vertex: string; fragment: string } {
  const shader = { uniforms: {}, vertexShader: VERTEX_STUB, fragmentShader: FRAGMENT_STUB };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
  return { vertex: shader.vertexShader, fragment: shader.fragmentShader };
}

const names = (glsl: string, pattern: RegExp): string[] => [...glsl.matchAll(pattern)].map((m) => m[1]);
const duplicates = (list: readonly string[]): string[] => list.filter((name, i) => list.indexOf(name) !== i);

const declared = (glsl: string): Set<string> => new Set([
  ...names(glsl, /^\s*(?:uniform|varying)\s+\w+\s+(\w+)\s*;/gm),
  ...names(glsl, /^(?:float|int|bool|vec[234]|mat[234]|void)\s+(\w+)\s*\(/gm),
  ...names(glsl, /^\s*#define\s+(\w+)/gm),
]);

/** Checks what the GLSL compiler would reject here: a name declared twice, a macro read in #if but never defined, and a used name with no declaration. */
function assertComposes(glsl: string, used: readonly string[]): void {
  const decls = [...names(glsl, /^\s*(?:uniform|varying)\s+\w+\s+(\w+)\s*;/gm), ...names(glsl, /^(?:float|int|bool|vec[234]|mat[234]|void)\s+(\w+)\s*\(/gm)];
  assert.deepEqual(duplicates(decls), [], 'declared twice');
  const defines = new Set(names(glsl, /^\s*#define\s+(\w+)/gm));
  for (const line of glsl.matchAll(/^\s*#(?:if|elif)\s+(.*)$/gm)) {
    for (const id of line[1].match(/[A-Za-z_]\w*/g) ?? []) {
      if (id !== 'defined') assert.ok(defines.has(id), `#if reads ${id}, which is not defined`);
    }
  }
  const known = declared(glsl);
  for (const name of used) assert.ok(known.has(name), `${name} is used but not declared`);
}

const BASALT_USES = ['uPixelScale', 'uSeam', 'vVolWorld', 'vVolNormal', 'vVolDist', 'rockColour', 'magmaRamp', 'ashNoise', 'ashBand', 'lavaColour'];
const WET_USES = ['wetSoot', 'wetVent', 'wetReach', 'wetGrid', 'wetNoise', 'wetOpen', 'vWetPosition', 'vWetNormal', 'wetness', 'snowCover'];
const DETAILS: readonly LavaDetail[] = [0, 1, 2];

describe('the basalt rock shader', () => {
  for (const detail of DETAILS) {
    it(`composes on its own at detail ${detail}`, () => {
      const { fragment, vertex } = compose(basaltMaterial(detail));
      if (detail === 0) {
        // The performance tier keeps the plain charcoal: no hook at all.
        assert.equal(fragment, FRAGMENT_STUB);
        return;
      }
      assertComposes(fragment, BASALT_USES);
      assert.match(fragment, new RegExp(`#define LAVA_DETAIL ${detail}\\b`));
      assert.ok(vertex.includes('vVolWorld'));
    });

    it(`composes with the wet and soot hook at detail ${detail}`, () => {
      const material = basaltMaterial(detail);
      const reach = rainReach([], { minX: -200, maxX: 200, minZ: -200, maxZ: 200 });
      new WetGround(reach, [material], false);
      const { fragment } = compose(material);
      assertComposes(fragment, detail === 0 ? WET_USES : [...BASALT_USES, ...WET_USES]);
    });
  }
});

describe('a tier change on a built map', () => {
  it('replaces the volcano materials, disposes the old ones, and takes the wet hook again', () => {
    const materials = new Map<string, THREE.Material>();
    const surfaces: VolcanoSurface[] = (['lava', 'basalt'] as const).map((look) => ({ look, mesh: new THREE.Mesh() }));
    remakeVolcanoSurfaces(surfaces, materials, 2);
    let disposed = 0;
    for (const material of materials.values()) material.addEventListener('dispose', () => disposed++);
    remakeVolcanoSurfaces(surfaces, materials, 0);
    assert.equal(disposed, 2);
    for (const { look, mesh } of surfaces) assert.equal(mesh.material, materials.get(look));
    assert.equal((surfaces[0].mesh.material as THREE.ShaderMaterial).defines.LAVA_DETAIL, 0);
    const basalt = surfaces[1].mesh.material as THREE.MeshStandardMaterial;
    assert.equal(compose(basalt).fragment, FRAGMENT_STUB, 'plain charcoal');
    new WetGround(rainReach([], { minX: -200, maxX: 200, minZ: -200, maxZ: 200 }), materials.values(), false);
    assertComposes(compose(basalt).fragment, WET_USES);
  });
});
