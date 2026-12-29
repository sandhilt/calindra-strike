// node film/realms13.mjs <scene>...: a copy of a match recording made before the nine realms, with two realms added to every
// match description, so the current client names the sides as a current server would (probe/match-v13h-<scene>.json).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REALM_PAIRS } from '../../../../shared/src/index.ts';
import { media } from '../paths.ts';

const PAIR = REALM_PAIRS[0];
const add = value => {
  if (!value || typeof value !== 'object') return;
  if ('phase' in value && 'mode' in value) value.realms = [...PAIR];
  Object.values(value).forEach(add);
};
for (const scene of process.argv.slice(2)) {
  const rows = JSON.parse(readFileSync(join(media, 'probe', 'match-' + scene + '.json'), 'utf8'));
  rows.forEach(add);
  writeFileSync(join(media, 'probe', 'match-v13h-' + scene + '.json'), JSON.stringify(rows));
  console.log(scene, PAIR.join(','));
}
