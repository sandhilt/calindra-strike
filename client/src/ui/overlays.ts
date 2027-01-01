import { issuesLink } from './issues-link.ts';
import { browserEngine } from '../game/speech.ts';
import { checkRow, choiceRow, controlsList, rangeRow, withIcon } from './controls.ts';
import { FIRST_MENU_TAB, MENU_TAB_IDS, type MenuTabId, menuTabForKey } from './menu-tabs.ts';
import { QUALITY_OPTIONS } from '../game/render/quality.ts';
import { RT_OPTIONS } from '../game/render/rt-levels.ts';
import { SOUND_PACKS } from '../game/sound-packs/index.ts';
import { MODE_LABEL, hasPlayerPoints, isTeamMode, winVerb, WEAPON, type WeaponCategory, type VoteInfo, type WeaponId, getMap, weaponDef } from '@calindra-strike/shared';
import type { PodiumData, TeamPanel } from '../game/client.ts';
import { CROSSHAIR_COLORS, type Settings, saveSettings } from '../settings.ts';
import { categoryMenuKey, categoryWeaponKey, isBackKey, isReadyKey, weaponMenuKey, weaponPage, PRIMARY_MENU_CHOICES, weaponCategories, weaponMenuLevels, weaponsInCategory, WEAPON_CATEGORY_LABEL, WEAPON_MENU_DIGITS } from '../game/weapon-menu.ts';
import { weaponPicker } from './weapon-picker.ts';
import { ICONS, type IconName, gameLogo, h, svg } from './dom.ts';
import { actionBindingLabel } from '../game/bindings.ts';
import { ARMOR_BOUGHT_NOTICE, BUY_ARMOR_CODE, type BuyMenuView, GOLD_DAMAGE_PERCENT, buyShortcutPage, formatZpc } from '../game/zpc.ts';

const CATEGORY_ICON: Readonly<Record<WeaponCategory, string>> = {
  pistol: ICONS.pistol, smg: ICONS.smg, shotgun: ICONS.shotgun, rifle: ICONS.rifle,
  sniper: ICONS.sniper, lmg: ICONS.lmg, melee: ICONS.gun, special: ICONS.special,
};

/** A weapon's own icon in the buy menu: the shield and the launcher have a drawing each, every other gun wears its category's. */
function weaponMenuIcon(id: WeaponId): string {
  const def = weaponDef(id);
  if (def.shield !== undefined) return ICONS.shieldGun;
  if (def.holderGun) return ICONS.launcher;
  return CATEGORY_ICON[def.category];
}

const WEAPON_BLURB: Partial<Record<WeaponId, string>> = {
  [WEAPON.RIFLE]: '1 tiro na cabeça. Spray que sobe.',
  [WEAPON.SMG]: 'Rápida e precisa correndo.',
  [WEAPON.SHOTGUN]: 'Rainha do corpo a corpo.',
  [WEAPON.SNIPER]: 'Um tiro de longe. Botão direito: luneta.',
  [WEAPON.LMG]: 'Recarga longa.',
};

const GROUPED_LOADOUT = weaponMenuLevels(PRIMARY_MENU_CHOICES) === 2;
const NEXT_WEAPON_PAGE = /^(?:Digit|Numpad)0$/;

function weaponStats(weapon: WeaponId): string {
  const { damage, pellets, mag } = weaponDef(weapon);
  return `${pellets > 1 ? `${pellets} × ` : ''}${damage} dano · ${mag} no carregador`;
}

export interface OverlayHooks {
  join(): void;
  resume(): void;
  leave(): void;
  /** Leaves the match and opens the graphics test in the lobby: running it beside a live match would measure both. */
  benchmark(): void;
  spectate(): void;
  switchTeam(): void;
  vote(option: number): void;
  settingsChanged(s: Settings): void;
  /** A buy menu line was picked with the mouse. */
  buy(weapon: WeaponId, gold: boolean): void;
  buyCategory(category: WeaponCategory | null): void;
  buyArmor(): void;
}

type OptionList<T> = readonly { v: T; label: string; style?: string; icon?: string }[];

/** The row builders a tab page uses, already wired to save and announce a change. */
interface MenuRows {
  slider(icon: IconName, label: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void, fmt: (v: number) => string): HTMLElement;
  seg<T>(icon: IconName, label: string, options: OptionList<T>, get: () => T, set: (v: T) => void, hint?: string): HTMLElement;
  toggle(icon: IconName, label: string, text: string, get: () => boolean, set: (v: boolean) => void, available?: boolean): HTMLElement;
  readonly canSpeak: boolean;
  benchmark(): void;
  changed(): void;
}

function primarySetting(s: Settings, rows: MenuRows): HTMLElement {
  const label = 'arma principal';
  const hint = 'vale a partir do próximo salto';
  if (GROUPED_LOADOUT) {
    return withIcon('gun', weaponPicker(label, PRIMARY_MENU_CHOICES, s.primary, (id) => {
      s.primary = id;
      rows.changed();
    }, hint));
  }
  return rows.seg('gun', label,
    PRIMARY_MENU_CHOICES.map(({ id, name, category }) => ({ v: id, label: name, icon: CATEGORY_ICON[category] })),
    () => s.primary, (id) => (s.primary = id), hint);
}

interface MenuTab {
  readonly label: string;
  readonly icon: IconName;
  readonly build: (s: Settings, rows: MenuRows) => HTMLElement;
}

/** The pause menu's pages: a page is one row here. Tab order comes from `MENU_TAB_IDS`. */
const MENU_TABS: Record<MenuTabId, MenuTab> = {
  game: {
    label: 'jogo',
    icon: 'game',
    build: (s, r) =>
      h('div', { class: 'menu-rows' }, [
        h('div', { class: 'primary-settings' }, [
          primarySetting(s, r),
          r.seg(
            'swap',
            'lado da arma',
            [
              { v: false, label: 'direita' },
              { v: true, label: 'esquerda' },
            ],
            () => s.leftHanded,
            (v) => (s.leftHanded = v),
          ),
        ]),
        r.slider('eye', 'campo de visão', 75, 110, 1, () => s.fov, (v) => (s.fov = v), (v) => `${v}°`),
        r.slider('mouse', 'sensibilidade', 0.3, 8, 0.05, () => s.sensitivity, (v) => (s.sensitivity = v), (v) => v.toFixed(2)),
        r.toggle('video', 'replay da morte', 'mostra os últimos segundos antes de você morrer', () => s.deathReplay, (v) => (s.deathReplay = v)),
      ]),
  },
  audio: {
    label: 'áudio',
    icon: 'audio',
    build: (s, r) =>
      h('div', { class: 'menu-rows' }, [
        r.slider('audio', 'volume', 0, 1, 0.05, () => s.volume, (v) => (s.volume = v), (v) => `${Math.round(v * 100)}%`),
        r.slider('audio', 'música', 0, 1, 0.05, () => s.musicVolume, (v) => (s.musicVolume = v), (v) => `${Math.round(v * 100)}%`),
        r.seg('music', 'pacote de sons', SOUND_PACKS.map((p) => ({ v: p.id, label: p.label })), () => s.soundPack, (v) => (s.soundPack = v)),
        r.toggle('mic', 'anunciador', 'voz nas sequências de kills e nos headshots', () => s.announcer, (v) => (s.announcer = v), r.canSpeak),
        r.toggle('radio', 'voz do rádio', 'fala o rádio do seu time em voz alta', () => s.radioVoice, (v) => (s.radioVoice = v), r.canSpeak),
      ]),
  },
  video: {
    label: 'vídeo',
    icon: 'video',
    build: (s, r) =>
      h('div', { class: 'menu-rows' }, [
        r.seg('video', 'gráficos', QUALITY_OPTIONS, () => s.quality, (v) => (s.quality = v), 'bordas suaves aplicam ao reentrar'),
        r.seg('sun', 'sombra de contato', RT_OPTIONS, () => s.lightRt, (v) => (s.lightRt = v), 'escurece cantos e vãos, só no gráfico alta; automático baixa sozinho se os quadros caírem, os outros ficam fixos'),
        r.seg(
          'activity',
          'estatísticas',
          [
            { v: false, label: 'ocultas' },
            { v: true, label: 'fps + ping' },
          ],
          () => s.showNet,
          (v) => (s.showNet = v),
        ),
        h('button', { class: 'btn benchmark-launch', type: 'button', title: 'Sai da partida e mede cada nível de gráficos neste PC', onclick: () => r.benchmark() }, [svg(ICONS.gauge), 'testar desempenho']),
      ]),
  },
  aim: {
    label: 'mira',
    icon: 'target',
    build: (s, r) =>
      h('div', { class: 'menu-rows' }, [
        r.slider('expand', 'tamanho', 2, 14, 1, () => s.crosshairSize, (v) => (s.crosshairSize = v), (v) => `${v}px`),
        r.slider('crosshair', 'abertura', 0, 10, 1, () => s.crosshairGap, (v) => (s.crosshairGap = v), (v) => `${v}px`),
        r.seg(
          'palette',
          'cor',
          CROSSHAIR_COLORS.map((c) => ({ v: c, label: '●', style: `color:${c}` })),
          () => s.crosshairColor,
          (v) => (s.crosshairColor = v),
        ),
        r.seg(
          'sliders',
          'comportamento',
          [
            { v: true, label: 'dinâmica' },
            { v: false, label: 'fixa' },
          ],
          () => s.dynamicCrosshair,
          (v) => (s.dynamicCrosshair = v),
        ),
      ]),
  },
  controls: {
    label: 'controles',
    icon: 'controls',
    build: (s, rows) => controlsList(s.bindings, (bindings) => {
      s.bindings = bindings;
      rows.changed();
    }),
  },
};

/** The tab the menu was last left on, kept for the page session so reopening the menu returns to it. */
let lastMenuTab: MenuTabId = FIRST_MENU_TAB;

/** Click-to-play, pause/settings menu, podium results and disconnect overlays. */
export class Overlays {
  private readonly click: HTMLElement;
  /** A new round whose mouse the browser kept: one click back to the match, and no weapon list. */
  private readonly back: HTMLElement;
  private readonly loadoutRows = h('div', { class: 'loadout-rows' });
  private loadoutCategory: WeaponCategory | null = null;
  private loadoutPage = 0;
  private refreshPauseLoadout = () => {};
  private readonly menu: HTMLElement;
  private readonly podium: HTMLElement;
  private readonly podiumCards = h('div', { class: 'podium-cards' });
  private readonly finalRows = h('tbody');
  private readonly finalScore = h('th', { scope: 'col', text: 'kills' });
  private readonly finalCount = h('span', { class: 'label' });
  private readonly finalScroll = h('div', { class: 'final-scroll', tabindex: 0, 'aria-label': 'Resultados de todos os jogadores' }, [
    h('table', {}, [
      h('caption', { class: 'sr-only', text: 'Placar completo da partida' }),
      h('thead', {}, [h('tr', {}, [
        h('th', { scope: 'col', text: '#' }), h('th', { scope: 'col', text: 'jogador' }), this.finalScore,
        h('th', { scope: 'col', text: 'mortes' }), h('th', { scope: 'col', text: 'hs' }),
        h('th', { scope: 'col', text: 'seq', title: 'maior sequência de kills' }),
      ])]),
      this.finalRows,
    ]),
  ]);
  private readonly finalScoreboard = h('section', { class: 'final-scoreboard glass', 'aria-label': 'Placar final' }, [
    h('header', {}, [h('h3', { text: 'placar completo' }), this.finalCount]),
    this.finalScroll,
  ]);
  private readonly podiumNext = h('div', { class: 'podium-next' });
  private readonly voteBox = h('div', { class: 'vote glass hidden' });
  private vote: VoteInfo | null = null;
  private reconnectEl: HTMLElement | null = null;
  private readonly podiumLabel = h('div', { class: 'label', text: 'fim de partida' });
  private readonly podiumTitle = h('h2', { text: 'pódio' });
  private readonly podiumScore = h('div', { class: 'podium-score hidden' });
  private readonly menuTabs = new Map<MenuTabId, HTMLButtonElement>();
  private readonly menuBody = h('div', { class: 'menu-body menu-pages' });
  private readonly menuPanels = new Map<MenuTabId, HTMLElement>();
  private readonly teamRow = h('div', { class: 'team-switch hidden' });
  private readonly menuTitle = h('h2', { text: 'pausado' });
  private nextMap = '';
  private lastSeconds = -1;
  private readonly readyCountdownEl = h('p', { class: 'ready-countdown hidden' });
  private readonly buyBox = h('div', { class: 'overlay buy-overlay hidden' });
  /** Shown under the weapon list and the pause menu's weapon row while the economy locks the loadout. */
  private readonly clickLockNote = h('p', { class: 'loadout-lock hidden' });
  private readonly menuLockNote = h('p', { class: 'loadout-lock hidden' });
  private loadoutLocked = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly settings: Settings,
    private readonly hooks: OverlayHooks,
  ) {
    this.renderPrimaryChoice();
    const play = h('button', { class: 'cs-row cs-ready', type: 'button', title: 'Enter ou espaço também confirmam', 'aria-label': 'jogar (enter)', onclick: () => hooks.resume() }, [
      h('span', { class: 'cs-key', 'aria-hidden': 'true', text: '↵' }),
      h('span', { class: 'cs-name', text: 'Jogar' }),
      h('small', { text: 'entra na partida' }),
    ]);
    const weapons = h('div', { class: 'cs-menu', role: 'group', 'aria-label': 'Arma principal' }, [
      h('div', { class: 'cs-title', text: 'Escolha sua arma' }),
      this.loadoutRows,
      play,
      this.clickLockNote,
      h('div', { class: 'cs-foot', text: 'Aperte o número ou clique' }),
    ]);
    this.click = h('div', { class: 'overlay' }, [
      h('div', { class: 'click-to-play' }, [
        gameLogo('game-logo cta-logo'),
        h('h2', { class: 'wordmark', text: 'pronto?' }),
        h('p', { text: 'Controle a queda e dispute o pódio com mais kills.' }),
        weapons,
        this.readyCountdownEl,
        h('p', { class: 'label', text: 'esc solta o mouse' }),
      ]),
    ]);
    this.back = h('div', { class: 'overlay hidden', onclick: () => hooks.resume() }, [
      h('div', { class: 'click-to-play' }, [
        h('h2', { class: 'wordmark', text: 'nova rodada' }),
        h('p', { text: 'Clique ou aperte Enter para voltar ao jogo.' }),
      ]),
    ]);
    this.menu = h('div', { class: 'overlay hidden' }, [this.buildMenu()]);
    this.menu.querySelector('.primary-settings')?.append(this.menuLockNote);
    this.podium = h('div', { class: 'podium-ui hidden' }, [
      h('div', { class: 'head' }, [gameLogo('game-logo podium-logo'), this.podiumLabel, this.podiumTitle, this.podiumScore]),
      h('div', {}, [this.podiumCards, this.podiumNext]),
      this.voteBox,
      this.finalScoreboard,
    ]);
    root.append(this.podium, this.click, this.back, this.menu, this.buyBox);
  }

  private buildMenu(): HTMLElement {
    const s = this.settings;
    const changed = () => {
      saveSettings(s);
      this.hooks.settingsChanged(s);
    };
    const rows: MenuRows = {
      slider: (icon, label, min, max, step, get, set, fmt) => withIcon(icon, rangeRow(label, { min, max, step }, get, set, fmt, changed)),
      seg: (icon, label, options, get, set, hint) => withIcon(icon, choiceRow(label, options, get, set, changed, hint)),
      toggle: (icon, label, text, get, set, available = true) =>
        withIcon(icon, checkRow(label, text, get, set, changed, available ? undefined : 'este navegador não tem voz sintetizada')),
      changed,
      canSpeak: browserEngine() !== null,
      benchmark: () => this.hooks.benchmark(),
    };

    for (const id of MENU_TAB_IDS) {
      const { label, icon, build } = MENU_TABS[id];
      const tab = h('button', { class: 'menu-tab', type: 'button', role: 'tab', id: `menu-tab-${id}`, 'aria-controls': `menu-panel-${id}`, onclick: () => this.selectMenuTab(id) }, [svg(ICONS[icon]), label]);
      this.menuTabs.set(id, tab);
      const page = build(s, rows);
      if (id === 'game') {
        const primary = page.querySelector('.primary-settings');
        this.refreshPauseLoadout = () => {
          if (!primary) return;
          primary.firstElementChild?.replaceWith(primarySetting(s, rows));
          this.setLoadoutLock(this.loadoutLocked ? actionBindingLabel(s.bindings, 'buy') : null);
        };
      }
      const readOnly = page.querySelector('button, input, select, a') === null;
      this.menuPanels.set(id, h('div', { class: 'menu-panel', role: 'tabpanel', id: `menu-panel-${id}`, 'aria-labelledby': `menu-tab-${id}`, tabindex: readOnly ? 0 : undefined }, [page]));
    }
    const tabList = h('div', { class: 'menu-tabs', role: 'tablist', 'aria-label': 'Configurações' }, [...this.menuTabs.values()]);
    tabList.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const next = menuTabForKey(e.key, lastMenuTab);
      if (next === null) return;
      e.preventDefault();
      e.stopPropagation();
      this.selectMenuTab(next);
      this.menuTabs.get(next)?.focus();
    });
    this.menuBody.append(...this.menuPanels.values());
    this.selectMenuTab(lastMenuTab);

    return h('div', { class: 'menu glass' }, [
      h('header', { class: 'menu-head' }, [h('div', {}, [this.menuTitle, h('p', { class: 'sub', text: 'O jogo continua rolando para os outros: volte logo.' })]), this.teamRow]),
      tabList,
      this.menuBody,
      h('div', { class: 'actions' }, [
        h('button', { class: 'btn btn-primary', type: 'button', text: 'voltar ao jogo', onclick: () => this.hooks.resume() }),
        h('button', { class: 'btn join-action', type: 'button', text: 'entrar no jogo', title: 'Entra na partida como jogador (J)', onclick: () => this.hooks.join() }),
        h('button', { class: 'btn spectate-action', type: 'button', text: 'assistir', title: 'Sai do jogo e entra só olhando', onclick: () => this.hooks.spectate() }),
        h('button', { class: 'btn', type: 'button', text: 'sair da partida', onclick: () => this.hooks.leave() }),
        issuesLink(),
      ]),
    ]);
  }

  /** One tab is selected at a time. The others stay built but hidden and out of the tab order, so their rows and their scroll place keep their state. */
  private selectMenuTab(id: MenuTabId): void {
    lastMenuTab = id;
    for (const [tabId, tab] of this.menuTabs) {
      const selected = tabId === id;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      const panel = this.menuPanels.get(tabId);
      if (!panel) continue;
      panel.classList.toggle('active', selected);
      panel.inert = !selected;
    }
  }

  private pickPrimary(id: WeaponId): void {
    if (this.loadoutLocked) return;
    this.settings.primary = id;
    saveSettings(this.settings);
    this.hooks.settingsChanged(this.settings);
    this.refreshPauseLoadout();
    this.loadoutRows.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
    this.loadoutRows.querySelector(`[data-weapon="${id}"]`)?.setAttribute('aria-pressed', 'true');
  }

  private loadoutWeapons() {
    if (!this.loadoutCategory) return PRIMARY_MENU_CHOICES;
    return weaponPage(weaponsInCategory(PRIMARY_MENU_CHOICES, this.loadoutCategory), this.loadoutPage);
  }

  private showLoadoutCategory(category: WeaponCategory | null): void {
    this.loadoutCategory = category;
    this.loadoutPage = 0;
    this.renderPrimaryChoice();
  }

  private nextLoadoutPage(): void {
    if (!this.loadoutCategory) return;
    const count = weaponsInCategory(PRIMARY_MENU_CHOICES, this.loadoutCategory).length;
    if (count <= WEAPON_MENU_DIGITS) return;
    this.loadoutPage = (this.loadoutPage + 1) % Math.ceil(count / WEAPON_MENU_DIGITS);
    this.renderPrimaryChoice();
  }

  private renderPrimaryChoice(): void {
    if (GROUPED_LOADOUT && this.loadoutCategory === null) {
      this.loadoutRows.replaceChildren(...weaponCategories(PRIMARY_MENU_CHOICES).map((category, i) =>
        h('button', { class: 'cs-row cs-weapon', type: 'button', disabled: this.loadoutLocked, onclick: () => this.showLoadoutCategory(category) }, [
          h('span', { class: 'cs-key', text: `${i + 1}.` }),
          h('span', { class: 'cs-name', text: WEAPON_CATEGORY_LABEL[category] }),
          svg(CATEGORY_ICON[category]),
        ]),
      ));
      return;
    }

    this.loadoutRows.replaceChildren(...this.loadoutWeapons().map(({ id, name, category }, i) =>
      h('button', {
        class: 'cs-row cs-weapon', type: 'button', disabled: this.loadoutLocked,
        'data-weapon': id, 'aria-pressed': String(this.settings.primary === id), onclick: () => this.pickPrimary(id),
      }, [
        h('span', { class: 'cs-key', text: `${i + 1}.` }),
        h('span', { class: 'cs-name', text: name }),
        h('small', { text: WEAPON_BLURB[id] ?? weaponStats(id) }),
        svg(CATEGORY_ICON[category]),
      ]),
    ));
    if (this.loadoutCategory) {
      if (weaponsInCategory(PRIMARY_MENU_CHOICES, this.loadoutCategory).length > WEAPON_MENU_DIGITS) {
        this.loadoutRows.append(h('button', { class: 'btn', type: 'button', disabled: this.loadoutLocked, text: '0 · próxima página', onclick: () => this.nextLoadoutPage() }));
      }
      this.loadoutRows.append(h('button', { class: 'btn', type: 'button', disabled: this.loadoutLocked, text: 'Voltar às categorias (esc)', onclick: () => this.showLoadoutCategory(null) }));
    }
  }

  /** The number keys pick a weapon and Enter or Space confirms while the "pronto?" screen is up. Nothing else sees them, so they cannot act in the world. */
  private readonly onMenuKey = (e: KeyboardEvent): void => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (isReadyKey(e.code)) {
      if (GROUPED_LOADOUT && this.loadoutRows.contains(document.activeElement)) return;
      e.preventDefault();
      e.stopPropagation();
      this.hooks.resume();
      return;
    }
    if (this.loadoutLocked) return;
    if (GROUPED_LOADOUT && this.loadoutCategory === null) {
      const category = categoryMenuKey(e.code, PRIMARY_MENU_CHOICES);
      if (!category) return;
      this.showLoadoutCategory(category);
    } else if (this.loadoutCategory && isBackKey(e.code)) {
      this.showLoadoutCategory(null);
    } else if (this.loadoutCategory && NEXT_WEAPON_PAGE.test(e.code)) {
      this.nextLoadoutPage();
    } else {
      const id = this.loadoutCategory
        ? categoryWeaponKey(e.code, PRIMARY_MENU_CHOICES, this.loadoutCategory, this.loadoutPage)?.id ?? null
        : weaponMenuKey(e.code);
      if (id === null) return;
      this.pickPrimary(id);
    }
    e.preventDefault();
    e.stopPropagation();
  };

  /** In an economy match the weapons come from the buy menu: both weapon selectors are disabled and name the buy key. Null unlocks them. */
  setLoadoutLock(buyKey: string | null): void {
    const locked = buyKey !== null;
    this.loadoutLocked = locked;
    const note = locked ? `nesse modo as armas vêm do menu de compras (${buyKey})` : '';
    for (const el of [this.clickLockNote, this.menuLockNote]) {
      el.textContent = note;
      el.classList.toggle('hidden', !locked);
    }
    this.loadoutRows.querySelectorAll('button').forEach((button) => { button.disabled = locked; });
    this.menu.querySelector('.primary-settings')?.classList.toggle('locked', locked);
    this.menu.querySelector('.primary-settings .seg, .primary-settings .weapon-picker')?.querySelectorAll<HTMLButtonElement | HTMLSelectElement>('button, select').forEach((button) => { button.disabled = locked; });
  }

  showClick(v: boolean): void {
    if (v) this.renderPrimaryChoice();
    this.click.classList.toggle('hidden', !v);
    this.hideReturn();
    document.removeEventListener('keydown', this.onMenuKey, true);
    if (v) document.addEventListener('keydown', this.onMenuKey, true);
  }

  showReturn(): void {
    this.back.classList.remove('hidden');
    document.addEventListener('keydown', this.onReturnKey, true);
  }

  private hideReturn(): void {
    this.back.classList.add('hidden');
    document.removeEventListener('keydown', this.onReturnKey, true);
  }

  private readonly onReturnKey = (e: KeyboardEvent): void => {
    // The match was left or rejoined with the screen up: its key goes with it.
    if (!this.back.isConnected) {
      this.hideReturn();
      return;
    }
    if (e.repeat || !isReadyKey(e.code)) return;
    e.preventDefault();
    e.stopPropagation();
    this.hooks.resume();
  };

  /** Keeps the offer buttons mounted while the quote changes. */
  showBuy(view: BuyMenuView | null): void {
    this.buyBox.classList.toggle('hidden', view === null);
    if (view === null) {
      this.buyBox.replaceChildren();
      delete this.buyBox.dataset.page;
      return;
    }
    const pageKey = view.page.kind === 'weapons' ? view.page.category : view.page.kind;
    if (this.buyBox.dataset.page !== pageKey) {
      this.buildBuyMenu(view);
      this.buyBox.dataset.page = pageKey;
    }
    const title = this.buyBox.querySelector('.cs-title');
    const quote = this.buyBox.querySelector('.buy-quote');
    const notice = this.buyBox.querySelector('.buy-notice');
    const section = view.page.kind === 'weapons' ? WEAPON_CATEGORY_LABEL[view.page.category] : 'Compra';
    if (title) title.textContent = `${section} · ${view.balance === null ? '—' : formatZpc(view.balance)}`;
    if (quote) quote.textContent = `cotação ${formatZpc(view.quote)}`;
    if (notice && notice.textContent !== view.notice) notice.textContent = view.notice;
    notice?.classList.toggle('ok', view.notice === ARMOR_BOUGHT_NOTICE);
    this.buyBox.querySelectorAll<HTMLElement>('.buy-row, .buy-category').forEach((line, r) => {
      const selected = r === view.cursor.row;
      if (selected && !line.classList.contains('cursor')) line.scrollIntoView({ block: 'nearest' });
      line.classList.toggle('cursor', selected);
    });
    const offers = view.rows.flatMap((row, r) => row.offers.map((offer) => ({ ...offer, row: r })));
    const armor = this.buyBox.querySelector<HTMLButtonElement>('.buy-armor');
    if (armor) {
      armor.disabled = view.armor.full || view.armor.missing > 0;
      const status = armor.querySelector<HTMLElement>('.buy-status');
      if (status) status.textContent = view.armor.full ? 'cheio' : view.armor.missing > 0 ? `faltam ${view.armor.missing}` : '';
    }
    this.buyBox.querySelectorAll<HTMLButtonElement>('.buy-offer').forEach((button, i) => {
      const offer = offers[i];
      button.disabled = offer.missing > 0;
      button.classList.toggle('cursor', offer.row === view.cursor.row && offer.gold === view.cursor.gold);
      const key = button.querySelector<HTMLElement>('.buy-key');
      if (key) key.hidden = view.page.kind === 'weapons' && (offer.gold !== view.cursor.gold || buyShortcutPage(offer.row) !== buyShortcutPage(view.cursor.row));
      const equipped = button.querySelector<HTMLElement>('.buy-equipped');
      if (equipped) equipped.hidden = !offer.equipped;
      const missing = button.querySelector<HTMLElement>('.buy-missing');
      if (missing) {
        missing.hidden = offer.missing === 0;
        missing.textContent = `faltam ${offer.missing}`;
      }
    });
  }

  private buildBuyMenu(view: BuyMenuView): void {
    const close = actionBindingLabel(this.settings.bindings, 'buy');
    const armorKey = BUY_ARMOR_CODE.replace('Key', '');
    const { page } = view;
    const categories = page.kind === 'categories' ? page.categories : [];
    const count = view.rows.length;
    const goldHint = view.rows.some(({ offers }) => offers.some(({ gold }) => gold)) ? 'G troca padrão e dourada · ' : '';
    const digitRange = page.kind === 'flat' && count > 0
      ? `1 a ${count} padrão · ${count + 1} a ${(2 * count) % 10} dourada`
      : null;
    this.buyBox.replaceChildren(
      h('div', { class: 'cs-menu buy-menu', role: 'dialog', 'aria-label': 'Compra de armas' }, [
        h('div', { class: 'cs-title' }),
        ...categories.map((category, i) => h('button', {
          class: 'cs-row buy-category', type: 'button', onclick: () => this.hooks.buyCategory(category),
        }, [
          h('span', { class: 'cs-key', text: `${i + 1}.` }),
          h('span', { class: 'cs-name', text: WEAPON_CATEGORY_LABEL[category] }),
        ])),
        ...(page.kind === 'weapons' ? [
          h('button', { class: 'btn', type: 'button', text: 'Voltar às categorias (esc)', onclick: () => this.hooks.buyCategory(null) }),
        ] : []),
        ...view.rows.map((row) => h('div', { class: 'buy-row', role: 'group', 'aria-label': row.name }, [
          h('div', { class: 'buy-weapon' }, [
            svg(weaponMenuIcon(row.weapon)),
            h('strong', { text: row.name }),
            h('small', { text: `${row.pellets > 1 ? `${row.pellets} × ` : ''}${row.damage} dano · ${row.mag} no carregador` }),
          ]),
          ...row.offers.map((offer) => h('button', {
            class: offer.gold ? 'buy-offer buy-gold' : 'buy-offer',
            type: 'button',
            onclick: () => this.hooks.buy(row.weapon, offer.gold),
          }, [
            h('kbd', { class: 'buy-key', text: String(offer.key) }),
            h('strong', { text: offer.gold ? 'dourada' : 'padrão' }),
            h('span', { text: formatZpc(offer.price) }),
            ...(offer.gold ? [h('small', { text: `+${GOLD_DAMAGE_PERCENT}% dano` })] : []),
            h('small', { class: 'buy-equipped', text: 'equipada' }),
            h('small', { class: 'buy-missing' }),
          ])),
        ])),
        h('button', { class: 'buy-armor', type: 'button', 'aria-label': 'Colete', onclick: () => this.hooks.buyArmor() }, [
          h('kbd', { class: 'buy-key', text: armorKey }),
          h('strong', { text: 'colete' }),
          h('span', { text: formatZpc(view.armor.price) }),
          h('small', { class: 'buy-status' }),
        ]),
        h('div', { class: 'cs-foot buy-quote' }),
        h('div', { class: 'buy-notice', role: 'status' }),
        ...(digitRange ? [h('div', { class: 'cs-foot', text: digitRange })] : []),
        h('div', { class: 'cs-foot', text: page.kind === 'categories'
          ? `Número ou ↑ ↓ e enter escolhe a categoria · ${armorKey} compra o colete · ${close} ou esc fecha`
          : `↑ ↓ escolhe · enter compra · ${goldHint}${armorKey} compra o colete · ${close} ou esc fecha` }),
        ...(page.kind === 'weapons' ? [
          h('div', { class: 'cs-foot', text: 'Número compra a arma na coluna marcada · esc ou backspace volta às categorias' }),
        ] : []),
      ]),
    );
  }

  showMenu(v: boolean, team: TeamPanel | null = null): void {
    if (!v) this.menu.querySelector<HTMLDialogElement>('.binding-capture[open]')?.close();
    this.menu.classList.toggle('hidden', !v);
    if (v) {
      this.click.classList.add('hidden');
      this.hideReturn();
    }
    const spectating = team?.kind === 'spectator';
    this.menu.classList.toggle('spectator-menu', spectating);
    this.menuTitle.textContent = spectating ? 'assistindo' : 'pausado';
    if (v) this.renderTeamRow(team);
  }

  /** Spectators pick their team on the HUD bar, so only players get a row here. */
  private renderTeamRow(team: TeamPanel | null): void {
    this.teamRow.classList.toggle('hidden', team?.kind !== 'player');
    if (team?.kind !== 'player') return;
    const otherTeam = team.team === 0 ? 1 : 0;
    const mine = team.sides[team.team];
    const other = team.sides[otherTeam];
    this.teamRow.replaceChildren(
      h('div', { class: 'team-current', style: `--team:${mine.color}` }, [h('span', { class: 'label', text: 'seu time' }), h('b', { text: mine.name })]),
      h('button', {
        class: 'btn',
        type: 'button',
        style: `--team:${other.color}`,
        disabled: !team.canSwitch,
        title: team.canSwitch ? '' : 'O outro time já tem a mesma quantidade ou mais jogadores',
        text: team.canSwitch ? `ir para ${other.name}` : `${other.name}: time cheio`,
        onclick: () => this.hooks.switchTeam(),
      }),
    );
  }

  showPodium(data: PodiumData | null, next: string): void {
    this.podium.classList.toggle('hidden', !data);
    if (!data) return;
    this.hideReturn();
    this.vote = data.vote;
    this.updateVotes(data.vote?.counts ?? [], -1);
    this.nextMap = next;
    this.lastSeconds = -1;
    const tdm = isTeamMode(data.mode);
    const playerPoints = hasPlayerPoints(data.mode);
    const unit = data.mode === 'lms' ? 'rodadas' : playerPoints ? 'pontos' : 'kills';
    this.finalScore.textContent = unit;
    this.podiumScore.classList.toggle('hidden', !tdm);
    if (tdm) {
      const w = data.winner;
      this.podiumLabel.textContent = w < 0 ? `fim de partida · ${MODE_LABEL[data.mode]}` : w === data.myTeam ? `seu time venceu! · ${MODE_LABEL[data.mode]}` : `não foi dessa vez · ${MODE_LABEL[data.mode]}`;
      this.podiumTitle.textContent = w < 0 ? 'empate' : `${data.sides[w].name} ${winVerb(data.sides[w])}`;
      this.podiumTitle.style.color = w < 0 ? '' : data.sides[w].color;
      this.podiumScore.replaceChildren(
        h('span', { style: `color:${data.sides[0].color}`, text: data.sides[0].name }),
        h('b', { text: `${data.teams[0] ?? 0} × ${data.teams[1] ?? 0}` }),
        h('span', { style: `color:${data.sides[1].color}`, text: data.sides[1].name }),
      );
    } else if (playerPoints) {
      const winner = data.results.find((r) => r.id === data.winner);
      this.podiumLabel.textContent = MODE_LABEL[data.mode];
      this.podiumTitle.textContent = winner ? `${winner.name} venceu` : 'empate';
      this.podiumTitle.style.color = winner ? data.colorFor(winner) : '';
    } else {
      this.podiumLabel.textContent = 'fim de partida';
      this.podiumTitle.textContent = 'pódio';
      this.podiumTitle.style.color = '';
    }
    const order = [1, 0, 2];
    const cls = ['first', 'second', 'third'];
    const place = tdm && data.winner >= 0 ? ['mvp do time', '2º do time', '3º do time'] : ['1º lugar', '2º lugar', '3º lugar'];
    this.podiumCards.replaceChildren(
      ...order.map((i) => {
        const r = data.featured[i];
        if (!r) return h('div');
        return h('div', { class: `pcard glass ${cls[i]}` }, [
          h('div', { class: 'place', text: place[i] }),
          h('div', { class: 'pname', style: `color:${data.colorFor(r)}`, text: r.name }),
          h('div', { class: 'stats', text: `${playerPoints ? r.points ?? 0 : r.kills} ${unit} · ${r.deaths} mortes · ${r.hs} hs · maior sequência ${r.best}` }),
        ]);
      }),
    );
    this.finalCount.textContent = `${data.results.length} jogadores`;
    this.finalRows.replaceChildren(
      ...data.results.map((r, i) =>
        h('tr', { class: r.id === data.myId ? 'is-me' : '' }, [
          h('td', { class: 'final-rank', text: String(i + 1) }),
          h('td', { class: 'final-player' }, [
            h('b', { style: `color:${data.colorFor(r)}`, text: r.name }),
            h('small', { text: [tdm && r.team >= 0 ? data.sides[r.team].name : '', r.bot ? 'bot' : '', r.id === data.myId ? 'você' : ''].filter(Boolean).join(' · ') }),
          ]),
          h('td', { class: 'final-kills', text: String(playerPoints ? r.points ?? 0 : r.kills) }),
          h('td', { text: String(r.deaths) }),
          h('td', { text: String(r.hs) }),
          h('td', { text: String(r.best) }),
        ]),
      ),
    );
    this.finalScroll.scrollTop = 0;
  }

  podiumCountdown(seconds: number): void {
    if (seconds === this.lastSeconds) return;
    this.lastSeconds = seconds;
    this.podiumNext.replaceChildren('próxima partida em ', h('b', { text: `${seconds}s` }), this.vote ? ` · vote no próximo mapa (1–${this.vote.options.length})` : this.nextMap ? ` · ${this.nextMap}` : '');
  }

  readyCountdown(seconds: number | null): void {
    this.readyCountdownEl.classList.toggle('hidden', seconds === null);
    if (seconds === null) return;
    const text = `${seconds}s para dar pronto ou você volta para a tela inicial`;
    if (this.readyCountdownEl.textContent !== text) this.readyCountdownEl.textContent = text;
  }

  /** Map vote panel on the podium. */
  updateVotes(counts: number[], mine: number): void {
    const v = this.vote;
    this.voteBox.classList.toggle('hidden', !v || v.options.length === 0);
    if (!v) return;
    const total = counts.reduce((a, b) => a + b, 0);
    this.voteBox.replaceChildren(
      h('div', { class: 'label', text: 'próxima partida · vote' }),
      ...v.options.map((o, i) => {
        const n = counts[i] ?? 0;
        const pct = total ? Math.round((n / total) * 100) : 0;
        return h(
          'button',
          {
            class: `vote-option${i === mine ? ' mine' : ''}`,
            type: 'button',
            'aria-pressed': String(i === mine),
            onclick: () => this.hooks.vote(i),
          },
          [
            h('span', { class: 'kbd', text: String(i + 1) }),
            h('span', { class: 'vote-text' }, [h('b', { text: getMap(o.map).name }), h('small', { text: MODE_LABEL[o.mode] })]),
            h('span', { class: 'vote-count', text: `${n}` }),
            h('i', { class: 'vote-bar', style: `width:${pct}%` }),
          ],
        );
      }),
    );
  }

  /** Small "reconnecting" panel while the client retries on its own. */
  reconnecting(text: string | null, onBack?: () => void): void {
    this.hideReturn();
    if (!text) {
      this.reconnectEl?.remove();
      this.reconnectEl = null;
      return;
    }
    if (!this.reconnectEl) {
      this.reconnectEl = h('div', { class: 'overlay' });
      this.root.append(this.reconnectEl);
    }
    this.reconnectEl.replaceChildren(
      h('div', { class: 'toast glass' }, [
        h('div', { class: 'spinner' }),
        h('h3', { text: 'reconectando…' }),
        h('p', { text }),
        onBack ? h('button', { class: 'btn', type: 'button', text: 'voltar ao lobby', onclick: onBack }) : null,
      ]),
    );
  }

  disconnected(reason: string, onBack: () => void): void {
    this.hideReturn();
    this.menu.querySelector<HTMLDialogElement>('.binding-capture[open]')?.close();
    this.root.append(
      h('div', { class: 'overlay' }, [
        h('div', { class: 'toast glass' }, [
          h('h3', { text: 'desconectado' }),
          h('p', { text: reason }),
          h('button', { class: 'btn btn-primary', type: 'button', text: 'voltar ao lobby', onclick: onBack }),
        ]),
      ]),
    );
  }
}
