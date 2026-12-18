import React from 'react';
import { TwinklingLights } from './TwinklingLights';
import { useSeasonalEffects } from './SeasonalEffectsProvider';
export const ChristmasTree3D: React.FC<{ className?: string }> = ({ className='' }) => {
  const { settings } = useSeasonalEffects();
  if (!settings.enabled) return null;
  return (
  <div className={'christmas-tree-scene pointer-events-none '+(settings.reducedMotion?'seasonal-static ':'')+className} aria-hidden="true">
    <svg viewBox="0 0 180 240" className="h-full w-full" role="presentation">
      <defs><radialGradient id="tree-glow"><stop stopColor="#D5B56E" stopOpacity=".85"/><stop offset="1" stopColor="#D5B56E" stopOpacity="0"/></radialGradient><linearGradient id="pine"><stop stopColor="#275846"/><stop offset="1" stopColor="#102B23"/></linearGradient></defs>
      <circle cx="90" cy="28" r="28" fill="url(#tree-glow)" className="tree-star-glow"/>
      <path d="M90 8l4.5 10 10.8 1-8 7.3 2.3 10.5L90 31.5l-9.6 5.3 2.3-10.5-8-7.3 10.8-1z" fill="#F1D58D" className="tree-star"/>
      <path d="M90 40L55 91h20L44 130h29l-39 48h112l-39-48h29l-31-39h20z" fill="url(#pine)" stroke="#D5B56E" strokeOpacity=".3" strokeWidth="1.5"/>
      <path d="M82 178h16v28H82z" fill="#76513B"/>
      {[ [77,91],[103,103],[61,128],[91,134],[117,144],[72,158],[104,166] ].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="4" fill={i%2?'#8B2838':'#D5B56E'} className="tree-ornament" style={{animationDelay:(i*.22)+'s'}}/> )}
    </svg>
    <TwinklingLights className="absolute inset-[24%_20%_22%]" />
  </div>
); }
