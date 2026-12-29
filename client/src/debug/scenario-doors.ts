import { barrierOpening, restingBarrier, type BarrierDef, type BarrierState } from '@calindra-strike/shared';

/** The **portas** row: every door, shutter and grille of a map at once. `dark` is their rest without power. */
export type DoorsChoice = 'rest' | 'open' | 'shut' | 'dark';

export const DOORS_CHOICES: readonly { readonly v: DoorsChoice; readonly label: string }[] = [
  { v: 'rest', label: 'repouso' },
  { v: 'open', label: 'abertas' },
  { v: 'shut', label: 'fechadas' },
  { v: 'dark', label: 'sem energia' },
];

export const parseDoors = (tag: string | null): DoorsChoice | null => DOORS_CHOICES.find((c) => c.v === tag)?.v ?? null;

/** The state each barrier heads for under a choice, travelling from where it is now, or already there without `now`. */
export function explorerDoors(defs: readonly BarrierDef[], choice: DoorsChoice, tick: number, now?: readonly BarrierState[]): BarrierState[] {
  return defs.map((def, i) => {
    const rest = restingBarrier(def);
    const open = choice === 'open' || (choice !== 'shut' && rest.open);
    return { ...rest, open, since: tick, from: now ? barrierOpening(def, now[i], tick) : Number(open) };
  });
}
