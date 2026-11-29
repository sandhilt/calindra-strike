import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createReconnectPolicy, parseBotReconnect, reconnectDelayMs, RECONNECT_BASE_MS, RECONNECT_CAP_MS, type Verdict } from '../bot-reconnect.ts';

function stopReason(verdict: Verdict): string {
  assert.equal(verdict.retry, false);
  return verdict.retry ? '' : verdict.reason;
}

describe('parseBotReconnect', () => {
  it('is on when the variable is unset or empty', () => {
    assert.equal(parseBotReconnect(undefined), true);
    assert.equal(parseBotReconnect(''), true);
    assert.equal(parseBotReconnect('   '), true);
  });

  it('reads 0, false, 1 and true, ignoring case and spaces', () => {
    assert.equal(parseBotReconnect('0'), false);
    assert.equal(parseBotReconnect(' FALSE '), false);
    assert.equal(parseBotReconnect('1'), true);
    assert.equal(parseBotReconnect('True'), true);
  });

  it('rejects anything else, naming the variable', () => {
    assert.throws(() => parseBotReconnect('yes'), /Invalid BOT_RECONNECT: yes \(use 1 or 0\)/);
    assert.throws(() => parseBotReconnect('off'), /Invalid BOT_RECONNECT/);
  });
});

describe('reconnectDelayMs', () => {
  it('doubles from the base delay and stops at the cap', () => {
    assert.equal(RECONNECT_BASE_MS, 1000);
    assert.equal(RECONNECT_CAP_MS, 5000);
    assert.deepEqual([0, 1, 2, 3, 4, 5, 500].map(reconnectDelayMs), [1000, 2000, 4000, 5000, 5000, 5000, 5000]);
  });
});

describe('createReconnectPolicy', () => {
  it('retries a dropped connection after the base delay', () => {
    const policy = createReconnectPolicy(true);
    assert.partialDeepStrictEqual(policy.closed(undefined), { retry: true, delayMs: 1000 });
  });

  it('backs off while the server stays down', () => {
    const policy = createReconnectPolicy(true);
    assert.partialDeepStrictEqual(policy.closed(undefined), { retry: true, delayMs: 1000 });
    assert.partialDeepStrictEqual(policy.closed(undefined), { retry: true, delayMs: 2000 });
    assert.partialDeepStrictEqual(policy.closed(undefined), { retry: true, delayMs: 4000 });
    assert.partialDeepStrictEqual(policy.closed(undefined), { retry: true, delayMs: 5000 });
  });

  it('starts the count again after a welcome', () => {
    const policy = createReconnectPolicy(true);
    policy.closed(undefined);
    policy.closed(undefined);
    policy.welcomed();
    assert.partialDeepStrictEqual(policy.closed(undefined), { retry: true, delayMs: 1000 });
  });

  it('stops a bot whose protocol version the server no longer accepts', () => {
    assert.match(stopReason(createReconnectPolicy(true).closed('version')), /restart the bots/);
  });

  it('stops a bot the server wants a join code from', () => {
    assert.equal(createReconnectPolicy(true).closed('code').retry, false);
  });

  it('keeps retrying when the server is full, the transient reject', () => {
    assert.partialDeepStrictEqual(createReconnectPolicy(true).closed('full'), { retry: true });
  });

  it('keeps retrying an unknown reject code', () => {
    assert.partialDeepStrictEqual(createReconnectPolicy(true).closed('something-new'), { retry: true });
  });

  it('never retries when disabled, even for a transient drop', () => {
    assert.match(stopReason(createReconnectPolicy(false).closed(undefined)), /BOT_RECONNECT=false/);
  });
});
