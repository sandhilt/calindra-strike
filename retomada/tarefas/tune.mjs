// node --import ./retomada/tarefas/tune.mjs ... : experiments only. TUNE="ZOMBIE_HEALTH=1000,ZOMBIE_RESPAWN_TICKS=1800" replaces those
// values of shared/src/constants.ts as it loads, so a balance run never edits the game.
import { registerHooks } from 'node:module';
const tune = (process.env.TUNE ?? '').split(',').filter(Boolean).map((pair) => pair.split('='));
registerHooks({
  load(url, context, nextLoad) {
    const loaded = nextLoad(url, context);
    if (!tune.length || !url.endsWith('/shared/src/constants.ts')) return loaded;
    let source = String(loaded.source instanceof Uint8Array ? new TextDecoder().decode(loaded.source) : loaded.source);
    for (const [name, value] of tune) {
      const line = new RegExp('export const ' + name + ' = [^;]+;');
      if (!line.test(source) || !Number.isFinite(Number(value))) throw new Error('cannot tune ' + name + '=' + value);
      source = source.replace(line, 'export const ' + name + ' = ' + Number(value) + ';');
    }
    return { ...loaded, source };
  },
});
