import * as THREE from 'three';
import { OUTFITS, REALMS, STANCE, WEAPON, type OutfitId } from '@calindra-strike/shared';
import { Avatar, playerLook, type AvatarPose } from '../game/render/avatar.ts';
import { checkRow, buttonRow, choiceRow, group, row } from '../ui/controls.ts';
import { h } from '../ui/dom.ts';
import { fitDistance, orbitPosition, type InspectView, type Orbit } from './model-inspect.ts';
import { orbitMouse } from './orbit-mouse.ts';
import { DEFAULT_SHEET_REALMS, SHEET_COLUMN_UNITS, SHEET_ROW_UNITS, sheetFigures, type OutfitSheetStart, type SheetSides } from './outfit-sheet.ts';

const FOV_DEGREES = 30;
const BACKGROUND = 0x8d8a83;
/** Turntable speed of every figure (radians per second; tuning value). */
const TURN_RADIANS_PER_SECOND = 0.8;
/** The camera's height over a figure's feet when it looks at one line (units; tuning value). */
const FIGURE_MIDDLE_UNITS = 42;
/** How each view turns the figures: they turn on their feet, so the page never reads backwards. */
const TURNS = { front: 0, perspective: 0.45, back: Math.PI } as const;
type Turn = keyof typeof TURNS;
const STANDING: AvatarPose = { speed: 0, stance: STANCE.STAND, sprinting: false, sliding: false, lean: 0, dropping: false, onGround: true, pitch: 0, protect: false, reloading: false };

/** The match's name tag is wider than a column, so the page draws it smaller (tuning value). */
const TAG_SCALE = 0.36;

function shrinkTag(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.Sprite) node.scale.multiplyScalar(TAG_SCALE);
  });
}

const turnOf = (view: InspectView | null): Turn => (view === 'front' || view === 'back' ? view : 'perspective');

function selectRow<T extends number>(label: string, options: readonly { readonly v: T; readonly label: string }[], value: T, pick: (v: T) => void): HTMLElement {
  const select = h('select', {}, options.map((o) => h('option', { value: String(o.v), text: o.label })));
  select.value = String(value);
  select.addEventListener('change', () => {
    const option = options.find((o) => String(o.v) === select.value);
    if (option) pick(option.v);
  });
  return row(label, select);
}

/**
 * The **trajes** mode of debug: every outfit of `OUTFITS` side by side on the match's own `Avatar`, in the colours of two sides or
 * as free-for-all wears them, to check that a new costume still shows its team from the front and the back.
 */
export function createOutfitGallery(renderer: THREE.WebGLRenderer, environment: THREE.Texture, start: OutfitSheetStart & { readonly view: InspectView | null }, coveredLeftPx: () => number) {
  const scene = new THREE.Scene();
  scene.environment = environment;
  const camera = new THREE.PerspectiveCamera(FOV_DEGREES, 1, 1, 20_000);
  const sun = new THREE.DirectionalLight('#ffffff', 1.8);
  sun.position.set(60, 140, -90);
  // The sun's twin behind the wall, so the back view is lit as the front is.
  const back = new THREE.DirectionalLight('#ffffff', 0.6);
  back.position.set(-60, 90, 90);
  scene.add(new THREE.HemisphereLight('#ffffff', '#555048', 1.2), sun, back);

  let { outfit, vest } = start;
  let teams = start.sides.kind === 'teams';
  let realms: readonly [number, number] = start.sides.kind === 'teams' ? start.sides.realms : DEFAULT_SHEET_REALMS;
  let turn = turnOf(start.view);
  let turntable = false;
  let names = true;
  let spin = 0;
  let covered = 0;
  let fit = 1;
  let orbit: Orbit = { yaw: Math.PI, pitch: 0, distance: 1, target: [0, 0, 0] };
  let avatars: Avatar[] = [];

  const sides = (): SheetSides => (teams ? { kind: 'teams', realms } : { kind: 'ffa' });

  function clear() {
    for (const avatar of avatars) {
      scene.remove(avatar.root);
      avatar.dispose();
    }
    avatars = [];
  }

  function rebuild() {
    clear();
    avatars = sheetFigures({ outfit, sides: sides() }).map((figure) => {
      const avatar = new Avatar(OUTFITS[figure.outfit].name, figure.color, playerLook(figure.outfit, false, figure.teams));
      avatar.setWeapon(WEAPON.RIFLE);
      avatar.setVest(vest);
      avatar.showTag(names);
      shrinkTag(avatar.root);
      avatar.root.position.set(figure.x, figure.y, 0);
      scene.add(avatar.root);
      return avatar;
    });
  }

  /** Puts the whole page, or the one outfit, in the part of the screen the panel leaves free. */
  function frame() {
    const xs = avatars.map((a) => a.root.position.x);
    const ys = avatars.map((a) => a.root.position.y);
    const width = Math.max(...xs) - Math.min(...xs) + SHEET_COLUMN_UNITS;
    const height = Math.max(...ys) - Math.min(...ys) + SHEET_ROW_UNITS;
    const aspect = (window.innerWidth - covered) / window.innerHeight;
    fit = fitDistance(Math.max(height, width / aspect) / 2, FOV_DEGREES, 1);
    orbit = { yaw: Math.PI, pitch: 0, distance: fit, target: [0, (Math.max(...ys) + Math.min(...ys)) / 2 + FIGURE_MIDDLE_UNITS, 0] };
  }

  const show = () => {
    rebuild();
    frame();
  };

  const mouse = orbitMouse(renderer.domElement, { fovDegrees: FOV_DEGREES, orbit: () => orbit, move: (next) => { orbit = next; }, fit: () => fit, frame });

  const realmOptions = REALMS.map((realm, v) => ({ v, label: realm.name }));
  const realmHost = h('div', { hidden: !teams }, [
    selectRow('time 1', realmOptions, realms[0], (v) => { realms = [v, realms[1]]; rebuild(); }),
    selectRow('time 2', realmOptions, realms[1], (v) => { realms = [realms[0], v]; rebuild(); }),
  ]);
  const nothing = () => {};
  const controls = group(
    'trajes',
    selectRow<OutfitId>('traje', [{ v: -1, label: 'todos' }, ...OUTFITS.map((o, v) => ({ v, label: o.name }))], outfit ?? -1, (v) => {
      outfit = v < 0 ? null : v;
      show();
    }),
    choiceRow<boolean>('cores', [{ v: true, label: 'times' }, { v: false, label: 'todos contra todos' }], () => teams, (v) => {
      teams = v;
      realmHost.hidden = !v;
      show();
    }, nothing, 'em times o corpo tem a cor do time; sozinho, a do traje'),
    realmHost,
    choiceRow<Turn>('vista', [{ v: 'perspective', label: '3/4' }, { v: 'front', label: 'frente' }, { v: 'back', label: 'costas' }], () => turn, (v) => {
      turn = v;
      spin = 0;
    }, nothing, 'arraste para girar, roda para aproximar, botão direito ou Shift para mover, duplo clique enquadra de novo'),
    checkRow('girar', 'gira cada boneco no lugar', () => turntable, (v) => { turntable = v; }, nothing),
    checkRow('colete', 'todos de colete', () => vest, (v) => {
      vest = v;
      for (const avatar of avatars) avatar.setVest(v);
    }, nothing),
    checkRow('nomes', 'nome do traje sobre a cabeça', () => names, (v) => {
      names = v;
      for (const avatar of avatars) avatar.showTag(v);
    }, nothing),
    buttonRow(h('button', { class: 'btn', type: 'button', text: 'enquadrar', onclick: frame })),
  );

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height);
    covered = Math.min(width * 0.6, Math.max(0, coveredLeftPx()));
    camera.aspect = width / height;
    camera.setViewOffset(width, height, -covered / 2, 0, width, height);
    camera.updateProjectionMatrix();
    frame();
  }

  rebuild();
  resize();

  return {
    controls,
    resize,
    /** The figures move on the scene clock; the turntable is a camera move and keeps real time. */
    update(sceneDt: number, dt: number) {
      if (turntable && !mouse.dragging) spin += TURN_RADIANS_PER_SECOND * dt;
      for (const avatar of avatars) {
        avatar.update(sceneDt, STANDING);
        avatar.root.rotation.y = TURNS[turn] + spin;
      }
      camera.position.set(...orbitPosition(orbit));
      camera.lookAt(...orbit.target);
    },
    draw() {
      renderer.setClearColor(BACKGROUND);
      renderer.clear();
      renderer.render(scene, camera);
    },
    dispose() {
      mouse.dispose();
      clear();
    },
  };
}
