import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The play skill is loaded from two places: `.claude/skills/` for work in this repository and
 * `skills/` for the Claude Code plugin `docs/play-with-ai.md` tells players to install. They are one text.
 * Editing one and forgetting the other is how they drifted before, so this test fails on any
 * difference: copy the file you edited over the other one.
 */
const ROOT = join(import.meta.dirname, '..', '..');
const CANONICAL = join('.claude', 'skills', 'play-calindra-strike', 'SKILL.md');
const MIRROR = join('skills', 'play-calindra-strike', 'SKILL.md');

/** Where the two texts part, as a one-line report; empty when they are the same. */
function firstDifference(canonical: string, mirror: string): string {
  if (canonical === mirror) return '';
  const a = canonical.split('\n');
  const b = mirror.split('\n');
  const line = a.findIndex((text, i) => text !== b[i]);
  if (line === -1) return `${MIRROR} has ${b.length - a.length} extra line(s) after line ${a.length}`;
  return `line ${line + 1} differs:\n  ${CANONICAL}: ${a[line] ?? '(end of file)'}\n  ${MIRROR}: ${b[line] ?? '(end of file)'}`;
}

test('both copies of the play skill are the same text', () => {
  const canonical = readFileSync(join(ROOT, CANONICAL), 'utf8');
  const mirror = readFileSync(join(ROOT, MIRROR), 'utf8');
  assert.equal(
    firstDifference(canonical, mirror),
    '',
    `${MIRROR} drifted from ${CANONICAL}; copy one over the other`,
  );
});
