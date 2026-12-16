import { type Settings, saveSettings } from '../settings.ts';
import { ICONS, type IconName, h, svg } from './dom.ts';

/** What the home screen's music switch shows and offers: muted, it offers to play the menu music again. */
export function menuMuteLook(muted: boolean): { icon: IconName; label: string } {
  return muted
    ? { icon: 'mute', label: 'tocar música do menu' }
    : { icon: 'audio', label: 'silenciar música do menu' };
}

/**
 * The home screen's menu-music switch. A click flips the saved setting, stores it and calls `onChange`, the one place
 * the music follows it: the click is the gesture the browser wants, so unmuting starts the loop on that click, after the worker renders it when a muted lobby never did (about a second). The setting
 * only ever reaches the lobby's own music; the sliders, the station music and the match sounds are untouched.
 */
export function menuMuteButton(settings: Settings, onChange: () => void): HTMLButtonElement {
  const button = h('button', { class: 'btn music-mute', type: 'button' });
  const draw = () => {
    const look = menuMuteLook(settings.menuMusicMuted);
    const icon = svg(ICONS[look.icon]);
    icon.setAttribute('aria-hidden', 'true');
    button.replaceChildren(icon);
    button.classList.toggle('muted', settings.menuMusicMuted);
    button.title = look.label;
    button.setAttribute('aria-label', 'música do menu');
    button.setAttribute('aria-pressed', String(settings.menuMusicMuted));
  };
  draw();
  button.addEventListener('click', () => {
    settings.menuMusicMuted = !settings.menuMusicMuted;
    saveSettings(settings);
    draw();
    onChange();
  });
  return button;
}
