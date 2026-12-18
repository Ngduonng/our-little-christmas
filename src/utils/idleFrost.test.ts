import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_IDLE_FROST_MS,
  FREEZE_BUILDUP_MS,
  computeFrostProgress,
  generateCornerFrostDendrites,
  generateFrostSparkles,
  nextFrostPhase,
  resolveIdleFrostDelayMs,
  shouldFrostActivate,
} from './idleFrost';

test('idle frost delay defaults to 30 seconds and safely clamps query overrides', () => {
  assert.equal(resolveIdleFrostDelayMs(''), DEFAULT_IDLE_FROST_MS);
  assert.equal(resolveIdleFrostDelayMs('?foo=bar'), 30_000);
  assert.equal(resolveIdleFrostDelayMs('?frostDelay=notanumber'), 30_000);
  assert.equal(resolveIdleFrostDelayMs('?frostDelay=1500'), 1500);
  assert.equal(resolveIdleFrostDelayMs('?frostDelay=10'), 500);
  assert.equal(resolveIdleFrostDelayMs('?frostDelay=9999999'), 300_000);
});

test('idle frost activation respects global effects toggle, idleFrost toggle, and page visibility', () => {
  assert.equal(shouldFrostActivate({ enabled: true, idleFrost: true }, false), true);
  assert.equal(shouldFrostActivate({ enabled: false, idleFrost: true }, false), false);
  assert.equal(shouldFrostActivate({ enabled: true, idleFrost: false }, false), false);
  assert.equal(shouldFrostActivate({ enabled: true, idleFrost: true }, true), false);
});

test('frost state machine transitions cleanly across idle, freezing, frozen, and thawing', () => {
  assert.equal(nextFrostPhase('idle', 'IDLE_TIMEOUT'), 'freezing');
  assert.equal(nextFrostPhase('idle', 'USER_TAP'), 'idle');

  assert.equal(nextFrostPhase('freezing', 'FREEZE_COMPLETE'), 'frozen');
  assert.equal(nextFrostPhase('freezing', 'USER_TAP'), 'thawing');

  assert.equal(nextFrostPhase('frozen', 'IDLE_TIMEOUT'), 'frozen');
  assert.equal(nextFrostPhase('frozen', 'USER_TAP'), 'thawing');

  assert.equal(nextFrostPhase('thawing', 'THAW_COMPLETE'), 'idle');
  assert.equal(nextFrostPhase('thawing', 'USER_TAP'), 'thawing');

  assert.equal(nextFrostPhase('frozen', 'DISABLE'), 'idle');
  assert.equal(nextFrostPhase('freezing', 'DISABLE'), 'idle');
});

test('computeFrostProgress eases smoothly from 0 to 1 and clamps out-of-range inputs', () => {
  assert.equal(computeFrostProgress(-100, FREEZE_BUILDUP_MS), 0);
  assert.equal(computeFrostProgress(0, FREEZE_BUILDUP_MS), 0);
  const midpoint = computeFrostProgress(FREEZE_BUILDUP_MS / 2, FREEZE_BUILDUP_MS);
  assert.ok(midpoint > 0.5 && midpoint < 1);
  assert.equal(computeFrostProgress(FREEZE_BUILDUP_MS, FREEZE_BUILDUP_MS), 1);
  assert.equal(computeFrostProgress(FREEZE_BUILDUP_MS * 2, FREEZE_BUILDUP_MS), 1);
});

test('procedural corner frost dendrites and perimeter sparkles are deterministic and non-empty', () => {
  const first = generateCornerFrostDendrites(320);
  const second = generateCornerFrostDendrites(320);
  assert.ok(first.length > 30);
  assert.deepEqual(first, second);
  assert.ok(first.every((seg) => seg.delayRatio >= 0 && seg.delayRatio <= 0.85));

  const sparkles = generateFrostSparkles();
  assert.ok(sparkles.length >= 12);
  assert.ok(sparkles.every((s) => s.leftPct >= 0 && s.leftPct <= 100 && s.topPct >= 0 && s.topPct <= 100));
});
