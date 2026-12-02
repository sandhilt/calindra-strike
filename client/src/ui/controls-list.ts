import { RADIO_MENUS } from '@calindra-strike/shared';
import { type ControlGroup, type ActionId, type Bindings, actionBindingLabel, bindingLabel, effectiveBindings } from '../game/bindings.ts';
import type { IconName } from './icons.ts';

export interface TouchpadTip {
  readonly title: string;
  readonly text: string;
}

/** Keyboard keys of an action only, so a touchpad player is not told to press a side button. Every key when the action has none. */
function keyboardLabel(bindings: Bindings, id: ActionId): string {
  const keys = effectiveBindings(bindings, id).filter((code) => !code.startsWith('Mouse'));
  return keys.length ? keys.map(bindingLabel).join(' / ') : actionBindingLabel(bindings, id);
}

/** Tips for playing on a touchpad: taps, a two-finger click and scroll stand in for the mouse. Labels follow the player's bindings. */
export function touchpadTips(bindings: Bindings): readonly TouchpadTip[] {
  const fire = actionBindingLabel(bindings, 'fire');
  const aim = actionBindingLabel(bindings, 'aim');
  const leanLeft = keyboardLabel(bindings, 'leanLeft');
  const leanRight = keyboardLabel(bindings, 'leanRight');
  const previous = actionBindingLabel(bindings, 'previousWeapon');
  const next = actionBindingLabel(bindings, 'nextWeapon');
  const radio = RADIO_MENUS.map((menu) => bindingLabel(menu.key)).join(', ');
  // A rebound key needs no touchpad gesture, so the gesture advice only shows while the mouse button is bound.
  const fireByMouse = effectiveBindings(bindings, 'fire').includes('Mouse1');
  const aimByMouse = effectiveBindings(bindings, 'aim').includes('Mouse2');
  return [
    { title: 'Tocar', text: fireByMouse
      ? `Ative o toque para clicar nas configurações do touchpad do sistema. Um toque é ${fire}.`
      : `Atirar está em ${fire}, então o toque no touchpad não atira. Para atirar com um toque, volte o atalho ao padrão nesta página.` },
    { title: 'Mirar', text: aimByMouse
      ? `${aim} é o botão direito: clique com dois dedos (em alguns sistemas, toque com dois dedos). Se for difícil acertar, clique no atalho nesta página e aperte uma tecla. ${radio} são do rádio e não podem ser usados.`
      : `Mirar está em ${aim}, então não precisa do clique com dois dedos. ${radio} são do rádio e não podem ser usados.` },
    { title: 'Inclinar', text: `Os atalhos padrão incluem os botões laterais do mouse, que o touchpad não tem. Use ${leanLeft} e ${leanRight}.` },
    { title: 'Trocar de arma', text: `Rolar com dois dedos troca de arma (${previous} e ${next}). Se isso acontecer sem querer, troque esses atalhos nesta página por uma tecla, ou use 1, 2, 3 e Q.` },
    { title: 'Sensibilidade', text: 'A câmera recebe a entrada bruta do navegador, quando ele aceita, então a velocidade do ponteiro do sistema não entra no giro. Se ainda estiver lenta ou rápida, ajuste a sensibilidade no menu Esc, aba jogo.' },
  ];
}

export const CONTROL_SECTIONS: readonly { id: ControlGroup; icon: IconName }[] = [
  { id: 'movimento', icon: 'move' },
  { id: 'combate', icon: 'gun' },
  { id: 'interface', icon: 'scoreboard' },
];

export function controlRows(bindings: Bindings, group: ControlGroup): { keys: string; label: string }[] {
  const crouch = actionBindingLabel(bindings, 'crouch');
  const sprint = actionBindingLabel(bindings, 'sprint');
  if (group === 'movimento') return [
    { keys: `${sprint} + ${crouch}`, label: 'deslizar' },
    { keys: crouch, label: 'deitar (dois toques)' },
  ];
  if (group === 'combate') return [];
  return [
    { keys: 'Esc', label: 'menu / soltar o mouse / cancelar captura (fixo)' },
    { keys: RADIO_MENUS.map((menu) => bindingLabel(menu.key)).join(' '), label: 'abrir o rádio (fixo)' },
    { keys: '1–9 / 0', label: 'escolher / fechar no rádio aberto (fixo)' },
    { keys: 'Enter / Esc', label: 'enviar / fechar no chat aberto (fixo)' },
    { keys: '1–3', label: 'escolher arma em «pronto?» / votar no pódio (fixo)' },
    { keys: 'Enter / Espaço', label: 'jogar em «pronto?» (fixo)' },
    { keys: '← → / Home / End', label: 'navegar na barra de abas (fixo)' },
    { keys: 'WASD / Shift / E / Q / C', label: 'voar com a câmera livre (fixo)' },
    { keys: 'Espaço / ← → / Mouse 1 / Mouse 2 / 1–2 / J / Tab', label: 'câmera, alvo, equipe, jogar e placar ao assistir (fixo)' },
  ];
}
