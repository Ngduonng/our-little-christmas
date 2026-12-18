export type FrostPhase = 'idle' | 'freezing' | 'frozen' | 'thawing';

export type FrostEvent =
  | 'IDLE_TIMEOUT'
  | 'FREEZE_COMPLETE'
  | 'USER_TAP'
  | 'THAW_COMPLETE'
  | 'DISABLE';

export const DEFAULT_IDLE_FROST_MS = 30_000;
export const FREEZE_BUILDUP_MS = 3_600;
export const THAW_DURATION_MS = 680;

const MIN_OVERRIDE_DELAY_MS = 500;
const MAX_OVERRIDE_DELAY_MS = 300_000;

export function resolveIdleFrostDelayMs(search: string = ''): number {
  if (!search) return DEFAULT_IDLE_FROST_MS;
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('frostDelay');
    if (!raw) return DEFAULT_IDLE_FROST_MS;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return DEFAULT_IDLE_FROST_MS;
    return Math.min(MAX_OVERRIDE_DELAY_MS, Math.max(MIN_OVERRIDE_DELAY_MS, Math.round(parsed)));
  } catch {
    return DEFAULT_IDLE_FROST_MS;
  }
}

export function shouldFrostActivate(
  settings: { enabled: boolean; idleFrost: boolean },
  isPageHidden: boolean
): boolean {
  return Boolean(settings.enabled && settings.idleFrost && !isPageHidden);
}

export function nextFrostPhase(phase: FrostPhase, event: FrostEvent): FrostPhase {
  if (event === 'DISABLE') {
    return 'idle';
  }

  switch (phase) {
    case 'idle':
      if (event === 'IDLE_TIMEOUT') return 'freezing';
      return 'idle';
    case 'freezing':
      if (event === 'FREEZE_COMPLETE') return 'frozen';
      if (event === 'USER_TAP') return 'thawing';
      return 'freezing';
    case 'frozen':
      if (event === 'USER_TAP') return 'thawing';
      return 'frozen';
    case 'thawing':
      if (event === 'THAW_COMPLETE') return 'idle';
      return 'thawing';
  }
}

export function computeFrostProgress(
  elapsedMs: number,
  durationMs: number = FREEZE_BUILDUP_MS
): number {
  if (durationMs <= 0) return 1;
  const clamped = Math.min(1, Math.max(0, elapsedMs / durationMs));
  // Smooth ease-out cubic so frost creeps in gracefully from edges toward center
  return 1 - Math.pow(1 - clamped, 3);
}

export interface CrystalSegment {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  depth: number;
  delayRatio: number;
}

/**
 * Generates a deterministic dendritic ice-fern spray anchored at (0, 0) growing
 * into the positive quadrant (0..size, 0..size). Mirrored across all 4 screen corners.
 */
export function generateCornerFrostDendrites(size: number = 320): CrystalSegment[] {
  const segments: CrystalSegment[] = [];
  let counter = 0;

  const growBranch = (
    x: number,
    y: number,
    angleRad: number,
    length: number,
    depth: number,
    maxDepth: number,
    baseDelay: number
  ) => {
    const x2 = x + Math.cos(angleRad) * length;
    const y2 = y + Math.sin(angleRad) * length;
    segments.push({
      id: `seg-${counter++}`,
      x1: Number(x.toFixed(1)),
      y1: Number(y.toFixed(1)),
      x2: Number(x2.toFixed(1)),
      y2: Number(y2.toFixed(1)),
      depth,
      delayRatio: Number(Math.min(0.85, baseDelay).toFixed(3)),
    });

    if (depth >= maxDepth || length < 10) return;

    // 2 mid-stem crystalline feathers + tip continuation
    const mid1X = x + Math.cos(angleRad) * (length * 0.48);
    const mid1Y = y + Math.sin(angleRad) * (length * 0.48);
    const mid2X = x + Math.cos(angleRad) * (length * 0.78);
    const mid2Y = y + Math.sin(angleRad) * (length * 0.78);

    const spread = 0.56 - depth * 0.06;
    const nextDelay = baseDelay + 0.14;

    growBranch(mid1X, mid1Y, angleRad - spread, length * 0.52, depth + 1, maxDepth, nextDelay);
    growBranch(mid1X, mid1Y, angleRad + spread, length * 0.52, depth + 1, maxDepth, nextDelay + 0.04);
    growBranch(mid2X, mid2Y, angleRad - spread * 0.85, length * 0.4, depth + 1, maxDepth, nextDelay + 0.08);
    growBranch(mid2X, mid2Y, angleRad + spread * 0.85, length * 0.4, depth + 1, maxDepth, nextDelay + 0.1);

    if (depth < maxDepth - 1) {
      growBranch(x2, y2, angleRad + (depth % 2 === 0 ? 0.08 : -0.08), length * 0.58, depth + 1, maxDepth, nextDelay + 0.06);
    }
  };

  // Five primary frost needles radiating organically from the corner
  const mainRays: Array<{ angleDeg: number; lenRatio: number; delay: number }> = [
    { angleDeg: 10, lenRatio: 0.78, delay: 0.02 },
    { angleDeg: 27, lenRatio: 0.68, delay: 0.08 },
    { angleDeg: 45, lenRatio: 0.86, delay: 0.0 },
    { angleDeg: 64, lenRatio: 0.66, delay: 0.1 },
    { angleDeg: 81, lenRatio: 0.76, delay: 0.04 },
  ];

  for (const ray of mainRays) {
    growBranch(
      -4,
      -4,
      (ray.angleDeg * Math.PI) / 180,
      size * ray.lenRatio * 0.56,
      0,
      2,
      ray.delay
    );
  }

  return segments;
}

export interface FrostSparkle {
  id: string;
  leftPct: number;
  topPct: number;
  sizePx: number;
  delaySec: number;
  durationSec: number;
}

/**
 * Deterministic perimeter frost glints concentrated near viewport edges.
 */
export function generateFrostSparkles(): FrostSparkle[] {
  const coords: Array<[number, number, number, number, number]> = [
    [6, 8, 5, 0.2, 3.4],
    [16, 4, 4, 1.1, 4.1],
    [29, 7, 3, 0.7, 3.6],
    [48, 3, 4, 1.8, 4.3],
    [71, 6, 5, 0.4, 3.8],
    [88, 5, 4, 1.5, 3.5],
    [94, 14, 5, 0.9, 4.0],
    [4, 28, 4, 1.3, 3.9],
    [96, 36, 4, 0.5, 4.2],
    [5, 62, 5, 1.7, 3.7],
    [95, 68, 4, 0.3, 3.6],
    [8, 86, 5, 1.0, 4.4],
    [22, 93, 4, 0.6, 3.8],
    [52, 95, 3, 1.4, 4.1],
    [78, 92, 5, 0.8, 3.5],
    [92, 88, 5, 1.9, 3.9],
  ];

  return coords.map(([leftPct, topPct, sizePx, delaySec, durationSec], idx) => ({
    id: `glint-${idx}`,
    leftPct,
    topPct,
    sizePx,
    delaySec,
    durationSec,
  }));
}
