import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAME_MODES } from '@calindra-strike/shared';
import { ICONS } from '../src/ui/icons.ts';
import { MODE_BRIEFS, briefKey } from '../src/game/mode-brief.ts';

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
