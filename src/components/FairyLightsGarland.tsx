import React from 'react';
import { useSeasonalEffects } from './SeasonalEffectsProvider';

const BULBS = [
  { cx: 56, cy: 20, delay: '0s', duration: '3.6s' },
  { cx: 148, cy: 28, delay: '-1.1s', duration: '4.2s' },
  { cx: 248, cy: 24, delay: '-2.3s', duration: '3.8s' },
  { cx: 352, cy: 31, delay: '-0.6s', duration: '4.5s' },
  { cx: 458, cy: 25, delay: '-1.9s', duration: '3.5s' },
  { cx: 568, cy: 32, delay: '-2.8s', duration: '4.1s' },
  { cx: 678, cy: 24, delay: '-0.9s', duration: '3.9s' },
  { cx: 786, cy: 30, delay: '-2.1s', duration: '4.4s' },
  { cx: 894, cy: 23, delay: '-1.4s', duration: '3.7s' },
  { cx: 1004, cy: 29, delay: '-0.4s', duration: '4.3s' },
  { cx: 1112, cy: 22, delay: '-2.5s', duration: '3.8s' },
  { cx: 1212, cy: 28, delay: '-1.6s', duration: '4.0s' },
];

interface FairyLightsGarlandProps {
  className?: string;
}

export const FairyLightsGarland: React.FC<FairyLightsGarlandProps> = ({
  className = '',
}) => {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none w-full overflow-hidden select-none ${className}`}
    >
      <svg
        viewBox="0 0 1280 46"
        preserveAspectRatio="xMidYMin slice"
        className="h-10 w-full sm:h-11"
        fill="none"
      >
        <defs>
          <radialGradient id="fairy-bulb-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF7DC" stopOpacity="1" />
            <stop offset="45%" stopColor="#D5B56E" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#D5B56E" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Delicate evergreen wire festoon */}
        <path
          d="M 0 10 Q 160 36, 320 22 T 640 24 T 960 22 T 1280 12"
          stroke="#173D32"
          strokeOpacity="0.24"
          strokeWidth="1.25"
          strokeLinecap="round"
        />

        {BULBS.map((bulb, idx) => (
          <g
            key={idx}
            className="fairy-bulb"
            style={{
              animationDelay: bulb.delay,
              animationDuration: bulb.duration,
            }}
          >
            {/* Soft halo */}
            <circle cx={bulb.cx} cy={bulb.cy + 4} r="12" fill="url(#fairy-bulb-glow)" />
            {/* Tiny socket */}
            <rect
              x={bulb.cx - 1.5}
              y={bulb.cy - 2}
              width="3"
              height="3.5"
              rx="1"
              fill="#173D32"
              fillOpacity="0.45"
            />
            {/* Warm filament glass */}
            <ellipse cx={bulb.cx} cy={bulb.cy + 4.5} rx="3.2" ry="4.4" fill="#F6DF9C" />
            <circle cx={bulb.cx} cy={bulb.cy + 3.5} r="1.4" fill="#FFFFFF" />
          </g>
        ))}
      </svg>
    </div>
  );
};
