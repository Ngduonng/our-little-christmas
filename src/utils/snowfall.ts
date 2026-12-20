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
}

export interface SnowfallMotionProfile {
  countScale: number;
  speedScale: number;
  swayScale: number;
  spinScale: number;
}

export function shouldRenderSnowfall(state: SnowfallToggleState): boolean {
  return state.enabled && state.snowfall;
}

export function getSnowfallMotionProfile(calm: boolean): SnowfallMotionProfile {
  if (calm) {
    return {
      countScale: 0.65,
      speedScale: 0.48,
      swayScale: 0.38,
      spinScale: 0.25,
    };
  }
  return {
    countScale: 1,
    speedScale: 1,
    swayScale: 1,
    spinScale: 1,
  };
}

export function getSnowflakeCount(viewportWidth: number, countScale = 1): number {
  const safeScale = Number.isFinite(countScale) && countScale > 0 ? countScale : 1;
  let base = 60;
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    base = 32;
  } else if (viewportWidth < 640) {
    base = 30;
  } else if (viewportWidth < 1024) {
    base = 44;
  }
  return Math.max(12, Math.round(base * safeScale));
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
          alphaMin: 0.55,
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
            alphaMin: 0.72,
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
            alphaMin: 0.82,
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
  rng: () => number = Math.random,
  countScale = 1
): SnowflakeParticle[] {
  const total = getSnowflakeCount(width, countScale);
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
  rng: () => number = Math.random,
  motion: SnowfallMotionProfile = { countScale: 1, speedScale: 1, swayScale: 1, spinScale: 1 }
): void {
  const safeDt = Math.max(0, Math.min(dtSec, 0.05));
  const swayVelocity =
    Math.sin(elapsedSec * flake.swayFreq + flake.swayPhase) *
    flake.swayAmplitude *
    motion.swayScale;
  const windFactor = flake.depth === 'far' ? 0.55 : flake.depth === 'mid' ? 0.85 : 1.15;

  flake.y += flake.speedY * motion.speedScale * safeDt;
  flake.x += (swayVelocity + windPxPerSec * windFactor * motion.swayScale) * safeDt;
  flake.angle += flake.spin * motion.spinScale * safeDt;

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
