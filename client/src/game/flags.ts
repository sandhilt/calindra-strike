import { type FlagAction, type TeamIdentity } from '@calindra-strike/shared';

export type FlagView = { team: number; x: number; y: number; z: number } & (
  | { state: 'home' }
  | { state: 'carried'; carrier: number }
  | { state: 'dropped'; returnAt: number }
);

export function flagViews(rows: readonly number[][]): FlagView[] {
  return rows.map(([state, carrier, x, y, z, returnAt], team) => {
    const at = { team, x, y, z };
    if (state === 1) return { ...at, state: 'carried', carrier };
    if (state === 2) return { ...at, state: 'dropped', returnAt };
    return { ...at, state: 'home' };
  });
}

export function flagStatus(flag: FlagView, now: number, name: (id: number) => string): string {
  if (flag.state === 'home') return 'na base';
  if (flag.state === 'carried') return `com ${name(flag.carrier)}`;
  return `no chão · ${Math.max(0, Math.ceil((flag.returnAt - now) / 1000))} s`;
}

/** The local player as the backpack indicator sees them: no team means spectator or before a team. */
export interface FlagViewer {
  team: number;
  id: number;
  alive: boolean;
}

/**
 * The persistent CTF warnings for the viewer: (a) carrying the enemy backpack, (b) their own backpack stolen,
 * (c) their own backpack dropped away from base. (a) ends with death, (b) and (c) end when it returns or is captured.
 */
export type FlagAlertKind = 'carrying' | 'stolen' | 'away';
export interface FlagAlert {
  kind: FlagAlertKind;
  title: string;
  detail: string;
}

export function flagAlerts(flags: readonly FlagView[], viewer: FlagViewer | null, now: number, name: (id: number) => string | undefined, delivery?: string): FlagAlert[] {
  if (!viewer) return [];
  const alerts: FlagAlert[] = [];
  const carrying = flags.some(flag => flag.team !== viewer.team && flag.state === 'carried' && flag.carrier === viewer.id);
  if (viewer.alive && carrying) alerts.push({ kind: 'carrying', title: 'Você está com a mochila', detail: delivery ? `entregue em ${delivery}` : 'leve-a ao ponto de entrega' });
  const own = flags.find(flag => flag.team === viewer.team);
  if (own?.state === 'carried') {
    const thief = name(own.carrier);
    alerts.push({ kind: 'stolen', title: 'Sua mochila foi roubada', detail: thief ? `com ${thief}` : 'com um inimigo' });
  }
  if (own?.state === 'dropped') {
    const seconds = Math.max(0, Math.ceil((own.returnAt - now) / 1000));
    alerts.push({ kind: 'away', title: 'Sua mochila está no chão', detail: `volta sozinha em ${seconds} s` });
  }
  return alerts;
}

export function flagMessage(what: FlagAction, team: TeamIdentity, by: number, name: string): string {
  const target = `mochila ${team.of}`;
  if (by < 0) return `${target} voltou sozinha`;
  const verbs = { take: 'roubou', drop: 'derrubou', return: 'devolveu', capture: 'capturou' };
  return `${name} ${verbs[what]} a ${target}!`;
}
