import { OUTFITS, type OutfitId, PLAYER_COLORS, getMaps } from '@calindra-strike/shared';
import { SERVER_HTTP } from '../config.ts';
import { type Settings, saveSettings } from '../settings.ts';
import { h } from './dom.ts';
import { SHELVES, type CardPoint, isFestiveMap, isOutfitArrow, nearestOutfit, shelfOf, startingOutfit } from './outfit-nav.ts';
import { createOutfitPreview } from './outfit-preview.ts';

const FESTIVE_NOTE = 'No Shopping de Natal o traje é sorteado. Sua escolha vale nos outros mapas.';
const STATUS_TIMEOUT_MS = 4000;

/** The server's current map name, or null when the server does not answer in time. */
async function currentMapName(): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), STATUS_TIMEOUT_MS);
  try {
    const res = await fetch(`${SERVER_HTTP}/status`, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) return null;
    const status = (await res.json()) as { map?: unknown };
    return typeof status.map === 'string' ? status.map : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface OutfitScreenOptions {
  /** The outfit is saved before this runs; the caller connects. */
  onEnter(): void;
  /** Back to the lobby without a connection. */
  onBack(): void;
}

/**
 * The screen between "jogar agora" and the connection. On the left, a turning 3D figure in the player's colour with
 * its name and blurb, and the buttons. On the right, the outfits on three shelves (Da casa, Nórdicos, Natal), each a
 * small card with a picture where WebGL works. The arrow keys follow the cards as they sit on screen, and the
 * selection saves the outfit's index. Enter goes in, Escape goes back. Returns the disposer.
 */
export function renderOutfitScreen(app: HTMLElement, settings: Settings, opts: OutfitScreenOptions): () => void {
  let selected = startingOutfit(settings.outfit);
  let entering = false;
  let disposed = false;

  const title = h('h1', { id: 'outfit-title', text: 'Escolha seu traje' });
  const subtitle = h('p', { class: 'sub', text: 'Só muda a aparência: vida, velocidade e a cor do time ficam iguais.' });

  const canvas = h('canvas', { class: 'outfit-canvas', 'aria-label': 'Pré-visualização do traje, arraste para girar' });
  const noPreview = h('p', { class: 'outfit-nopreview', hidden: true, text: 'Pré-visualização indisponível neste navegador.' });
  const preview = createOutfitPreview(canvas, settings.name, PLAYER_COLORS[settings.color], settings.quality, selected);
  if (!preview) noPreview.hidden = false;
  let pictures: readonly string[] | null = preview && preview.pictures.length === OUTFITS.length ? preview.pictures : null;
  const thumbs: HTMLImageElement[] = [];

  const cards: HTMLButtonElement[] = [];
  function card(index: number): HTMLButtonElement {
    const picture = pictures?.[index];
    const thumb = picture ? h('img', { class: 'outfit-thumb', src: picture, alt: '', draggable: 'false' }) : null;
    if (thumb) thumbs.push(thumb);
    const button = h('button', {
      class: 'outfit-card',
      type: 'button',
      role: 'radio',
      'aria-checked': String(index === selected),
      tabindex: index === selected ? '0' : '-1',
      'data-outfit': String(index),
      onclick: () => choose(index, false),
    }, [thumb, h('span', { class: 'outfit-name', text: OUTFITS[index].name })]);
    cards[index] = button;
    return button;
  }
  const shelves = SHELVES.map(({ group, title: label }) => {
    const heading = h('h2', { class: 'outfit-shelf-title', id: `outfit-shelf-${group}`, text: label });
    const members = OUTFITS.map((_, i) => i).filter((i) => shelfOf(OUTFITS[i]) === group);
    const grid = h('div', { class: pictures ? 'outfit-grid' : 'outfit-grid no-pictures', role: 'group', 'aria-labelledby': `outfit-shelf-${group}` }, members.map(card));
    return h('section', { class: 'outfit-shelf' }, [heading, grid]);
  });
  const shelfList = h('div', { class: 'outfit-shelves', role: 'radiogroup', 'aria-labelledby': 'outfit-title' }, shelves);

  const captionName = h('strong', { class: 'outfit-caption-name' });
  const captionBlurb = h('span', { class: 'outfit-caption-blurb' });
  const stage = h('figure', { class: 'outfit-stage', 'aria-live': 'polite' }, [
    h('div', { class: 'outfit-view' }, [canvas, noPreview]),
    h('figcaption', { class: 'outfit-caption' }, [captionName, captionBlurb]),
  ]);

  const festiveNote = h('p', { class: 'outfit-note', role: 'note', hidden: true, text: FESTIVE_NOTE });
  const back = h('button', { class: 'btn outfit-back', type: 'button', text: 'voltar', onclick: () => opts.onBack() });
  const enter = h('button', { class: 'btn btn-primary outfit-enter', type: 'button', text: 'entrar', onclick: () => confirm() });

  function paintSelection(): void {
    cards.forEach((c, i) => {
      c.setAttribute('aria-checked', String(i === selected));
      c.tabIndex = i === selected ? 0 : -1;
    });
    captionName.textContent = OUTFITS[selected].name;
    captionBlurb.textContent = OUTFITS[selected].blurb;
  }

  function choose(outfit: OutfitId, focus: boolean): void {
    if (entering) return;
    if (outfit !== selected) {
      selected = outfit;
      paintSelection();
      preview?.setOutfit(outfit);
    }
    if (focus) cards[outfit].focus();
  }

  /** Where each card sits now, so the arrows follow the screen rather than the table's order. */
  function points(): CardPoint[] {
    return cards.map((c, id) => {
      const r = c.getBoundingClientRect();
      return { id, x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
  }

  function confirm(): void {
    if (entering) return;
    entering = true;
    settings.outfit = selected;
    saveSettings(settings);
    enter.disabled = true;
    back.disabled = true;
    for (const c of cards) c.disabled = true;
    preview?.lock();
    enter.textContent = 'conectando…';
    opts.onEnter();
  }

  const root = h('section', { class: 'lobby outfit-screen', 'aria-labelledby': 'outfit-title' }, [
    h('div', { class: 'lobby-cover', 'aria-hidden': 'true' }),
    h('div', { class: 'outfit-inner' }, [
      h('div', { class: pictures ? 'outfit-body' : 'outfit-body no-pictures' }, [
        h('div', { class: 'outfit-main' }, [
          h('header', { class: 'outfit-head' }, [title, subtitle]),
          stage,
          h('div', { class: 'outfit-foot' }, [festiveNote, h('div', { class: 'join-actions outfit-actions' }, [back, enter])]),
        ]),
        shelfList,
      ]),
    ]),
  ]);

  /* On the document, so the keys work after a drag on the figure has moved the focus off the cards. */
  const onKey = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || entering) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      opts.onBack();
      return;
    }
    if (e.key === 'Enter' && e.target !== back) {
      e.preventDefault();
      confirm();
      return;
    }
    if (isOutfitArrow(e.key)) {
      e.preventDefault();
      choose(nearestOutfit(points(), selected, e.key), true);
    }
  };
  document.addEventListener('keydown', onKey);

  paintSelection();
  app.replaceChildren(root);
  cards[selected].focus({ preventScroll: true });

  void currentMapName().then((mapName) => {
    if (disposed || mapName === null) return;
    festiveNote.hidden = !isFestiveMap(mapName, getMaps());
  });

  return () => {
    disposed = true;
    document.removeEventListener('keydown', onKey);
    preview?.dispose();
    for (const thumb of thumbs) thumb.removeAttribute('src');
    thumbs.length = 0;
    pictures = null;
  };
}
