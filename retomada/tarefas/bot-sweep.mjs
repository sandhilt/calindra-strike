// node retomada/tarefas/bot-sweep.mjs <out dir> <first seed> <seeds> <jobs> <variant>... : whole rounds of the Base Militar per rule set, in parallel.
// A variant is name:CONST=value,CONST=value (see tune.mjs); "base:" is the game as it is. Every variant plays the same seeds.
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
const [out, first, seeds, jobs, ...variants] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const queue = [];
for (let i = 0; i < Number(seeds); i++) for (const v of variants) queue.push({ seed: Number(first) + i, name: v.slice(0, v.indexOf(':')), tune: v.slice(v.indexOf(':') + 1) });
const here = import.meta.dirname;
const play = ({ seed, name, tune }) => new Promise((done) => {
  let text = '';
  const child = spawn(process.execPath, ['--import', here + '/tune.mjs', here + '/bot-rounds.mjs', String(seed), 'base'], { env: { ...process.env, TUNE: tune, JSONL: '1', ROUNDS: process.env.ROUNDS ?? '3' } });
  child.stdout.on('data', (d) => { text += d; });
  child.stderr.on('data', (d) => { text += d; });
  child.on('close', (code) => {
    const rounds = text.split('\n').filter((l) => l.startsWith('JSON ')).map((l) => ({ variant: name, ...JSON.parse(l.slice(5)) }));
    for (const r of rounds) appendFileSync(out + '/rounds.jsonl', JSON.stringify(r) + '\n');
    if (code !== 0 || text.includes('unfinished') || rounds.length === 0) appendFileSync(out + '/problems.txt', name + ' seed ' + seed + ' exit ' + code + ' rounds ' + rounds.length + '\n' + text.slice(-1500) + '\n');
    done();
  });
});
await Promise.all(Array.from({ length: Number(jobs) }, async () => { while (queue.length) await play(queue.shift()); }));
console.log('done');
