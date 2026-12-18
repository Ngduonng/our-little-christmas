import React from 'react';
import { useSeasonalEffects } from './SeasonalEffectsProvider';
export const AnimatedEnvelope: React.FC<{ title: string; message: string; open: boolean }> = ({ title, message, open }) => {
  const { settings } = useSeasonalEffects();
  const animate = settings.enabled && !settings.reducedMotion;
  return (
  <div className={'love-letter-reveal '+(open?'is-open ':'')+(!animate?'seasonal-static':'')} aria-live="polite">
    <div className="love-letter-envelope" aria-hidden="true"><span>♡</span></div>
    <article className="stationery-lined love-letter-paper rounded-xl border border-[#D5B56E]/40 p-5 sm:p-7">
      <p className="mb-3 text-xs font-semibold tracking-[.16em] text-[#8B2838] uppercase">A letter for you</p>
      <h3 className="font-serif-editorial mb-4 text-2xl font-semibold text-[#173D32]">{title}</h3>
      <p className="font-serif-editorial whitespace-pre-wrap text-xl leading-[36px] text-[#173D32]">{message}</p>
    </article>
  </div>
); }
