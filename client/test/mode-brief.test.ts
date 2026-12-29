import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAME_MODES, spawnsOnFoot } from '@calindra-strike/shared';
import { ICONS } from '../src/ui/icons.ts';
import { MODE_BRIEF_MS, MODE_BRIEFS, briefKey, keepsModeBrief } from '../src/game/mode-brief.ts';

test('every mode explains itself with an icon, a title and a short text', () => {
  for (const mode of GAME_MODES) {
    const brief = MODE_BRIEFS[mode];
    assert.ok(brief.icon in ICONS, `${mode} icon`);
    assert.ok(brief.title.length > 0, `${mode} title`);
    assert.ok(brief.text.length >= 60 && brief.text.length <= 220, `${mode} text is ${brief.text.length} characters`);
  }
});

test('a brief belongs to a live match, so warmup and the podium explain nothing and the next match explains again', () => {
  assert.equal(briefKey({ phase: 'warmup', mode: 'tdm', map: 0 }), null);
  assert.equal(briefKey({ phase: 'podium', mode: 'tdm', map: 0 }), null);
  assert.equal(briefKey({ phase: 'live', mode: 'tdm', map: 0 }), 'tdm:0');
  assert.notEqual(briefKey({ phase: 'live', mode: 'ctf', map: 0 }), briefKey({ phase: 'live', mode: 'tdm', map: 0 }));
});

test('the brief leaves a player as they land, and a spectator or a foot spawn keeps it', () => {
  assert.equal(keepsModeBrief({ spectator: false, dropping: true, onFoot: false }), true, 'read on the way down');
  assert.equal(keepsModeBrief({ spectator: false, dropping: false, onFoot: false }), false, 'gone on landing, so it never covers the fight');
  assert.equal(keepsModeBrief({ spectator: true, dropping: false, onFoot: false }), true);
  assert.equal(keepsModeBrief({ spectator: false, dropping: false, onFoot: true }), true, 'a mode with no drop has no landing to take it away');
  assert.equal(spawnsOnFoot('zumbi'), true);
  assert.equal(spawnsOnFoot('lms'), false);
  assert.ok(MODE_BRIEF_MS <= 5000, 'never longer than the drop');
});
