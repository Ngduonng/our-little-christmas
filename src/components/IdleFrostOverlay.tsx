import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Snowflake } from 'lucide-react';
import {
  FREEZE_BUILDUP_MS,
  THAW_DURATION_MS,
  computeFrostProgress,
  generateCornerFrostDendrites,
  generateFrostSparkles,
  nextFrostPhase,
  resolveIdleFrostDelayMs,
  shouldFrostActivate,
  type FrostPhase,
} from '../utils/idleFrost';
import { useSeasonalEffects } from './SeasonalEffectsProvider';

const IDLE_RESET_EVENTS: ReadonlyArray<keyof WindowEventMap> = [
  'pointerdown',
  'mousemove',
  'keydown',
  'wheel',
  'touchstart',
  'scroll',
];

interface CornerConfig {
  id: string;
  positionClass: string;
  transform: string;
}

const CORNERS: ReadonlyArray<CornerConfig> = [
  { id: 'tl', positionClass: 'top-0 left-0', transform: 'scale(1, 1)' },
  { id: 'tr', positionClass: 'top-0 right-0', transform: 'scale(-1, 1)' },
  { id: 'bl', positionClass: 'bottom-0 left-0', transform: 'scale(1, -1)' },
  { id: 'br', positionClass: 'bottom-0 right-0', transform: 'scale(-1, -1)' },
];

export const IdleFrostOverlay: React.FC = () => {
  const { settings } = useSeasonalEffects();
  const [phase, setPhase] = useState<FrostPhase>('idle');
  const [thawOrigin, setThawOrigin] = useState<{ x: number; y: number }>({ x: 50, y: 50 });

  const overlayRef = useRef<HTMLButtonElement | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const thawTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const phaseRef = useRef<FrostPhase>('idle');

  // Batch frost crystal geometry into 3 lightweight SVG <path> layers (primary, secondary, fine tips)
  const dendritePaths = useMemo(() => {
    const segments = generateCornerFrostDendrites(320);
    const byDepth: [string[], string[], string[]] = [[], [], []];
    for (const seg of segments) {
      const idx = Math.min(2, Math.max(0, seg.depth));
      byDepth[idx].push(`M${seg.x1} ${seg.y1}L${seg.x2} ${seg.y2}`);
    }
    return [byDepth[0].join(' '), byDepth[1].join(' '), byDepth[2].join(' ')] as const;
  }, []);

  const sparkles = useMemo(() => generateFrostSparkles(), []);

  const delayMs = useMemo(
    () =>
      typeof window !== 'undefined'
        ? resolveIdleFrostDelayMs(window.location.search)
        : 30_000,
    []
  );

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const clearTimers = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (thawTimerRef.current !== null) {
      window.clearTimeout(thawTimerRef.current);
      thawTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const scheduleIdleTimer = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }

    if (!shouldFrostActivate(settings, document.hidden)) {
      return;
    }

    if (phaseRef.current !== 'idle') {
      return;
    }

    idleTimerRef.current = window.setTimeout(() => {
      idleTimerRef.current = null;
      if (!shouldFrostActivate(settings, document.hidden)) return;
      setPhase((current) => nextFrostPhase(current, 'IDLE_TIMEOUT'));
    }, delayMs);
  }, [delayMs, settings]);

  useEffect(() => {
    const canRun = shouldFrostActivate(settings, document.hidden);
    if (!canRun) {
      clearTimers();
      setPhase((current) => nextFrostPhase(current, 'DISABLE'));
      return;
    }

    if (phase === 'idle') {
      scheduleIdleTimer();
    }

    const handleActivity = () => {
      // Only reset the 30s countdown while idle. Once frosted, user must click or tap to thaw.
      if (phaseRef.current === 'idle') {
        scheduleIdleTimer();
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (idleTimerRef.current !== null) {
          window.clearTimeout(idleTimerRef.current);
          idleTimerRef.current = null;
        }
      } else if (phaseRef.current === 'idle') {
        scheduleIdleTimer();
      }
    };

    for (const evt of IDLE_RESET_EVENTS) {
      window.addEventListener(evt, handleActivity, { passive: true });
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      for (const evt of IDLE_RESET_EVENTS) {
        window.removeEventListener(evt, handleActivity);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };
  }, [clearTimers, phase, scheduleIdleTimer, settings]);

  // Smoothly animate progressive inward freeze via CSS custom property (no 60Hz setState)
  useEffect(() => {
    if (phase !== 'freezing') return;

    const buildupDuration = settings.reducedMotion ? 450 : FREEZE_BUILDUP_MS;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = computeFrostProgress(now - startTime, buildupDuration);
      const el = overlayRef.current;
      if (el) {
        el.style.setProperty('--frost-p', progress.toFixed(4));
      }

      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        setPhase((current) => nextFrostPhase(current, 'FREEZE_COMPLETE'));
      }
    };

    if (overlayRef.current) {
      overlayRef.current.style.setProperty('--frost-p', '0');
    }
    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [phase, settings.reducedMotion]);

  useEffect(() => {
    if (phase === 'frozen' && overlayRef.current) {
      overlayRef.current.style.setProperty('--frost-p', '1');
    }
  }, [phase]);

  useEffect(() => clearTimers, [clearTimers]);

  const triggerThaw = useCallback(
    (clientX?: number, clientY?: number) => {
      if (phaseRef.current !== 'freezing' && phaseRef.current !== 'frozen') return;

      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const xPct =
        typeof clientX === 'number' && clientX > 0 ? Math.min(100, Math.max(0, (clientX / vw) * 100)) : 50;
      const yPct =
        typeof clientY === 'number' && clientY > 0 ? Math.min(100, Math.max(0, (clientY / vh) * 100)) : 50;

      setThawOrigin({ x: xPct, y: yPct });
      setPhase((current) => nextFrostPhase(current, 'USER_TAP'));

      const duration = settings.reducedMotion ? 220 : THAW_DURATION_MS;
      if (thawTimerRef.current !== null) {
        window.clearTimeout(thawTimerRef.current);
      }
      thawTimerRef.current = window.setTimeout(() => {
        thawTimerRef.current = null;
        setPhase((current) => nextFrostPhase(current, 'THAW_COMPLETE'));
      }, duration);
    },
    [settings.reducedMotion]
  );

  const handleOverlayClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    triggerThaw(event.clientX, event.clientY);
  };

  const handleOverlayPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  };

  if (phase === 'idle') {
    return null;
  }

  const isThawing = phase === 'thawing';
  const isFrozen = phase === 'frozen';

  return (
    <button
      ref={overlayRef}
      type="button"
      data-testid="idle-frost-overlay"
      data-frost-state={phase}
      aria-label="Screen frosted from inactivity. Click or tap anywhere to warm up."
      onPointerDown={handleOverlayPointerDown}
      onClick={handleOverlayClick}
      style={
        {
          '--thaw-x': `${thawOrigin.x.toFixed(1)}%`,
          '--thaw-y': `${thawOrigin.y.toFixed(1)}%`,
        } as React.CSSProperties
      }
      className={`idle-frost-overlay fixed inset-0 z-[70] block h-full w-full cursor-pointer select-none overflow-hidden border-0 bg-transparent p-0 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#D5B56E] focus-visible:ring-inset ${
        isThawing ? 'is-thawing' : ''
      } ${isFrozen ? 'is-frozen' : ''} ${settings.reducedMotion ? 'is-reduced-motion' : ''}`}
    >
      {/* Layer 1: Progressive inward winter frost frame & mist */}
      <span className="idle-frost-edge-blur pointer-events-none absolute inset-0 block" aria-hidden="true" />
      <span className="idle-frost-inner-mist pointer-events-none absolute inset-0 block" aria-hidden="true" />

      {/* Layer 2: Crisp crystalline perimeter border */}
      <span className="idle-frost-rim pointer-events-none absolute inset-0 block" aria-hidden="true" />

      {/* Layer 3: Gentle diagonal ice sheen */}
      <span className="idle-frost-sheen pointer-events-none absolute inset-0 block" aria-hidden="true" />

      {/* Layer 4: Four mirrored corner dendritic ice-fern canopies (3 batched SVG paths each) */}
      {CORNERS.map((corner) => (
        <svg
          key={corner.id}
          viewBox="0 0 320 320"
          fill="none"
          aria-hidden="true"
          style={{ transform: corner.transform }}
          className={`idle-frost-corner pointer-events-none absolute h-[48vmin] max-h-[350px] min-h-[180px] w-[48vmin] max-w-[350px] min-w-[180px] ${corner.positionClass}`}
        >
          <defs>
            <radialGradient id={`frost-glow-${corner.id}`} cx="0%" cy="0%" r="94%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.86" />
              <stop offset="44%" stopColor="#C4E2F8" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#B6DCF6" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="0" cy="0" r="308" fill={`url(#frost-glow-${corner.id})`} />
          <g strokeLinecap="round">
            <path
              d={dendritePaths[0]}
              stroke="#FFFFFF"
              strokeWidth={2.5}
              strokeOpacity={0.96}
              className="idle-frost-tier idle-frost-tier-1"
            />
            <path
              d={dendritePaths[1]}
              stroke="#E2F3FE"
              strokeWidth={1.55}
              strokeOpacity={0.82}
              className="idle-frost-tier idle-frost-tier-2"
            />
            <path
              d={dendritePaths[2]}
              stroke="#CFE8FA"
              strokeWidth={1.0}
              strokeOpacity={0.68}
              className="idle-frost-tier idle-frost-tier-3"
            />
          </g>
        </svg>
      ))}

      {/* Layer 5: Subtle edge ice glints */}
      {!settings.reducedMotion ? (
        <span className="pointer-events-none absolute inset-0 block" aria-hidden="true">
          {sparkles.map((glint) => (
            <span
              key={glint.id}
              className="idle-frost-sparkle"
              style={
                {
                  left: `${glint.leftPct}%`,
                  top: `${glint.topPct}%`,
                  width: `${glint.sizePx}px`,
                  height: `${glint.sizePx}px`,
                  animationDelay: `${glint.delaySec}s`,
                  animationDuration: `${glint.durationSec}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </span>
      ) : null}

      {/* Layer 6: Expanding warm thaw wave centered on user's tap/click point */}
      {isThawing ? (
        <span className="idle-frost-thaw-wave pointer-events-none absolute inset-0 block" aria-hidden="true" />
      ) : null}

      {/* Layer 7: Quiet frosted glass prompt near bottom edge */}
      <span
        className={`idle-frost-prompt pointer-events-none fixed bottom-7 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-white/90 bg-[#FCF8EF]/94 px-5 py-2.5 text-center shadow-[0_10px_28px_-12px_rgba(23,61,50,0.34)] transition-all duration-500 ${
          isFrozen ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
        }`}
      >
        <Snowflake className="h-4 w-4 shrink-0 text-[#4B7FA0]" aria-hidden="true" />
        <span className="font-sans-body whitespace-nowrap text-xs font-medium tracking-[0.02em] text-[#173D32] sm:text-sm">
          Tap or click anywhere to warm the window
        </span>
      </span>
    </button>
  );
};
