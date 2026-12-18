import React from 'react';
import { useSeasonalEffects } from './SeasonalEffectsProvider';
export const ChristmasGiftReveal: React.FC<{ active: boolean }> = ({ active }) => {
  const { settings } = useSeasonalEffects();
  if (!active || !settings.enabled || settings.reducedMotion) return null;
  return (
  <div aria-hidden="true" className="christmas-gift-sparkles pointer-events-none absolute inset-0 z-20 overflow-hidden">
    {Array.from({length:12},(_,i)=><i key={i} style={{'--spark-index':i} as React.CSSProperties} />)}
  </div>
 );
};
