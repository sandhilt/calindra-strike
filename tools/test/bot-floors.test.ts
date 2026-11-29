import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../bot-floors.ts', import.meta.url));

// A mistyped count must stop the sweep with an error, not run nothing and report success.
for (const args of [['--seeds', '0'], ['--seeds', 'x'], ['--seeds', ''], ['--seeds', '1e3'], ['--seeds', '0x10'], ['--first-seed', '0'], ['--first-seed', '1.5'], ['--first-seed', 'two'], ['--first-seed', '4294967296'], ['--first-seed', '4294967295', '--seeds', '2']]) {
  test(`bot-floors rejects ${args.join(' ')} with a non-zero exit`, () => {
    const run = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 60_000 });
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /--(first-seed|seeds)/);
    assert.equal(run.stdout, '');
  });
}
