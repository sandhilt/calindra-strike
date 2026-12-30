import * as THREE from 'three';
import { renderSpec } from '../game/render/weapon-render-spec.ts';
import { ShotFx } from '../game/render/shot-fx.ts';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PLAYER_COLORS, WEAPON, WEAPONS, canRaiseShieldWith, jams, reloadCursor, weaponDef, type WeaponId } from '@calindra-strike/shared';
import { QUALITY, QUALITY_OPTIONS, renderPixelRatio, type Quality } from '../game/render/quality.ts';
import { ViewModel } from '../game/render/viewmodel.ts';
import { type GunPlacement, formatPlacement, placementFor } from '../game/render/weapon-placement.ts';
import type { WeaponSkin } from '../game/render/weapons3d.ts';
import type { Settings } from '../settings.ts';
import { weaponPicker } from '../ui/weapon-picker.ts';
import { buttonRow, checkRow, choiceRow, controlsList, group, rangeRow, row } from '../ui/controls.ts';
import { h } from '../ui/dom.ts';
import { fullscreenButtonLabel, toggleFullscreen } from '../ui/fullscreen.ts';
import { stepBlend } from '../game/render/movement-pose.ts';
import { ADS_BLEND_SECONDS } from '../game/render/ads-view.ts';
import { SHIELD_VIEWER_SIDEARM } from '../game/shield-view.ts';
import { stepRap } from '../game/render/jam-anim.ts';
import { DEFAULT_VIEWER_WEAPON, NO_MOTION, ammoRounds, autoFireShots, availableAnimations, deployFracOf, motionPose, previewAim, reloadTotal, scrubTo, startReload, stepDraw, stepReload, type MotionHold, type ReloadScrub, opensScenario, scenarioStartOf, type ViewerRequest } from './weapon-debug.ts';
import { hasAmmoPips } from '../game/render/weapon-render-spec.ts';
import { createPerfHud } from './perf-hud.ts';
import { createScenarioExplorer } from './scenario-explorer.ts';
import { createModelInspector, type InspectorAnimation } from './model-inspector.ts';
import { createOutfitGallery } from './outfit-gallery.ts';
import { DEFAULT_SHEET_REALMS } from './outfit-sheet.ts';
import { lensBackdrop } from './lens-backdrop.ts';
import { scopeElement } from '../ui/scope.ts';
import { SceneClock, type SceneFrame } from './scene-clock.ts';
import { boundToGame, parseClock, parseStudio, studioPress, timeKey, typingIn } from './studio.ts';
import { createTimeControls } from './time-controls.ts';

type DebugView = 'weapon' | 'scenario' | 'model' | 'outfits';

const DEFAULT_FOV = 58;
const BACKGROUND = 0x8a7a5e;
const MAX_FRAME_S = 0.05;
const SCRUB_STEPS = 1000;
/** DOM button number of the right mouse button, the aim button. */
const RIGHT_BUTTON = 2;
const SPEEDS = [0.25, 0.5, 1, 2];

/** Mutable copy of a placement, so a slider can move one number at a time. */
interface Placement {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
}

const copyOf = (p: GunPlacement): Placement => ({ position: [...p.position], rotation: [...p.rotation], scale: p.scale });
const degrees = (rad: number): string => `${Math.round((rad * 180) / Math.PI)}°`;

/**
 * Debug mode: the real first-person weapon on its own, to try a weapon, its animations and its angle without joining a match.
 */
export function openWeaponViewer(root: HTMLElement, settings: Settings, onExit: () => void, request?: ViewerRequest): void {
  const exit = h('button', { class: 'btn', type: 'button', text: 'sair do debug' });
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    root.replaceChildren(h('div', { class: 'overlay' }, [h('div', { class: 'menu glass dbg-notice' }, [h('h2', { text: 'modo debug' }), h('p', { class: 'sub', text: 'Este navegador precisa de WebGL para abrir o modo debug.' }), exit])]));
    exit.addEventListener('click', onExit);
    if (request) document.title = 'viewer:error';
    return;
  }
  renderer.setClearColor(BACKGROUND);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  let quality: Quality = settings.quality;
  /** The one clock of everything that animates, in every view. */
  const clock = new SceneClock();
  const clockStart = request?.clock ?? parseClock(new URLSearchParams());
  clock.speed = clockStart.speed;
  clock.paused = clockStart.paused;
  if (clockStart.at !== null) clock.holdAt(clockStart.at);
  /** The URL's studio state, for the first visit to the explorer only: a later one starts clear. */
  let studioStart = request?.studio;
  /** The clock's frame on show: what a shot fired from a button or a rebuilt gun reads. */
  let frameNow: SceneFrame = { now: performance.now(), dt: 0 };
  const time = createTimeControls(clock);
  const view = new ViewModel(PLAYER_COLORS[request?.color ?? settings.color], quality);
  const backdrop = lensBackdrop();
  view.setLeftHanded(settings.leftHanded);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const buildEnvironment = (size: number) => {
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04, 0.1, 100, { size });
    room.dispose();
    return target;
  };
  let environment = buildEnvironment(QUALITY[quality].envMapPx);
  view.setEnvironment(environment.texture);
  let scenarioGun: ViewModel | undefined;
  const getScenarioGun = () => {
    if (scenarioGun) return scenarioGun;
    scenarioGun = new ViewModel(PLAYER_COLORS[request?.color ?? settings.color], quality);
    scenarioGun.setLeftHanded(settings.leftHanded);
    scenarioGun.setEnvironment(environment.texture);
    return scenarioGun;
  };

  /** Centred, unscaled, unturned: the model inspector's orbit views are then true side views of the model, as it is built. */
  const NEUTRAL_PLACEMENT: GunPlacement = { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 };
  let weapon = request?.weapon ?? DEFAULT_VIEWER_WEAPON;
  let skin: WeaponSkin = request?.skin ?? 'standard';
  const reload: ReloadScrub = { elapsed: -1, playing: false, speed: 1, loop: true };
  const carry = { ticks: 0 };
  let holdFire = false;
  let emptyPistols = false;
  let revolverMag = weaponDef(WEAPON.DRAUPNIR).mag;
  const shotFx = new ShotFx();
  function previewShot(now: number): void {
    if (emptyPistols || previewShieldUp()) return;
    const def = weaponDef(weapon);
    if (weapon === WEAPON.DRAUPNIR) {
      if (revolverMag === 0 || reload.elapsed >= 0) return;
      revolverMag--;
    }
    shotFx.play(def, (def.burst ?? 1) * def.pellets * 3, now, () => view.fire(false, def.id));
  }
  /** The movement rows (andando, correndo, deslizando, deitado, no ar, inclinar); the aim and the draw are held apart. */
  const motion: MotionHold = { ...NO_MOTION, running: request?.run ?? false };
  /** The draw (**sacar**): ticks since it began, -1 when it is not playing. */
  const draw = { elapsed: -1 };
  let aiming = request?.aim ?? false;
  /** The aim button held over the stage: it holds the aim pose while pressed, and leaves the **mirando** row as it is. */
  let aimHeld = false;
  const wantsAim = () => aiming || aimHeld;
  let aimT = previewAim(weaponDef(weapon), aiming, 1).aiming ? 1 : 0;
  let leftHanded = settings.leftHanded;
  let shells = 0;
  let placement = copyOf(view.placement());
  /** The jammed pose (`travada`), and a rap in progress (seconds since it began, -1 when none). */
  let jammed = request?.jam ?? false;
  const rap = { elapsed: -1 };
  /** The **munição** row: the fraction of the magazine on show. It stays across weapon picks, so one level can be checked on each gun. */
  let ammo = request?.ammo ?? 1;
  /** The **escudo** row: the shield rests in the left hand beside the gun on show, as it does for a carrier in a match. */
  let withShield = request?.shield ?? false;
  const hasShield = () => weapon === WEAPON.SHIELD || (withShield && canRaiseShieldWith(weapon));
  const previewShieldUp = () => hasShield() && wantsAim();
  const showWeapon = () => view.setWeapon(weapon, skin, SHIELD_VIEWER_SIDEARM, withShield);

  const select = (id: WeaponId) => {
    shotFx.clear();
    weapon = id;
    showWeapon();
    placement = copyOf(placementFor(id));
    place();
    shells = weaponDef(id).mag;
    reload.elapsed = -1;
    reload.playing = false;
    emptyPistols = false;
    revolverMag = weaponDef(WEAPON.DRAUPNIR).mag;
    scrub.value = '0';
    jammed = jammed && jams(weaponDef(id));
    rap.elapsed = -1;
    draw.elapsed = -1;
    placementHost.replaceChildren(placementGroup());
    reloadHost.replaceChildren(reloadGroup());
    jamHost.replaceChildren(jamGroup());
    ammoHost.replaceChildren(ammoGroup());
  };
  /** True while the model inspector animates this gun: it sits at a neutral placement there, so a rebuilt gun must not jump to the player's. */
  let inInspector = false;
  const place = () => view.setPlacement(inInspector ? NEUTRAL_PLACEMENT : placement);
  const nothing = () => {};

  const weaponGroup = () =>
    group(
      'arma',
      weaponPicker('arma', WEAPONS, weapon, select, undefined, () => weapon, true),
      choiceRow<WeaponSkin>('pintura', [{ v: 'standard', label: 'padrão' }, { v: 'carrapeta', label: 'carrapeta' }], () => skin, (v) => {
        skin = v;
        showWeapon();
        place();
      }, nothing, 'só a Azeitadora muda'),
      choiceRow('gráficos', QUALITY_OPTIONS, () => quality, (v) => {
        const previousProfile = QUALITY[quality];
        quality = v;
        const profile = QUALITY[quality];
        resize();
        if (profile.envMapPx !== previousProfile.envMapPx) {
          const nextEnvironment = buildEnvironment(profile.envMapPx);
          view.setEnvironment(nextEnvironment.texture);
          scenarioGun?.setEnvironment(nextEnvironment.texture);
          environment.dispose();
          environment = nextEnvironment;
        }
        view.setQuality(v);
        showWeapon();
        place();
      }, nothing, 'a correia da metralhadora muda por modo'),
      rangeRow('campo de visão', { min: 40, max: 110, step: 1 }, () => view.camera.fov, (v) => {
        view.camera.fov = v;
        view.camera.updateProjectionMatrix();
      }, (v) => `${v}°`, nothing),
      checkRow('canhoto', 'arma no lado esquerdo', () => leftHanded, (v) => view.setLeftHanded((leftHanded = v)), nothing),
    );

  /** The poses held on the gun in hand. Shared by the weapon view and the model inspector's animation, so both play the same ones. */
  const poseGroup = () =>
    group(
      'poses',
      checkRow('andando', 'balanço de caminhada', () => motion.walking, (v) => (motion.walking = v), nothing),
      checkRow('correndo', 'pose de corrida', () => motion.running, (v) => (motion.running = v), nothing),
      checkRow('deslizando', 'pose de deslize', () => motion.sliding, (v) => (motion.sliding = v), nothing),
      checkRow('deitado', 'pose de arma deitado', () => motion.prone, (v) => (motion.prone = v), nothing),
      checkRow('no ar', 'pose de salto', () => motion.airborne, (v) => (motion.airborne = v), nothing),
      choiceRow('inclinar', [{ v: -1, label: 'esquerda' }, { v: 0, label: 'não' }, { v: 1, label: 'direita' }], () => motion.lean, (v) => (motion.lean = v), nothing),
      checkRow('mirando', 'pose de mira ou escudo levantado', () => aiming, (v) => (aiming = v), nothing),
      checkRow('escudo', 'escudo na outra mão (vale para as armas de uma mão)', () => withShield, (v) => {
        withShield = v;
        showWeapon();
        place();
        inspector?.refreshEdges();
      }, nothing),
    );

  const scrub = h('input', { type: 'range', min: 0, max: SCRUB_STEPS, step: 1, value: 0, 'aria-label': 'progresso da recarga' }) as HTMLInputElement;
  const phase = h('output', { class: 'dbg-readout', text: '' });
  const reloadGroup = () => {
    const def = weaponDef(weapon);
    const total = reloadTotal(def, shells);
    const available = availableAnimations(def);
    scrub.disabled = total === 0;
    return group(
      'ações',
      buttonRow(
        h('button', { class: 'btn btn-primary', type: 'button', text: available.includes('heavy') ? 'golpe leve' : 'atirar', disabled: !available.includes('fire'), onclick: () => previewShot(frameNow.now) }),
        ...(available.includes('heavy') ? [h('button', { class: 'btn', type: 'button', text: 'golpe forte', onclick: () => view.fire(true, weapon) })] : []),
        h('button', { class: 'btn', type: 'button', text: 'sacar', disabled: !available.includes('draw'), onclick: () => (draw.elapsed = 0) }),
        h('button', { class: 'btn', type: 'button', text: 'recarregar', disabled: total === 0, onclick: () => startReload(reload) }),
        h('button', { class: 'btn', type: 'button', text: reload.playing ? 'pausar' : 'continuar', onclick: (e: Event) => {
          reload.playing = !reload.playing && reload.elapsed >= 0;
          (e.currentTarget as HTMLButtonElement).textContent = reload.playing ? 'pausar' : 'continuar';
        } }),
      ),
      checkRow('rajada', 'segura o gatilho no ritmo da arma', () => holdFire, (v) => (holdFire = v), nothing),
      ...(renderSpec(weapon).dual ? [
        checkRow('sem munição', 'segura as duas corrediças abertas', () => emptyPistols, (v) => (emptyPistols = v), nothing),
      ] : []),
      row('recarga', scrub, phase),
      choiceRow('velocidade', SPEEDS.map((s) => ({ v: s, label: `${s}×` })), () => reload.speed, (v) => (reload.speed = v), nothing),
      checkRow('repetir', 'recomeça quando termina', () => reload.loop, (v) => (reload.loop = v), nothing),
    );
  };
  scrub.addEventListener('input', () => scrubTo(reload, Number(scrub.value) / SCRUB_STEPS, reloadTotal(weaponDef(weapon), shells)));

  /** How full the magazine is: the rounds the gun's indicator shows, from the **munição** slider. */
  const ammoGroup = () => {
    const def = weaponDef(weapon);
    return group(
      'munição',
      rangeRow('munição', { min: 0, max: 1, step: 0.01 }, () => ammo, (v) => (ammo = v), (v) => `${ammoRounds(def, v).mag} de ${def.mag}`, nothing),
      h('small', { class: 'hint', text: hasAmmoPips(weapon) ? 'as balas acendem os pinos do indicador no receptor' : 'esta arma não tem indicador de munição' }),
    );
  };

  /** Only a gun that can jam (not the hammer, not the MGL) gets the toggle and the rap. */
  const jamGroup = () => {
    const can = jams(weaponDef(weapon));
    return group(
      'arma enguiçada',
      checkRow('travada', 'pose de arma travada, com a mão mais baixa', () => jammed, (v) => (jammed = v), nothing, can ? undefined : 'esta arma não trava'),
      buttonRow(h('button', { class: 'btn', type: 'button', text: 'bater', disabled: !can, onclick: () => (rap.elapsed = 0) })),
    );
  };

  const placementGroup = () => {
    const axis = (label: string, key: 'position' | 'rotation', i: number, range: { min: number; max: number; step: number }, fmt: (v: number) => string) =>
      rangeRow(label, range, () => placement[key][i], (v) => {
        placement[key][i] = v;
        place();
      }, fmt, nothing);
    const pos = { min: -30, max: 30, step: 0.1 };
    const rot = { min: -Math.PI, max: Math.PI, step: 0.005 };
    return group(
      'posição e ângulo da arma',
      axis('x', 'position', 0, pos, (v) => v.toFixed(1)),
      axis('y', 'position', 1, pos, (v) => v.toFixed(1)),
      axis('z', 'position', 2, pos, (v) => v.toFixed(1)),
      axis('giro x', 'rotation', 0, rot, degrees),
      axis('giro y', 'rotation', 1, rot, degrees),
      axis('giro z', 'rotation', 2, rot, degrees),
      rangeRow('escala', { min: 0.2, max: 1.4, step: 0.01 }, () => placement.scale, (v) => {
        placement.scale = v;
        place();
      }, (v) => v.toFixed(2), nothing),
      buttonRow(
        h('button', { class: 'btn', type: 'button', text: 'restaurar', onclick: () => select(weapon) }),
        h('button', { class: 'btn', type: 'button', text: 'copiar para o código', onclick: () => void copy(formatPlacement(placement)) }),
      ),
      h('small', { class: 'hint', text: 'cole em client/src/game/render/weapon-render-spec.ts' }),
    );
  };

  const placementHost = h('div');
  const poseHost = h('div', {}, [poseGroup()]);
  const reloadHost = h('div');
  const jamHost = h('div');
  const ammoHost = h('div');
  const weaponHost = h('div', {}, [weaponGroup()]);
  const readout = h('div', { class: 'dbg-readout' });
  const copied = h('small', { class: 'hint', text: '' });
  async function copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      copied.textContent = 'copiado';
    } catch {
      copied.textContent = text;
    }
  }

  const holdAim = (held: boolean) => {
    // The scenario explorer and the model inspector read the right button themselves, so only the weapon view takes it here.
    aimHeld = held && mode === 'weapon';
  };

  const perf = createPerfHud(renderer);
  const fpsRow = checkRow('mostrar FPS', 'tempos de quadro e memória', () => perf.visible, (v) => perf.setVisible(v), nothing);
  if (request?.fps != null) perf.setVisible(request.fps);
  const listeners = new AbortController();
  window.addEventListener('keydown', (event) => {
    if (studioPress(event, !!document.pointerLockElement) && !typingIn(event.target) && !boundToGame(settings.bindings, event.code) && timeKey(clock, event.code)) {
      event.preventDefault();
      time.redraw();
      scenario?.timeChanged();
      return;
    }
    if (event.code !== 'F3') return;
    event.preventDefault();
    if (event.repeat) return;
    perf.setVisible(!perf.visible);
    const checkbox = fpsRow.querySelector('input');
    if (checkbox) checkbox.checked = perf.visible;
  }, { signal: listeners.signal });
  // The aim button over the gun holds the aim pose while it is down, as it does in a match.
  renderer.domElement.addEventListener('mousedown', (event) => {
    if (event.button === RIGHT_BUTTON) holdAim(true);
  }, { signal: listeners.signal });
  renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault(), { signal: listeners.signal });
  window.addEventListener('mouseup', (event) => {
    if (event.button === RIGHT_BUTTON) holdAim(false);
  }, { signal: listeners.signal });
  window.addEventListener('blur', () => holdAim(false), { signal: listeners.signal });

  let mode: DebugView = opensScenario(request) ? 'scenario' : request?.outfits ? 'outfits' : request?.inspect ? 'model' : 'weapon';
  let scenario: ReturnType<typeof createScenarioExplorer> | undefined;
  let inspector: ReturnType<typeof createModelInspector> | undefined;
  let gallery: ReturnType<typeof createOutfitGallery> | undefined;
  // `weather=` on the URL opens the explorer on the Forja in that climate, and `mode=` on a game mode's objective, so a harness can look at them.
  const scenarioStart = scenarioStartOf(request);
  /** Poses, trigger, reload, draw, jam and magazine rows: the whole animation panel, moved into the model inspector while it animates. */
  const animHost = h('div', {}, [time.element, poseHost, reloadHost, jamHost, ammoHost]);
  const weaponControls = h('div', {}, [
    weaponHost, animHost, placementHost, copied, readout, group('controles da partida', controlsList(settings.bindings)),
  ]);
  const scenarioHost = h('div', { hidden: true });
  const modelHost = h('div', { hidden: true });
  const outfitHost = h('div', { hidden: true });
  const fullscreen = h('button', { class: 'btn', type: 'button', onclick: () => void toggleFullscreen(stage) });
  const panel = h('aside', { class: 'menu glass dbg-panel' }, [
    h('header', { class: 'menu-head' }, [h('h2', { text: 'debug' }), exit]),
    h('div', { class: 'menu-body' }, [h('div', { class: 'menu-col' }, [
      choiceRow<DebugView>('modo', [{ v: 'weapon', label: 'arma' }, { v: 'model', label: 'modelo 3D' }, { v: 'outfits', label: 'trajes' }, { v: 'scenario', label: 'cenário' }], () => mode, setMode, nothing),
      fullscreen, fpsRow, weaponControls, modelHost, outfitHost, scenarioHost,
    ])]),
  ]);
  const scopeHost = scopeElement();
  const stage = h('div', { class: 'dbg-stage' }, [renderer.domElement, scopeHost, panel, perf.element]);
  if (request && !request.panel) panel.hidden = true;
  root.replaceChildren(stage);

  function enterScenario() {
    shotFx.clear();
    scopeHost.classList.remove('on');
    scenario = createScenarioExplorer(renderer, quality, settings, getScenarioGun, (locked) => {
      panel.hidden = locked;
    }, perf.reset, scenarioStart, clock, studioStart ?? parseStudio(new URLSearchParams()), (clean, layers) => {
      stage.classList.toggle('dbg-clean', clean);
      stage.classList.toggle('dbg-bare', clean && !layers);
    });
    studioStart = undefined;
    scenarioHost.replaceChildren(scenario.controls);
    stage.append(...scenario.overlays);
  }

  const inspectorAnimation: InspectorAnimation = {
    view,
    controls: animHost,
    show(id, s) {
      const changed = id !== weapon;
      skin = s;
      // A pick resets the reload, the jam and the rest; showing the same gun again (a skin, or the first look) keeps what is held.
      inInspector = true;
      if (changed) select(id);
      else showWeapon();
      place();
    },
    step: (now, dt) => stepPose(now, dt, false),
    release() {
      inInspector = false;
      view.unmount();
      view.setHandsVisible(true);
      weaponControls.insertBefore(animHost, weaponHost.nextSibling);
      place();
    },
  };

  function enterModel() {
    shotFx.clear();
    scopeHost.classList.remove('on');
    inspector = createModelInspector(renderer, environment.texture, { weapon, skin, view: request?.view ?? undefined, animate: request?.animate, hands: request?.hands }, () => (panel.hidden ? 0 : panel.getBoundingClientRect().right), inspectorAnimation);
    modelHost.replaceChildren(inspector.controls);
  }

  function enterOutfits() {
    shotFx.clear();
    scopeHost.classList.remove('on');
    const start = request?.outfits ?? { outfit: null, sides: { kind: 'teams', realms: DEFAULT_SHEET_REALMS } as const, vest: false };
    gallery = createOutfitGallery(renderer, environment.texture, { ...start, view: request?.view ?? null }, () => (panel.hidden ? 0 : panel.getBoundingClientRect().right));
    outfitHost.replaceChildren(gallery.controls);
  }

  function setMode(next: DebugView) {
    if (next === mode) return;
    mode = next;
    aimHeld = false;
    weaponControls.hidden = mode !== 'weapon';
    scenarioHost.hidden = mode !== 'scenario';
    modelHost.hidden = mode !== 'model';
    outfitHost.hidden = mode !== 'outfits';
    time.redraw();
    perf.reset();
    scenario?.dispose();
    scenario = undefined;
    scenarioHost.replaceChildren();
    inspector?.dispose();
    inspector = undefined;
    modelHost.replaceChildren();
    gallery?.dispose();
    gallery = undefined;
    outfitHost.replaceChildren();
    if (mode === 'scenario') {
      enterScenario();
      return;
    }
    if (mode === 'model') {
      enterModel();
      return;
    }
    if (mode === 'outfits') {
      enterOutfits();
      return;
    }
    renderer.setClearColor(BACKGROUND);
    resize();
  }

  function resize() {
    if (scenario) {
      scenario.resize();
      return;
    }
    if (inspector) {
      inspector.resize();
      return;
    }
    if (gallery) {
      gallery.resize();
      return;
    }
    renderer.setPixelRatio(renderPixelRatio(QUALITY[quality], window.devicePixelRatio));
    renderer.setSize(window.innerWidth, window.innerHeight);
    view.camera.aspect = window.innerWidth / window.innerHeight;
    view.camera.updateProjectionMatrix();
  }
  function updateFullscreenButton() {
    const label = fullscreenButtonLabel('debug', document.fullscreenEnabled, document.fullscreenElement === stage);
    fullscreen.disabled = label === null;
    fullscreen.textContent = label ?? 'maximizar janela';
  }
  document.addEventListener('fullscreenchange', () => {
    updateFullscreenButton();
    resize();
  }, { signal: listeners.signal });
  updateFullscreenButton();
  window.addEventListener('resize', resize);
  view.camera.fov = DEFAULT_FOV;
  select(weapon);
  const initialReload = request?.reload;
  const initialTotal = reloadTotal(weaponDef(weapon), shells);
  if (initialReload != null && initialTotal > 0) {
    scrubTo(reload, initialReload, initialTotal);
    scrub.value = String(Math.round(initialReload * SCRUB_STEPS));
  }
  resize();

  /**
   * Advances the gun in hand by one frame: the reload, the draw, the rap, the trigger held, the aim blend and the poses, then poses the
   * viewmodel. The weapon view calls it with `inWeaponView` true (the scope overlay and a hidden gun while scoped); the model inspector
   * calls it with false, so a scoped gun never blanks the stage and the overlay stays off.
   */
  function stepPose(now: number, dt: number, inWeaponView: boolean): void {
    const def = weaponDef(weapon);
    const total = reloadTotal(def, shells);
    const beforeReload = reload.elapsed;
    stepReload(reload, dt, total);
    if (weapon === WEAPON.DRAUPNIR && reload.elapsed < beforeReload) revolverMag = def.mag;
    rap.elapsed = stepRap(rap.elapsed, dt);
    draw.elapsed = stepDraw(draw.elapsed, dt, def.deployTicks);
    shotFx.update(now);
    if (holdFire && def.fireTicks > 0) for (let i = autoFireShots(carry, dt, def.fireTicks); i > 0; i--) previewShot(now);
    const aims = wantsAim() && !hasShield() && !motion.running;
    aimT = stepBlend(aimT, previewAim(def, aims, aimT).aiming, dt, ADS_BLEND_SECONDS);
    const aim = previewAim(def, aims, aimT);
    if (inWeaponView) scopeHost.classList.toggle('on', aim.overlay !== 'none');
    view.update({
      ...motionPose(motion),
      firing: holdFire,
      dt,
      lookDX: 0,
      lookDY: 0,
      reloadElapsed: reload.elapsed,
      reloadShells: shells,
      deployFrac: deployFracOf(draw.elapsed, def.deployTicks),
      aim: aimT,
      shieldUp: previewShieldUp(),
      hidden: inWeaponView && aim.overlay !== 'none',
      rounds: weapon === WEAPON.DRAUPNIR || emptyPistols
        ? { mag: emptyPistols ? 0 : revolverMag, capacity: def.mag }
        : ammoRounds(def, ammo),
      jammed: jammed && jams(def),
      jamRap: rap.elapsed,
    });
    if (reload.playing && total > 0) scrub.value = String(Math.round((reload.elapsed / total) * SCRUB_STEPS));
    const cursor = def.reloadTiming && reload.elapsed >= 0 ? reloadCursor(def.reloadTiming, reload.elapsed, shells) : null;
    phase.textContent = cursor ? `${cursor.phase} ${Math.round(cursor.t * 100)}%` : '';
    const spec = renderSpec(def.id);
    readout.textContent = `${def.name} · ${spec.dual ? 'duas pistolas' : spec.family}\nposição ${placement.position.map((v) => v.toFixed(1)).join(' ')}\ngiro ${placement.rotation.map(degrees).join(' ')}\nescala ${placement.scale.toFixed(2)}`;
  }

  let last: number | undefined;
  let frame = 0;
  let reportReady = request !== undefined;
  if (opensScenario(request)) {
    weaponControls.hidden = true;
    scenarioHost.hidden = false;
    enterScenario();
  } else if (mode === 'model') {
    weaponControls.hidden = true;
    modelHost.hidden = false;
    enterModel();
  } else if (mode === 'outfits') {
    weaponControls.hidden = true;
    outfitHost.hidden = false;
    enterOutfits();
  }
  const tick = (now: number) => {
    const frameMs = last === undefined ? 0 : now - last;
    const dt = Math.min(MAX_FRAME_S, frameMs / 1000);
    last = now;
    frame = requestAnimationFrame(tick);
    const wasPaused = clock.paused;
    frameNow = clock.tick(now, dt);
    // `at=` paused the scene by itself: the rows have to say so.
    if (clock.paused !== wasPaused) {
      time.redraw();
      scenario?.timeChanged();
    }
    const other = scenario ?? inspector ?? gallery;
    if (other) {
      if (scenario) scenario.update(frameNow, { now, dt, elapsed: frameMs / 1000 });
      else if (inspector) inspector.update(frameNow, dt);
      else gallery?.update(frameNow.dt, dt);
      perf.render(other.draw, now, frameMs);
      if (reportReady) {
        document.title = 'viewer:ready';
        reportReady = false;
      }
      return;
    }
    stepPose(frameNow.now, frameNow.dt, true);
    perf.render(drawWeapon, now, frameMs);
  };
  function drawWeapon() {
    view.renderScopeLens(renderer, backdrop.scene, view.camera);
    renderer.clear();
    view.render(renderer);
    if (reportReady) {
      document.title = 'viewer:ready';
      reportReady = false;
    }
  }
  frame = requestAnimationFrame(tick);

  exit.addEventListener('click', async () => {
    exit.disabled = true;
    fullscreen.disabled = true;
    cancelAnimationFrame(frame);
    listeners.abort();
    scenario?.dispose();
    inspector?.dispose();
    gallery?.dispose();
    perf.dispose();
    window.removeEventListener('resize', resize);
    view.dispose();
    backdrop.dispose();
    scenarioGun?.dispose();
    environment.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    if (document.fullscreenElement === stage) await toggleFullscreen(stage);
    onExit();
  });
}
