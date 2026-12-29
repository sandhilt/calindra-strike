import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_OUTFIT, OUTFITS } from '../../shared/src/index.ts';
import { toolDefinitions } from '../mcp/tools.ts';
import type { GameSession } from '../mcp/session.ts';

function joinTool() {
  const tool = toolDefinitions.find((t) => t.name === 'join');
  if (!tool) throw new Error('no join tool');
  return tool;
}

/** The arguments the join tool hands to the session. */
function handedTo(args: Record<string, unknown>): { outfit: number } {
  let seen: { outfit: number } | undefined;
  const session = { join: (a: { outfit: number }) => { seen = a; return Promise.resolve({}); } } as unknown as GameSession;
  joinTool().run(session, args, 'code');
  if (!seen) throw new Error('join was not called');
  return seen;
}

test('the join tool lists every outfit key and defaults to none', () => {
  assert.deepEqual(joinTool().properties.outfit, { type: 'string', enum: OUTFITS.map(({ key }) => key) });
  assert.equal(handedTo({}).outfit, NO_OUTFIT);
});

test('the join tool sends an outfit as its index in the table', () => {
  assert.equal(handedTo({ outfit: 'frog' }).outfit, OUTFITS.findIndex(({ key }) => key === 'frog'));
  for (const [i, outfit] of ['fire-giant', 'light-elf', 'freya', 'nidhogg',
    'browser-orb', 'fire-fox', 'pointer', 'code-critter', 'codex-scribe', 'open-terminal', 'llama', 'channels', 'meetings', 'whale'].entries()) {
    assert.equal(handedTo({ outfit }).outfit, 15 + i);
  }
  assert.equal(handedTo({ outfit: 'none' }).outfit, NO_OUTFIT);
});

test('the join tool refuses an unknown outfit key', () => {
  assert.throws(() => handedTo({ outfit: 'dragon' }), /Invalid outfit/);
});
