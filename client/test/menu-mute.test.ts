import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaults, loadSettings } from '../src/settings.ts';
import { menuMuteButton, menuMuteLook } from '../src/ui/menu-mute.ts';

test('the switch offers to silence the music while it plays, and to play it while muted', () => {
  assert.deepEqual(menuMuteLook(false), { icon: 'audio', label: 'silenciar música do menu' });
  assert.deepEqual(menuMuteLook(true), { icon: 'mute', label: 'tocar música do menu' });
});

/** Enough of an element for the `h` and `svg` builders: the button, its icon and the template `svg` parses into. */
class FakeElement extends EventTarget {
  className = '';
  title = '';
  textContent = '';
  innerHTML = '';
  readonly attrs = new Map<string, string>();
  readonly classes = new Set<string>();
  children: unknown[] = [];
  readonly content = { get firstElementChild() { return new FakeElement(); } };
  readonly classList = {
    toggle: (name: string, on: boolean) => {
      if (on) this.classes.add(name);
      else this.classes.delete(name);
    },
  };
  setAttribute(key: string, value: string): void { this.attrs.set(key, value); }
  replaceChildren(...nodes: unknown[]): void { this.children = nodes; }
  append(node: unknown): void { this.children.push(node); }
}

function browser(t: { after(fn: () => void): void }): Map<string, string> {
  const store = new Map<string, string>();
  const globals = {
    document: { createElement: () => new FakeElement() },
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  return store;
}

test('a click on the switch mutes, saves the setting and tells the lobby to follow it', (t) => {
  browser(t);
  const settings = defaults();
  let followed = 0;
  const button = menuMuteButton(settings, () => { followed += 1; }) as unknown as FakeElement;

  assert.equal(button.attrs.get('aria-label'), 'música do menu');
  assert.equal(button.attrs.get('aria-pressed'), 'false');
  assert.equal(button.title, 'silenciar música do menu');
  assert.equal(button.classes.has('muted'), false);

  button.dispatchEvent(new Event('click'));
  assert.equal(settings.menuMusicMuted, true);
  assert.equal(followed, 1);
  assert.equal(loadSettings().menuMusicMuted, true, 'the mute survives a reload');
  assert.equal(button.attrs.get('aria-label'), 'música do menu');
  assert.equal(button.attrs.get('aria-pressed'), 'true');
  assert.equal(button.classes.has('muted'), true);

  button.dispatchEvent(new Event('click'));
  assert.equal(settings.menuMusicMuted, false);
  assert.equal(followed, 2);
  assert.equal(loadSettings().menuMusicMuted, false, 'and so does unmuting');
  assert.equal(button.attrs.get('aria-label'), 'música do menu');
  assert.equal(button.attrs.get('aria-pressed'), 'false');
});
