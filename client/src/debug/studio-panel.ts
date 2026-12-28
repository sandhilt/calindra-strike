import type * as THREE from 'three';
import { buttonRow, checkRow, choiceRow, group, rangeRow, row } from '../ui/controls.ts';
import { h } from '../ui/dom.ts';
import { advancePath, formatShot, insertKey, keyOf, nextKeyTime, parseShot, poseOfSample, cameraAt, flowAt, type CameraKey, type PathPlayback } from './camera-path.ts';
import { markFlickerFaces } from './flicker-marker.ts';
import type { FlyPose } from './fly-camera.ts';
import { recordCanvas, recordingName, supportedRecording } from './recorder.ts';
import type { SceneClock } from './scene-clock.ts';
import { DAY_CYCLE_SECONDS, parseStudio, parseTod, phaseSeconds, shakeOffset, viewerQuery, type SceneState, type StudioGun, type StudioStart } from './studio.ts';

/** How far ahead a key's look point may sit, in units: the surface in view, so the path keeps it centred, within these bounds. */
const MIN_LOOK_UNITS = 20;
const MAX_LOOK_UNITS = 400;

/** What the studio needs from the scenario explorer. */
export interface StudioHost {
  canvas: HTMLCanvasElement;
  /** The explorer's camera, as last drawn: a new key is taken from it. */
  camera: THREE.PerspectiveCamera;
  scene: THREE.Scene;
  /** Units to the first solid surface along a unit direction, or `max`. */
  distanceAhead(eye: THREE.Vector3, direction: THREE.Vector3, max: number): number;
  /** The scene on show, for a shot's `viewer` query; the studio adds its own rows. */
  sceneState(): Omit<SceneState, 'tod' | 'paused' | 'speed' | 'layers'>;
  quality(): string;
  /** Sets up the scene a pasted shot's `viewer` query names. */
  showScene(query: string): void;
  /** Hides or brings back the panel and the HUD; `layers` keeps the laptop's screen and the aura's glow while hidden. */
  setClean(clean: boolean, layers: boolean): void;
  /** A loaded shot changed the scene's speed: the time rows are stale. */
  timeChanged(): void;
}

/** The camera a path holds for this frame. */
export interface PathView {
  pose: FlyPose;
  fov: number | undefined;
}

/**
 * The **estúdio** rows of the scenario explorer: time of day, the camera path a release video shot films, a clean picture,
 * recording and camera shake. It holds their state; the explorer asks it each frame what to draw.
 */
export function createStudio(host: StudioHost, clock: SceneClock, start: StudioStart) {
  const nothing = () => {};
  let tod = start.tod;
  let gun: StudioGun = start.gun;
  let shake = start.shake;
  let shakeSeconds = 0;
  let keys: CameraKey[] = start.keys;
  let flow = start.flow;
  let loop = start.loop;
  /** A path holds the camera while it plays and after it stops, until the camera is moved by hand or released. */
  let held = start.play || start.camSeconds !== null;
  let playback: PathPlayback = { seconds: start.camSeconds ?? keys[0]?.[0] ?? 0, playing: start.play };
  let cleanOnPlay = true;
  let clean = false;
  let layers = start.layers;
  /** Frames drawn so far. The first ones carry the time the scene took to compile, which is no part of a path or a recording. */
  let drawn = 0;
  /** The clean picture came from **tocar**, so the end of the path brings the panel back. */
  let cleanFromPlay = false;
  let recording: { stop(): void } | undefined;
  const mimeType = supportedRecording();
  let recordLeft = start.recordSeconds;
  let unmark: (() => void) | undefined;
  let marking = false;

  const status = h('small', { class: 'hint', role: 'status' });
  const say = (text: string) => (status.textContent = text);
  const keyList = h('div');
  const keyTime = h('input', { type: 'number', min: 0, step: 0.5, value: nextKeyTime(keys), 'aria-label': 'tempo da chave em segundos' });
  const text = h('textarea', { rows: 6, class: 'dbg-shot', spellcheck: false, 'aria-label': 'entrada de plano do shots.ts', placeholder: 'cole aqui uma entrada do shots.ts' });
  const recordButton = h('button', { class: 'btn', type: 'button', text: 'gravar (J)', onclick: () => toggleRecording() });

  const end = () => keys[keys.length - 1]?.[0] ?? 0;
  const sample = () => poseOfSample((flow ? flowAt : cameraAt)(keys, playback.seconds));

  function setClean(next: boolean) {
    cleanFromPlay = false;
    if (next === clean) return;
    clean = next;
    host.setClean(next, layers);
  }

  function hold(seconds: number) {
    held = true;
    playback = { seconds, playing: false };
  }

  function play() {
    if (keys.length < 2) {
      say('o caminho precisa de pelo menos duas chaves');
      return;
    }
    held = true;
    playback = { seconds: playback.playing || playback.seconds >= end() ? keys[0][0] : playback.seconds, playing: true };
    if (cleanOnPlay && !clean) {
      setClean(true);
      cleanFromPlay = true;
    }
  }

  function stop() {
    playback = { ...playback, playing: false };
    if (cleanFromPlay) setClean(false);
  }

  function release() {
    if (!held) return;
    stop();
    held = false;
  }

  function addKey() {
    const eye = host.camera.position;
    const direction = host.camera.getWorldDirection(eye.clone());
    const distance = Math.max(MIN_LOOK_UNITS, host.distanceAhead(eye, direction, MAX_LOOK_UNITS));
    // An empty box is no time at all, not second zero.
    const seconds = keyTime.value.trim() === '' ? NaN : Number(keyTime.value);
    const key = keyOf(Number.isFinite(seconds) ? seconds : nextKeyTime(keys), eye, direction, distance, host.camera.fov);
    keys = insertKey(keys, key);
    keyTime.value = String(nextKeyTime(keys));
    drawKeys();
    say(`chave em ${key[0]} s`);
  }

  function setKeys(next: CameraKey[]) {
    release();
    keys = next;
    playback = { seconds: keys[0]?.[0] ?? 0, playing: false };
    keyTime.value = String(nextKeyTime(keys));
    drawKeys();
  }

  function drawKeys() {
    keyList.replaceChildren(...(keys.length ? keys.map((key) => row(`${key[0]} s`, buttonRow(
      h('button', { class: 'btn', type: 'button', text: 'ir', onclick: () => hold(key[0]) }),
      h('button', { class: 'btn', type: 'button', text: 'remover', onclick: () => setKeys(keys.filter((k) => k !== key)) }),
    ))) : [h('small', { class: 'hint', text: 'nenhuma chave: voe até um ponto e aperte K' })]));
  }

  async function copyShot() {
    if (!keys.length) {
      say('adicione uma chave antes');
      return;
    }
    const quality = host.quality();
    const entry = formatShot('estudio', {
      viewer: viewerQuery({ ...host.sceneState(), tod, layers, paused: clock.paused, speed: clock.speed > 1 ? clock.speed : null }),
      ...(quality === 'high' ? {} : { quality }),
      keys,
      flow,
      slow: Math.min(1, clock.speed),
    });
    text.value = entry;
    try {
      await navigator.clipboard.writeText(entry);
      say('entrada copiada: cole em SHOTS no shots.ts do episódio');
    } catch {
      say('copie o texto abaixo');
    }
  }

  function loadShot() {
    const shot = parseShot(text.value);
    if ('error' in shot) {
      say(shot.error);
      return;
    }
    const query = new URLSearchParams(shot.viewer ?? '');
    if (shot.viewer !== undefined) {
      host.showScene(shot.viewer);
      tod = parseTod(query.get('tod'));
      ({ gun, layers } = parseStudio(query));
      clock.paused = query.get('pause') === '1';
    }
    flow = shot.flow;
    clock.setSpeed(shot.slow === 1 ? Number(query.get('speed') ?? 1) : shot.slow);
    host.timeChanged();
    setKeys(shot.keys);
    hold(keys[0][0]);
    draw();
    say(`${keys.length} chaves carregadas`);
  }

  function toggleRecording() {
    if (!mimeType) return;
    if (recording) {
      recording.stop();
      recording = undefined;
      recordLeft = null;
    } else {
      try {
        recording = recordCanvas(host.canvas, mimeType, () => recordingName(host.sceneState().map, new Date()), (name) => say(`salvo: ${name}`));
      } catch (error) {
        recordLeft = null;
        say(`não deu para gravar: ${error instanceof Error ? error.message : String(error)}`);
        return;
      }
      say('gravando o que a tela mostra, sem o painel e sem as camadas em HTML (luneta, avisos)');
    }
    recordButton.textContent = recording ? 'parar gravação (J)' : 'gravar (J)';
    recordButton.setAttribute('aria-pressed', String(!!recording));
  }

  function setFlickerMarks(on: boolean) {
    marking = on;
    unmark?.();
    unmark = undefined;
    if (!on) return;
    const marks = markFlickerFaces(host.scene);
    unmark = marks.unmark;
    say(marks.count === 0 ? 'nenhuma face piscando nesta cena' : `${marks.count} pares de faces marcados em rosa`);
  }

  const element = h('div');
  // A slider moves a value another row shows pressed: show it again once the slider is let go.
  element.addEventListener('change', (event) => {
    if ((event.target as HTMLInputElement).type === 'range') draw();
  });
  /** Builds the rows again, after a loaded shot changed what they show. */
  function draw() {
    drawKeys();
    element.replaceChildren(group(
      'estúdio',
      choiceRow<number | null>('hora do dia', [
        { v: null, label: 'mapa' },
        { v: phaseSeconds('day'), label: 'dia' },
        { v: phaseSeconds('afternoon'), label: 'tarde' },
        { v: phaseSeconds('night'), label: 'noite' },
      ], () => tod, (v) => {
        tod = v;
        draw();
      }, nothing),
      rangeRow('ciclo do dia', { min: 0, max: DAY_CYCLE_SECONDS - 1, step: 1 }, () => tod ?? 0, (v) => (tod = v), (v) => `${Math.round(v)} s`, nothing),
      checkRow('tremer a câmera', 'vai e volta 0,2 unidade para o lado: faces que piscam aparecem', () => shake, (v) => (shake = v), nothing),
      checkRow('marcar faces que piscam', 'destaca faces coplanares; confere a cena uma vez, ao ligar', () => marking, setFlickerMarks, nothing),
      choiceRow<StudioGun>('arma na imagem', [{ v: 'auto', label: 'como está' }, { v: 'show', label: 'mostrar' }, { v: 'hide', label: 'esconder' }], () => gun, (v) => (gun = v), nothing, 'V esconde e mostra, também durante a gravação'),
      row('tempo da chave (s)', keyTime),
      buttonRow(h('button', { class: 'btn btn-primary', type: 'button', text: 'adicionar chave (K)', onclick: addKey })),
      keyList,
      buttonRow(
        h('button', { class: 'btn', type: 'button', text: 'tocar (O)', onclick: play }),
        h('button', { class: 'btn', type: 'button', text: 'parar', onclick: stop }),
        h('button', { class: 'btn', type: 'button', text: 'soltar a câmera', onclick: release }),
        h('button', { class: 'btn', type: 'button', text: 'limpar', onclick: () => setKeys([]) }),
      ),
      checkRow('repetir', 'o caminho recomeça ao terminar', () => loop, (v) => (loop = v), nothing),
      choiceRow<boolean>('interpolação', [{ v: false, label: 'suave por trecho' }, { v: true, label: 'contínua' }], () => flow, (v) => (flow = v), nothing, 'as duas dos planos do vídeo: cameraAt para em cada chave, flow passa por elas'),
      checkRow('limpar ao tocar', 'esconde o painel enquanto o caminho toca', () => cleanOnPlay, (v) => (cleanOnPlay = v), nothing),
      checkRow('camadas', 'manter a tela do laptop e o brilho da aura na imagem limpa', () => layers, (v) => (layers = v), nothing),
      buttonRow(
        h('button', { class: 'btn', type: 'button', text: 'esconder painel (H)', onclick: () => setClean(true) }),
        ...(mimeType ? [recordButton] : []),
      ),
      buttonRow(h('button', { class: 'btn', type: 'button', text: 'copiar para o vídeo', onclick: () => void copyShot() })),
      text,
      buttonRow(h('button', { class: 'btn', type: 'button', text: 'carregar do texto', onclick: loadShot })),
      status,
      h('small', { class: 'hint', text: 'K adiciona chave, O toca ou para, H esconde ou mostra o painel (Esc também volta), J grava. A câmera e o caminho andam em tempo real, mesmo com a cena lenta ou parada.' }),
    ));
  }
  draw();

  return {
    element,
    get tod() {
      return tod;
    },
    get gun() {
      return gun;
    },
    get clean() {
      return clean;
    },
    release,
    get playing() {
      return playback.playing;
    },
    /** Moves a playing path on by the time that really passed and returns the camera it holds, if it holds one. */
    pathFrame(elapsed: number): PathView | undefined {
      if (!held || !keys.length) return undefined;
      const wasPlaying = playback.playing;
      playback = advancePath(playback, drawn < 2 ? 0 : elapsed, keys[0][0], end(), loop);
      if (wasPlaying && !playback.playing && cleanFromPlay) setClean(false);
      return sample();
    },
    /** Shakes the drawn camera sideways and starts what the URL asked for once there is a picture to record. */
    frame(camera: THREE.PerspectiveCamera, elapsed: number) {
      if (shake) {
        shakeSeconds += elapsed;
        camera.translateX(shakeOffset(shakeSeconds));
      }
      if (drawn < 2) {
        drawn++;
        return;
      }
      if (recordLeft === null || !mimeType) return;
      if (!recording) toggleRecording();
      else if ((recordLeft -= elapsed) <= 0) toggleRecording();
    },
    /** The studio's keys, locked or not; says whether the key was one. */
    hotkey(code: string): boolean {
      if (code === 'KeyH') setClean(!clean);
      else if (code === 'Escape' && clean) setClean(false);
      else if (code === 'KeyK') addKey();
      else if (code === 'KeyO') {
        if (playback.playing) stop();
        else play();
      } else if (code === 'KeyJ') toggleRecording();
      else if (code === 'KeyV') {
        gun = gun === 'hide' ? 'auto' : 'hide';
        draw();
      } else return false;
      return true;
    },
    /** The map was rebuilt: the flicker marks are on the old one. */
    mapChanged() {
      if (marking) setFlickerMarks(true);
    },
    start() {
      if (start.clean) setClean(true);
    },
    dispose() {
      if (recording) toggleRecording();
      unmark?.();
    },
  };
}
