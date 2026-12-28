import * as THREE from 'three';
import { WEAPONS, type WeaponId } from '@calindra-strike/shared';
import { disposeMeshes } from '../game/render/dispose-meshes.ts';
import { renderSpec } from '../game/render/weapon-render-spec.ts';
import { SHARED_WEAPON_RESOURCES, buildSingleWeapon, type WeaponSkin } from '../game/render/weapons3d.ts';
import type { ViewModel } from '../game/render/viewmodel.ts';
import { weaponPicker } from '../ui/weapon-picker.ts';
import { buttonRow, checkRow, choiceRow, group } from '../ui/controls.ts';
import { h } from '../ui/dom.ts';
import { INSPECT_VIEWS, dragOrbit, fitDistance, orbitPosition, panOrbit, zoomOrbit, type InspectView, type Orbit } from './model-inspect.ts';

const FOV_DEGREES = 35;

/** The box of the meshes that show, hands and spare parts that are hidden left out (`Box3.setFromObject` counts them). */
function visibleBox(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverseVisible((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.boundingBox ??= new THREE.Box3().setFromBufferAttribute(node.geometry.getAttribute('position'));
    box.union(node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld));
  });
  return box;
}
/** Edges drawn where faces meet at more than this angle (degrees), so the box seams show and smooth curves do not. */
const EDGE_THRESHOLD_DEGREES = 20;
/** Turntable speed (radians per second; tuning value). */
const TURNTABLE_RADIANS_PER_SECOND = 0.5;
const BACKGROUNDS = { sand: 0x8a7a5e, dark: 0x17181b, light: 0xe8e8e8 } as const;
type Background = keyof typeof BACKGROUNDS;
const SKINS: readonly { v: WeaponSkin; label: string }[] = [
  { v: 'standard', label: 'padrão' },
  { v: 'carrapeta', label: 'carrapeta' },
  { v: 'toy', label: 'partida carrapeta' },
];

export interface ModelInspectorStart {
  weapon: WeaponId;
  skin: WeaponSkin;
  view?: InspectView;
  /** Opens with the gun animating (the **animar** row on). Ignored without an `InspectorAnimation`. */
  animate?: boolean;
  /** Whether the animated gun starts with its gloves and sleeves on. */
  hands?: boolean;
}

/**
 * What the weapon view lends the inspector so the gun can play its animations under the orbit camera: the real first-person
 * `ViewModel` (the same poses, reload, jam and shots as a match), the panel rows that drive it, and how to step and give it back.
 */
export interface InspectorAnimation {
  view: ViewModel;
  /** The animation rows (poses, trigger, reload, draw, jam, magazine). The inspector shows them while it animates and `release` takes them back. */
  controls: HTMLElement;
  /** Puts this gun in hand at a neutral placement (centred, unscaled, unturned) so the orbit views are true side views. */
  show(weapon: WeaponId, skin: WeaponSkin): void;
  /** Advances the gun's pose by `dt` seconds (0 to hold the rest pose). */
  step(now: number, dt: number): void;
  /** Gives the view model, its placement and the rows back to the weapon view. */
  release(): void;
}

/**
 * The **modelo 3D** mode of debug: one gun model on its own under studio light, with an orbit camera (drag turns, wheel zooms,
 * right drag or Shift drag pans, double click frames it again), fixed views, edges, wireframe and the model's size and part
 * counts, to look for flaws and details from any side.
 */
export function createModelInspector(renderer: THREE.WebGLRenderer, environment: THREE.Texture, start: ModelInspectorStart, coveredLeftPx: () => number, animation?: InspectorAnimation) {
  const scene = new THREE.Scene();
  scene.environment = environment;
  const camera = new THREE.PerspectiveCamera(FOV_DEGREES, 1, 0.05, 2000);
  const hemi = new THREE.HemisphereLight('#ffffff', '#3a3a3a', 1.2);
  const key = new THREE.DirectionalLight('#ffffff', 2.2);
  key.position.set(-30, 50, 40);
  const rim = new THREE.DirectionalLight('#cfe0ff', 1.1);
  rim.position.set(40, 20, -50);
  scene.add(hemi, key, rim);
  const wire = new THREE.MeshBasicMaterial({ color: 0xa5fa00, wireframe: true });
  const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x101010 });
  const holder = new THREE.Group();
  /** Where the animated gun hangs while **animar** is on; the still model in `holder` is hidden then. */
  const rig = new THREE.Group();
  scene.add(holder, rig);
  let grid: THREE.GridHelper | undefined;
  let bounds: THREE.Box3Helper | undefined;
  let edges: THREE.LineSegments[] = [];

  let weapon = start.weapon;
  let skin = start.skin;
  let view: InspectView = start.view ?? 'perspective';
  let background: Background = 'sand';
  let showEdges = false;
  let showWire = false;
  let showBounds = true;
  let showGrid = true;
  let turntable = false;
  let animate = false;
  let hands = false;
  let fit = 1;
  /** The scene clock's time of the last frame, for a gun rebuilt between frames. */
  let sceneNow = performance.now();
  /** Pixels of the screen's left side under the panel. */
  let covered = 0;
  let orbit: Orbit = { ...INSPECT_VIEWS[view], distance: 1, target: [0, 0, 0] };
  let model: THREE.Group | undefined;
  const readout = h('pre', { class: 'dbg-model-readout' });

  function disposeModel() {
    if (!model) return;
    holder.remove(model);
    dropEdges();
    disposeMeshes([model], SHARED_WEAPON_RESOURCES);
    model = undefined;
  }

  /** What is inspected now: the still model, or the animated gun. */
  const subject = (): THREE.Object3D | undefined => (animate ? rig : model);

  function addEdges() {
    const root = subject();
    if (!root || !showEdges || edges.length > 0) return;
    // Hidden meshes get lines too: a line hides with its mesh, and the spare magazine or the hands show up later.
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const line = new THREE.LineSegments(new THREE.EdgesGeometry(node.geometry, EDGE_THRESHOLD_DEGREES), edgeMaterial);
      node.add(line);
      edges.push(line);
    });
  }

  function dropEdges() {
    for (const line of edges) {
      line.removeFromParent();
      line.geometry.dispose();
    }
    edges = [];
  }

  /** Rebuilds the gun, frames it and counts what it is made of. */
  function rebuild() {
    disposeModel();
    // One gun: the Corvos' pair stands a hand's width apart in the view, too far to study either.
    model = buildSingleWeapon(weapon, 0, skin).group;
    holder.add(model);
    model.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(model, true);
    if (animate && animation) {
      animation.show(weapon, skin);
      animation.view.setHandsVisible(hands);
      animation.step(sceneNow, 0);
      box = visibleBox(rig);
    }
    const centre = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    fit = fitDistance(size.length() / 2, FOV_DEGREES, (window.innerWidth - covered) / window.innerHeight);
    orbit = { ...INSPECT_VIEWS[view], distance: fit, target: [centre.x, centre.y, centre.z] };
    bounds?.removeFromParent();
    bounds?.dispose();
    bounds = new THREE.Box3Helper(box, 0xff5a36);
    bounds.visible = showBounds;
    scene.add(bounds);
    grid?.removeFromParent();
    grid?.dispose();
    const span = Math.ceil(Math.max(size.x, size.z) * 1.5 / 10) * 10;
    grid = new THREE.GridHelper(span, span / 2, 0x555555, 0x777777);
    grid.position.set(centre.x, box.min.y - 0.01, centre.z);
    grid.visible = showGrid;
    scene.add(grid);
    addEdges();
    measured = size;
    writeReadout();
  }

  /** The size of what is on show, and what it is made of: the still model, or the animated gun with the hands only when they show. */
  let measured = new THREE.Vector3();
  function writeReadout() {
    let meshes = 0;
    let triangles = 0;
    const materials = new Set<THREE.Material>();
    subject()?.traverseVisible((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      meshes++;
      const geometry: THREE.BufferGeometry = node.geometry;
      triangles += (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material);
    });
    const def = WEAPONS.find((w) => w.id === weapon);
    readout.textContent = [
      `${def?.name ?? weapon} · ${renderSpec(weapon).family}`,
      `comprimento ${measured.z.toFixed(1)} · altura ${measured.y.toFixed(1)} · largura ${measured.x.toFixed(1)} (unidades)`,
      `peças ${meshes} · triângulos ${Math.round(triangles)} · materiais ${materials.size}`,
    ].join('\n');
  }

  // Mouse: left drag turns, right drag or Shift drag pans, wheel zooms, double click frames the model again.
  const canvas = renderer.domElement;
  const listeners = new AbortController();
  let dragging: 'turn' | 'pan' | null = null;
  let lastX = 0;
  let lastY = 0;
  canvas.addEventListener('pointerdown', (event) => {
    dragging = event.button === 2 || event.shiftKey ? 'pan' : 'turn';
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  }, { signal: listeners.signal });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    const pixelsPerUnit = canvas.clientHeight / (2 * Math.tan((FOV_DEGREES * Math.PI) / 360));
    orbit = dragging === 'turn' ? dragOrbit(orbit, dx, dy) : panOrbit(orbit, dx, dy, pixelsPerUnit);
  }, { signal: listeners.signal });
  canvas.addEventListener('pointerup', () => { dragging = null; }, { signal: listeners.signal });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal: listeners.signal });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    orbit = zoomOrbit(orbit, event.deltaY, fit);
  }, { signal: listeners.signal, passive: false });
  canvas.addEventListener('dblclick', () => setView(view), { signal: listeners.signal });

  function setView(next: InspectView) {
    view = next;
    orbit = { ...orbit, ...INSPECT_VIEWS[next], distance: fit };
  }

  /** Turns the gun's animation on or off: the still model hides, the weapon view's real first-person gun plays under the orbit camera. */
  function setAnimate(on: boolean) {
    if (!animation || on === animate) return;
    dropEdges();
    animate = on;
    holder.visible = !on;
    animSlot.hidden = !on;
    if (on) {
      animSlot.append(handsRow, animation.controls);
      animation.view.mount(rig);
    } else {
      animation.release();
    }
    rebuild();
  }

  const animSlot = h('div', { hidden: true });
  const animateRow = checkRow('animar', 'a arma da mão toca tiro, recarga, sacar e as outras animações', () => animate, setAnimate, () => undefined);
  const handsRow = checkRow('mãos', 'luvas e mangas da vista em primeira pessoa', () => hands, (v) => {
    hands = v;
    animation?.view.setHandsVisible(v);
    writeReadout();
  }, () => undefined);

  const viewRow = choiceRow<InspectView>('vista', (Object.keys(INSPECT_VIEWS) as InspectView[]).map((v) => ({ v, label: INSPECT_VIEWS[v].label })), () => view, setView, () => undefined,
    'arraste para girar, roda para aproximar, botão direito ou Shift para mover, duplo clique enquadra de novo');
  const controls = group(
    'modelo 3D',
    weaponPicker('arma', WEAPONS, weapon, (id) => {
      weapon = id;
      rebuild();
    }, undefined, () => weapon, true),
    choiceRow<WeaponSkin>('pintura', SKINS, () => skin, (v) => {
      skin = v;
      rebuild();
    }, () => undefined),
    ...(animation ? [animateRow, animSlot] : []),
    viewRow,
    checkRow('girar', 'gira o modelo sozinho', () => turntable, (v) => { turntable = v; }, () => undefined),
    checkRow('arestas', 'contorna as faces das peças', () => showEdges, (v) => {
      showEdges = v;
      if (v) addEdges();
      else dropEdges();
    }, () => undefined),
    checkRow('malha', 'só os triângulos, sem cor', () => showWire, (v) => { showWire = v; }, () => undefined),
    checkRow('caixa', 'limites do modelo', () => showBounds, (v) => {
      showBounds = v;
      if (bounds) bounds.visible = v;
    }, () => undefined),
    checkRow('chão', 'grade de referência', () => showGrid, (v) => {
      showGrid = v;
      if (grid) grid.visible = v;
    }, () => undefined),
    choiceRow<Background>('fundo', [{ v: 'sand', label: 'areia' }, { v: 'dark', label: 'escuro' }, { v: 'light', label: 'claro' }], () => background, (v) => { background = v; }, () => undefined),
    buttonRow(h('button', { class: 'btn', type: 'button', text: 'enquadrar', onclick: () => setView(view) })),
    readout,
  );

  /** Centres the view on the part of the screen the panel leaves free, so the model is never behind it. */
  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height);
    covered = Math.min(width * 0.6, Math.max(0, coveredLeftPx()));
    camera.aspect = width / height;
    camera.setViewOffset(width, height, -covered / 2, 0, width, height);
    camera.updateProjectionMatrix();
  }

  resize();
  rebuild();
  if (animation && start.animate) {
    setAnimate(true);
    const box = animateRow.querySelector('input');
    if (box) box.checked = true;
    if (start.hands) {
      hands = true;
      animation.view.setHandsVisible(true);
      const handsBox = handsRow.querySelector('input');
      if (handsBox) handsBox.checked = true;
      writeReadout();
    }
  }

  return {
    controls,
    resize,
    /** Puts the edge lines on the current meshes again, after the weapon view rebuilt the gun (the shield row does). */
    refreshEdges() {
      dropEdges();
      addEdges();
      writeReadout();
    },
    /** The gun animates on the scene clock; the turntable is a camera move and keeps real time. */
    update(frame: { now: number; dt: number }, dt: number) {
      sceneNow = frame.now;
      if (animate) animation?.step(frame.now, frame.dt);
      if (turntable && !dragging) orbit = { ...orbit, yaw: orbit.yaw + TURNTABLE_RADIANS_PER_SECOND * dt };
      camera.position.set(...orbitPosition(orbit));
      camera.lookAt(...orbit.target);
    },
    draw() {
      renderer.setClearColor(BACKGROUNDS[background]);
      renderer.clear();
      scene.overrideMaterial = showWire ? wire : null;
      renderer.render(scene, camera);
    },
    dispose() {
      listeners.abort();
      if (animate) {
        dropEdges();
        animation?.release();
      }
      disposeModel();
      bounds?.dispose();
      grid?.dispose();
      wire.dispose();
      edgeMaterial.dispose();
    },
  };
}
