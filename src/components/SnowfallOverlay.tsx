import React from 'react';

interface Flake {
  id: number;
  left: string;
  size: number;
  duration: string;
  delay: string;
  opacity: number;
  sway: string;
}

const FLAKES: Flake[] = [
  { id: 1, left: '4%', size: 4, duration: '17s', delay: '-2s', opacity: 0.45, sway: '18px' },
  { id: 2, left: '11%', size: 6, duration: '22s', delay: '-11s', opacity: 0.35, sway: '-14px' },
  { id: 3, left: '19%', size: 3, duration: '15s', delay: '-6s', opacity: 0.5, sway: '22px' },
  { id: 4, left: '27%', size: 5, duration: '24s', delay: '-15s', opacity: 0.3, sway: '-20px' },
  { id: 5, left: '34%', size: 4, duration: '19s', delay: '-4s', opacity: 0.42, sway: '14px' },
  { id: 6, left: '42%', size: 6, duration: '26s', delay: '-18s', opacity: 0.28, sway: '-16px' },
  { id: 7, left: '51%', size: 3, duration: '16s', delay: '-9s', opacity: 0.48, sway: '20px' },
  { id: 8, left: '59%', size: 5, duration: '21s', delay: '-3s', opacity: 0.35, sway: '-12px' },
  { id: 9, left: '67%', size: 4, duration: '18s', delay: '-13s', opacity: 0.44, sway: '16px' },
  { id: 10, left: '75%', size: 6, duration: '25s', delay: '-7s', opacity: 0.32, sway: '-22px' },
  { id: 11, left: '83%', size: 3, duration: '14s', delay: '-10s', opacity: 0.5, sway: '12px' },
  { id: 12, left: '91%', size: 5, duration: '23s', delay: '-16s', opacity: 0.36, sway: '-18px' },
  { id: 13, left: '15%', size: 4, duration: '20s', delay: '-19s', opacity: 0.38, sway: '15px' },
  { id: 14, left: '48%', size: 4, duration: '22s', delay: '-5s', opacity: 0.36, sway: '-15px' },
  { id: 15, left: '79%', size: 4, duration: '19s', delay: '-12s', opacity: 0.4, sway: '18px' },
  { id: 16, left: '95%', size: 3, duration: '16s', delay: '-1s', opacity: 0.45, sway: '-10px' },
];

export const SnowfallOverlay: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none"
    >
      {FLAKES.map((flake) => (
        <span
          key={flake.id}
          className="snowflake"
          style={
            {
              left: flake.left,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              animationDuration: flake.duration,
              animationDelay: flake.delay,
              '--flake-opacity': flake.opacity,
              '--flake-sway': flake.sway,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
