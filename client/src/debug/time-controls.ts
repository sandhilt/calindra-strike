import { buttonRow, checkRow, choiceRow, group, rangeRow } from '../ui/controls.ts';
import { h } from '../ui/dom.ts';
import { MAX_SPEED, MIN_SPEED, type SceneClock } from './scene-clock.ts';
import { SPEED_PRESETS } from './studio.ts';

/** The time rows of a debug view over the shared clock. `redraw` shows the clock's state again after a key or another view changed it. */
export function createTimeControls(clock: SceneClock, title = 'tempo'): { element: HTMLElement; redraw(): void } {
  const element = h('div');
  const nothing = () => {};
  const redraw = () => element.replaceChildren(group(
    title,
    rangeRow('velocidade', { min: MIN_SPEED, max: MAX_SPEED, step: 0.05 }, () => clock.speed, (v) => clock.setSpeed(v), (v) => `${v}×`, nothing),
    choiceRow('câmera lenta', SPEED_PRESETS.map((v) => ({ v, label: `${v}×` })), () => clock.speed, (v) => {
      clock.setSpeed(v);
      redraw();
    }, nothing),
    checkRow('pausar', 'congela a cena (tecla P); a câmera continua livre', () => clock.paused, (v) => (clock.paused = v), nothing),
    buttonRow(h('button', { class: 'btn', type: 'button', text: 'passo de 1/30 s (.)', onclick: () => {
      clock.step();
      redraw();
    } })),
    h('small', { class: 'hint', text: 'P pausa, ponto avança um quadro, [ e ] mudam a velocidade, mesmo sem o painel.' }),
  ));
  // The slider moves a speed the buttons show pressed: show it again once the slider is let go.
  element.addEventListener('change', (event) => {
    if ((event.target as HTMLInputElement).type === 'range') redraw();
  });
  redraw();
  return { element, redraw };
}
