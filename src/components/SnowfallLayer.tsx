import React, { useEffect, useRef } from 'react';
import {
  createSnowfield,
  getSnowfallMotionProfile,
  shouldRenderSnowfall,
  stepSnowflake,
  type SnowflakeKind,
  type SnowflakeParticle,
} from '../utils/snowfall';
import { useSeasonalEffects } from './SeasonalEffectsProvider';

type SpriteMap = Record<SnowflakeKind, HTMLCanvasElement>;

const SPRITE_SIZE = 72;

function drawCrystalBranches(
  ctx: CanvasRenderingContext2D,
  kind: SnowflakeKind,
  radius: number
): void {
  const arms = 6;

  if (kind === 'mote') {
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    grad.addColorStop(0.5, 'rgba(232, 244, 252, 0.85)');
    grad.addColorStop(0.78, 'rgba(136, 174, 202, 0.34)');
    grad.addColorStop(1, 'rgba(136, 174, 202, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const traceShape = () => {
    ctx.beginPath();
    for (let i = 0; i < arms; i += 1) {
      const theta = (Math.PI * 2 * i) / arms;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      // Main radial spine
      ctx.moveTo(0, 0);
      ctx.lineTo(cos * radius, sin * radius);

      if (kind === 'dendrite') {
        // Two symmetrical pairs of crystalline V-barbs along each arm
        const tiers = [
          { dist: 0.42, len: 0.34, spread: 0.62 },
          { dist: 0.72, len: 0.25, spread: 0.58 },
        ];
        for (const tier of tiers) {
          const bx = cos * radius * tier.dist;
          const by = sin * radius * tier.dist;
          const leftAngle = theta - tier.spread;
          const rightAngle = theta + tier.spread;
          ctx.moveTo(bx, by);
          ctx.lineTo(
            bx + Math.cos(leftAngle) * radius * tier.len,
            by + Math.sin(leftAngle) * radius * tier.len
          );
          ctx.moveTo(bx, by);
          ctx.lineTo(
            bx + Math.cos(rightAngle) * radius * tier.len,
            by + Math.sin(rightAngle) * radius * tier.len
          );
        }
      } else if (kind === 'star') {
        const bx = cos * radius * 0.56;
        const by = sin * radius * 0.56;
        const branchLen = radius * 0.26;
        ctx.moveTo(bx, by);
        ctx.lineTo(
          bx + Math.cos(theta - 0.68) * branchLen,
          by + Math.sin(theta - 0.68) * branchLen
        );
        ctx.moveTo(bx, by);
        ctx.lineTo(
          bx + Math.cos(theta + 0.68) * branchLen,
          by + Math.sin(theta + 0.68) * branchLen
        );
      } else if (kind === 'filigree') {
        // Delicate forked crystal tips + inner hexagonal lace ring
        const innerDist = radius * 0.36;
        const nextTheta = (Math.PI * 2 * (i + 1)) / arms;
        ctx.moveTo(cos * innerDist, sin * innerDist);
        ctx.lineTo(Math.cos(nextTheta) * innerDist, Math.sin(nextTheta) * innerDist);

        const bx = cos * radius * 0.66;
        const by = sin * radius * 0.66;
        const forkLen = radius * 0.28;
        ctx.moveTo(bx, by);
        ctx.lineTo(
          bx + Math.cos(theta - 0.55) * forkLen,
          by + Math.sin(theta - 0.55) * forkLen
        );
        ctx.moveTo(bx, by);
        ctx.lineTo(
          bx + Math.cos(theta + 0.55) * forkLen,
          by + Math.sin(theta + 0.55) * forkLen
        );
      }
    }
  };

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pass 1: Cool glacier-blue outer rim & soft winter shadow so crystals stay crisp on warm cream/white paper
  ctx.save();
  ctx.shadowColor = 'rgba(58, 102, 138, 0.42)';
  ctx.shadowBlur = 5;
  ctx.strokeStyle = 'rgba(110, 156, 190, 0.72)';
  ctx.lineWidth = kind === 'star' ? 4.4 : 4.0;
  traceShape();
  ctx.stroke();
  ctx.restore();

  // Pass 2: Bright snow-white crystalline core
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
  ctx.lineWidth = kind === 'star' ? 2.2 : 2.0;
  traceShape();
  ctx.stroke();

  // Tiny jewel highlight in the center
  ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
  ctx.beginPath();
  ctx.arc(0, 0, kind === 'filigree' ? 2.8 : 2.2, 0, Math.PI * 2);
  ctx.fill();
}

function buildCrystalSprites(): SpriteMap {
  const kinds: SnowflakeKind[] = ['dendrite', 'star', 'filigree', 'mote'];
  const sprites = {} as SpriteMap;

  for (const kind of kinds) {
    const offscreen = document.createElement('canvas');
    offscreen.width = SPRITE_SIZE;
    offscreen.height = SPRITE_SIZE;
    const ctx = offscreen.getContext('2d');
    if (ctx) {
      ctx.translate(SPRITE_SIZE / 2, SPRITE_SIZE / 2);
      drawCrystalBranches(ctx, kind, SPRITE_SIZE * 0.36);
    }
    sprites[kind] = offscreen;
  }

  return sprites;
}

export const SnowfallLayer: React.FC = () => {
  const { settings } = useSeasonalEffects();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const active = shouldRenderSnowfall({
    enabled: settings.enabled,
    snowfall: settings.snowfall,
  });
  const calmMode = settings.reducedMotion;

  useEffect(() => {
    if (!active) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !ctx) return;

    const motionProfile = getSnowfallMotionProfile(calmMode);
    const sprites = buildCrystalSprites();
    let width = 0;
    let height = 0;
    let frame = 0;
    let lastTime = 0;
    let elapsedSec = 0;
    let flakes: SnowflakeParticle[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      flakes = createSnowfield(width, height, Math.random, motionProfile.countScale);
    };

    const draw = (now: number) => {
      frame = 0;
      if (document.hidden) return;

      const dtSec = lastTime > 0 ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
      lastTime = now;
      elapsedSec += dtSec;

      // Gentle rhythmic winter breeze
      const wind = Math.sin(elapsedSec * 0.28) * 14 + Math.cos(elapsedSec * 0.13) * 6;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i += 1) {
        const flake = flakes[i];
        stepSnowflake(flake, dtSec, wind, elapsedSec, width, height, Math.random, motionProfile);

        const sprite = sprites[flake.kind];
        const drawSize = flake.size * 1.35;
        const half = drawSize / 2;

        ctx.save();
        ctx.globalAlpha = flake.alpha;
        ctx.translate(flake.x, flake.y);
        if (flake.kind !== 'mote') {
          ctx.rotate(flake.angle);
        }
        ctx.drawImage(sprite, -half, -half, drawSize, drawSize);
        ctx.restore();
      }

      frame = requestAnimationFrame(draw);
    };

    const start = () => {
      if (!document.hidden && !frame) {
        lastTime = performance.now();
        frame = requestAnimationFrame(draw);
      }
    };

    const stop = () => {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        start();
      }
    };

    resize();
    start();

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('focus', start);
    window.addEventListener('pageshow', start);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stop();
      window.removeEventListener('resize', resize);
      window.removeEventListener('focus', start);
      window.removeEventListener('pageshow', start);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [active, calmMode]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      data-testid="snowfall-canvas"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[45] select-none"
    />
  );
};
