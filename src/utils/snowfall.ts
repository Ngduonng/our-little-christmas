export type SnowflakeDepth = 'far' | 'mid' | 'near';
export type SnowflakeKind = 'dendrite' | 'star' | 'filigree' | 'mote';

export interface SnowflakeParticle {
  x: number;
  y: number;
  size: number;
  speedY: number;
  swayAmplitude: number;
  swayFreq: number;
  swayPhase: number;
  angle: number;
  spin: number;
  alpha: number;
  depth: SnowflakeDepth;
  kind: SnowflakeKind;
}

export interface SnowfallToggleState {
  enabled: boolean;
  snowfall: boolean;
  reducedMotion: boolean;
  systemReducedMotion: boolean;
}

export function shouldRenderSnowfall(state: SnowfallToggleState): boolean {
  return (
    state.enabled &&
    state.snowfall &&
    !state.reducedMotion &&
    !state.systemReducedMotion
  );
}

export function getSnowflakeCount(viewportWidth: number): number {
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) return 32;
  if (viewportWidth < 640) return 30;
  if (viewportWidth < 1024) return 44;
  return 60;
}

function pickDepth(index: number, total: number): SnowflakeDepth {
  const ratio = total > 0 ? index / total : 0;
  if (ratio < 0.42) return 'far';
  if (ratio < 0.82) return 'mid';
  return 'near';
}

function pickKind(depth: SnowflakeDepth, index: number): SnowflakeKind {
  if (depth === 'far') {
    return index % 2 === 0 ? 'mote' : 'star';
  }
  if (depth === 'mid') {
    const cycle: SnowflakeKind[] = ['dendrite', 'star', 'filigree'];
    return cycle[index % cycle.length];
  }
  return index % 2 === 0 ? 'dendrite' : 'filigree';
}

export function createSnowflake(
  width: number,
  height: number,
  index: number,
  total: number,
  rng: () => number = Math.random
): SnowflakeParticle {
  const safeWidth = Math.max(width, 320);
  const safeHeight = Math.max(height, 480);
  const depth = pickDepth(index, total);
  const kind = pickKind(depth, index);

  const depthConfig =
    depth === 'far'
      ? {
          sizeMin: 7,
          sizeSpan: 5,
          speedMin: 20,
          speedSpan: 15,
          swayMin: 6,
          swaySpan: 10,
          alphaMin: 0.52,
          alphaSpan: 0.2,
          spinMax: 0.35,
        }
      : depth === 'mid'
        ? {
            sizeMin: 13,
            sizeSpan: 7,
            speedMin: 35,
            speedSpan: 20,
            swayMin: 12,
            swaySpan: 14,
            alphaMin: 0.7,
            alphaSpan: 0.2,
            spinMax: 0.55,
          }
        : {
            sizeMin: 21,
            sizeSpan: 9,
            speedMin: 52,
            speedSpan: 24,
            swayMin: 16,
            swaySpan: 18,
            alphaMin: 0.8,
            alphaSpan: 0.16,
            spinMax: 0.72,
          };

  return {
    x: rng() * safeWidth,
    y: rng() * safeHeight,
    size: depthConfig.sizeMin + rng() * depthConfig.sizeSpan,
    speedY: depthConfig.speedMin + rng() * depthConfig.speedSpan,
    swayAmplitude: depthConfig.swayMin + rng() * depthConfig.swaySpan,
    swayFreq: 0.45 + rng() * 0.65,
    swayPhase: rng() * Math.PI * 2,
    angle: rng() * Math.PI * 2,
    spin: (rng() - 0.5) * 2 * depthConfig.spinMax,
    alpha: depthConfig.alphaMin + rng() * depthConfig.alphaSpan,
    depth,
    kind,
  };
}

export function createSnowfield(
  width: number,
  height: number,
  rng: () => number = Math.random
): SnowflakeParticle[] {
  const total = getSnowflakeCount(width);
  return Array.from({ length: total }, (_, index) =>
    createSnowflake(width, height, index, total, rng)
  );
}

export function stepSnowflake(
  flake: SnowflakeParticle,
  dtSec: number,
  windPxPerSec: number,
  elapsedSec: number,
  width: number,
  height: number,
  rng: () => number = Math.random
): void {
  const safeDt = Math.max(0, Math.min(dtSec, 0.05));
  const swayVelocity =
    Math.sin(elapsedSec * flake.swayFreq + flake.swayPhase) * flake.swayAmplitude;
  const windFactor = flake.depth === 'far' ? 0.55 : flake.depth === 'mid' ? 0.85 : 1.15;

  flake.y += flake.speedY * safeDt;
  flake.x += (swayVelocity + windPxPerSec * windFactor) * safeDt;
  flake.angle += flake.spin * safeDt;

  const margin = flake.size + 8;
  if (flake.y > height + margin) {
    flake.y = -margin;
    flake.x = rng() * Math.max(width, 1);
  }
  if (flake.x < -margin) {
    flake.x = width + margin;
  } else if (flake.x > width + margin) {
    flake.x = -margin;
  }
}
