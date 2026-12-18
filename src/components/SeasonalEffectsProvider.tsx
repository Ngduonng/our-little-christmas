import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export interface SeasonalSettings {
  enabled: boolean;
  snowfall: boolean;
  idleFrost: boolean;
  music: boolean;
  reducedMotion: boolean;
}
const DEFAULTS: SeasonalSettings = { enabled: true, snowfall: true, idleFrost: true, music: false, reducedMotion: false };
const Context = createContext<{ settings: SeasonalSettings; update: (patch: Partial<SeasonalSettings>) => void } | null>(null);

export const SeasonalEffectsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<SeasonalSettings>(() => {
    try {
      const saved = localStorage.getItem('our-little-christmas:effects');
      return saved ? { ...DEFAULTS, ...JSON.parse(saved) } : { ...DEFAULTS, reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches };
    } catch { return DEFAULTS; }
  });
  useEffect(() => {
    const syncVisibility = () => document.documentElement.classList.toggle('seasonal-page-hidden', document.hidden);
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      document.documentElement.classList.remove('seasonal-page-hidden');
    };
  }, []);
  useEffect(() => {
    try { localStorage.setItem('our-little-christmas:effects', JSON.stringify(settings)); } catch { /* Storage can be unavailable in private browsing. */ }
  }, [settings]);
  const value = useMemo(() => ({ settings, update: (patch: Partial<SeasonalSettings>) => setSettings((current) => ({ ...current, ...patch })) }), [settings]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
};
export const useSeasonalEffects = () => {
  const value = useContext(Context);
  if (!value) throw new Error('useSeasonalEffects must be used inside SeasonalEffectsProvider');
  return value;
};
