import { OUTFITS, type OutfitId, PLAYER_COLORS, getMaps } from '@calindra-strike/shared';
import { SERVER_HTTP } from '../config.ts';
import { type Settings, saveSettings } from '../settings.ts';
import { h } from './dom.ts';
import { isFestiveMap, isOutfitArrow, moveOutfit, startingOutfit } from './outfit-nav.ts';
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
 * The screen between "jogar agora" and the connection: six outfit cards (a radio group, each with a picture of its
 * figure where WebGL works) and a turning 3D figure in the player's colour. Enter goes in with the selected outfit,
 * Escape goes back. Returns the disposer, which also drops the pictures.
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

  const cards = OUTFITS.map((outfit, i) => {
    const picture = pictures?.[i];
    const thumb = picture ? h('img', { class: 'outfit-thumb', src: picture, alt: '', draggable: 'false' }) : null;
    if (thumb) thumbs.push(thumb);
    return h('button', {
      class: 'outfit-card',
      type: 'button',
      role: 'radio',
      'aria-checked': String(i === selected),
      tabindex: i === selected ? '0' : '-1',
      'data-outfit': String(i),
      onclick: () => choose(i, false),
    }, [thumb, h('span', { class: 'outfit-name', text: outfit.name }), h('span', { class: 'outfit-blurb', text: outfit.blurb })]);
  });
  const grid = h('div', { class: pictures ? 'outfit-grid' : 'outfit-grid no-pictures', role: 'radiogroup', 'aria-labelledby': 'outfit-title' }, cards);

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
    cards.forEach((card, i) => {
      card.setAttribute('aria-checked', String(i === selected));
      card.tabIndex = i === selected ? 0 : -1;
    });
    captionName.textContent = OUTFITS[selected].name;
    captionBlurb.textContent = OUTFITS[selected].blurb;
  }

  function choose(outfit: OutfitId, focus: boolean): void {
    if (outfit !== selected) {
      selected = outfit;
      paintSelection();
      preview?.setOutfit(outfit);
    }
    if (focus) cards[outfit].focus();
  }

  function confirm(): void {
    if (entering) return;
    entering = true;
    settings.outfit = selected;
    saveSettings(settings);
    enter.disabled = true;
    back.disabled = true;
    enter.textContent = 'conectando…';
    opts.onEnter();
  }

  const body = h('div', { class: pictures ? 'outfit-body' : 'outfit-body no-pictures' }, [grid, stage]);
  const root = h('section', { class: 'lobby outfit-screen', 'aria-labelledby': 'outfit-title' }, [
    h('div', { class: 'lobby-cover', 'aria-hidden': 'true' }),
    h('div', { class: 'outfit-inner' }, [
      h('header', { class: 'outfit-head' }, [title, subtitle]),
      body,
      h('div', { class: 'outfit-foot' }, [festiveNote, h('div', { class: 'join-actions outfit-actions' }, [back, enter])]),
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
      choose(moveOutfit(selected, e.key), true);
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
