import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSnowfield,
  getSnowflakeCount,
  shouldRenderSnowfall,
  stepSnowflake,
} from './snowfall';

function makeDeterministicRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('shouldRenderSnowfall respects global effects, snowfall, and reduced motion flags', () => {
  assert.equal(
    shouldRenderSnowfall({
      enabled: true,
      snowfall: true,
      reducedMotion: false,
      systemReducedMotion: false,
    }),
    true
  );
  assert.equal(
    shouldRenderSnowfall({
      enabled: false,
      snowfall: true,
      reducedMotion: false,
      systemReducedMotion: false,
    }),
    false
  );
  assert.equal(
    shouldRenderSnowfall({
      enabled: true,
      snowfall: false,
      reducedMotion: false,
      systemReducedMotion: false,
    }),
    false
  );
  assert.equal(
    shouldRenderSnowfall({
      enabled: true,
      snowfall: true,
      reducedMotion: true,
      systemReducedMotion: false,
    }),
    false
  );
  assert.equal(
    shouldRenderSnowfall({
      enabled: true,
      snowfall: true,
      reducedMotion: false,
      systemReducedMotion: true,
    }),
    false
  );
});

test('getSnowflakeCount scales comfortably for mobile, tablet, and desktop viewports', () => {
  assert.equal(getSnowflakeCount(390), 30);
  assert.equal(getSnowflakeCount(768), 44);
  assert.equal(getSnowflakeCount(1440), 60);
});

test('createSnowfield populates all three depth tiers and crystal variants within bounds', () => {
  const flakes = createSnowfield(1440, 900, makeDeterministicRng(7));
  assert.equal(flakes.length, 60);

  const depths = new Set(flakes.map((f) => f.depth));
  const kinds = new Set(flakes.map((f) => f.kind));
  assert.deepEqual(Array.from(depths).sort(), ['far', 'mid', 'near']);
  assert.deepEqual(Array.from(kinds).sort(), ['dendrite', 'filigree', 'mote', 'star']);

  for (const flake of flakes) {
    assert.ok(flake.x >= 0 && flake.x <= 1440);
    assert.ok(flake.y >= 0 && flake.y <= 900);
    assert.ok(flake.size >= 7 && flake.size <= 30);
    assert.ok(flake.alpha >= 0.5 && flake.alpha <= 1);
  }
});

test('stepSnowflake advances position, rotates crystals, and wraps cleanly at viewport edges', () => {
  const rng = makeDeterministicRng(99);
  const flakes = createSnowfield(800, 600, rng);
  const flake = flakes[flakes.length - 1];
  const initialY = flake.y;
  const initialAngle = flake.angle;

  stepSnowflake(flake, 0.04, 12, 1.5, 800, 600, rng);
  assert.ok(flake.y > initialY);
  assert.notEqual(flake.angle, initialAngle);

  // Force wraparound at bottom edge
  flake.y = 600 + flake.size + 12;
  stepSnowflake(flake, 0.016, 0, 2.0, 800, 600, rng);
  assert.ok(flake.y < 0);
  assert.ok(flake.x >= 0 && flake.x <= 800);

  // Force wraparound at right edge
  flake.x = 800 + flake.size + 12;
  stepSnowflake(flake, 0.016, 10, 2.1, 800, 600, rng);
  assert.ok(flake.x < 0);
});
