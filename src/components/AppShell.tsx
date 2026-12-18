import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Camera,
  Gift,
  Heart,
  Home,
  Lock,
  LogOut,
  Mail,
  MoreHorizontal,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import type { AppTab, UserProfile } from '../types/models';
import { PartnerAvatar } from './ResilientImage';
import { SnowfallLayer } from './SnowfallLayer';
import { useSeasonalEffects } from './SeasonalEffectsProvider';

interface AppShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  currentUserProfile: UserProfile;
  unreadNotesCount: number;
  onLogout: () => void;
  children: React.ReactNode;
}

const DESKTOP_NAV: { id: AppTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'his-wishes', label: 'His Wishes' },
  { id: 'her-wishes', label: 'Her Wishes' },
  { id: 'dreams', label: 'Shared Dreams' },
  { id: 'secret-gifts', label: 'Secret Gifts' },
  { id: 'love-notes', label: 'Love Notes' },
  { id: 'memories', label: 'Memories' },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  currentUserProfile,
  unreadNotesCount,
  onLogout,
  children,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const { settings } = useSeasonalEffects();

  const navigate = (tab: AppTab) => {
    onSelectTab(tab);
    setMoreOpen(false);
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  const isMoreActive =
    activeTab === 'secret-gifts' ||
    activeTab === 'love-notes' ||
    activeTab === 'memories' ||
    activeTab === 'settings';

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F8F0DF] text-[#173D32]">
      {settings.enabled && settings.snowfall && !settings.reducedMotion && !prefersReducedMotion ? <SnowfallLayer /> : null}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#173D32]/10 bg-[#FCF8EF]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6 lg:h-16 lg:px-8">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-serif-editorial flex min-h-[44px] min-w-0 items-center truncate text-left text-lg font-semibold tracking-tight text-[#173D32] transition-opacity hover:opacity-80 sm:text-2xl"
          >
            <span className="truncate">Our Little Christmas Wishbook</span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-5 lg:flex xl:gap-6"
          >
            {DESKTOP_NAV.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex min-h-[44px] items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#8B2838]'
                      : 'text-[#49635A] hover:text-[#173D32]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {item.label}
                    {item.id === 'love-notes' && unreadNotesCount > 0 ? (
                      <span
                        aria-label={`${unreadNotesCount} unread love notes`}
                        className="tabular-nums text-xs font-semibold text-[#8B2838]"
                      >
                        ({unreadNotesCount})
                      </span>
                    ) : null}
                  </span>
                  {active ? (
                    <span className="absolute inset-x-0 bottom-1.5 h-0.5 rounded-full bg-[#8B2838]" />
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('settings')}
              aria-label="Profile and Space Settings"
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-2.5 rounded-full border p-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:px-2 sm:pr-3 ${
                activeTab === 'settings'
                  ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                  : 'border-[#173D32]/15 bg-white/80 text-[#173D32] hover:bg-white'
              }`}
            >
              <PartnerAvatar
                src={currentUserProfile.avatarUrl}
                name={currentUserProfile.nickname}
                size="sm"
              />
              <span className="hidden max-w-[110px] truncate sm:inline">
                {currentUserProfile.nickname}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="relative z-20 mx-auto max-w-7xl px-4 pt-5 pb-28 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8 lg:pb-16">
        {children}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-[#173D32]/12 bg-[#FCF8EF]/96 backdrop-blur-md lg:hidden"
      >
        <div className="grid h-16 grid-cols-5 items-center px-1">
          <button
            type="button"
            onClick={() => navigate('home')}
            aria-current={activeTab === 'home' ? 'page' : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[11px] leading-none font-medium transition-colors ${
              activeTab === 'home' ? 'text-[#8B2838]' : 'text-[#49635A]'
            }`}
          >
            <Home className="h-5 w-5 shrink-0" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('his-wishes')}
            aria-current={activeTab === 'his-wishes' ? 'page' : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[11px] leading-none font-medium transition-colors ${
              activeTab === 'his-wishes' ? 'text-[#8B2838]' : 'text-[#49635A]'
            }`}
          >
            <Gift className="h-5 w-5 shrink-0" />
            <span>His</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('her-wishes')}
            aria-current={activeTab === 'her-wishes' ? 'page' : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[11px] leading-none font-medium transition-colors ${
              activeTab === 'her-wishes' ? 'text-[#8B2838]' : 'text-[#49635A]'
            }`}
          >
            <Heart className="h-5 w-5 shrink-0" />
            <span>Her</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('dreams')}
            aria-current={activeTab === 'dreams' ? 'page' : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[11px] leading-none font-medium transition-colors ${
              activeTab === 'dreams' ? 'text-[#8B2838]' : 'text-[#49635A]'
            }`}
          >
            <Sparkles className="h-5 w-5 shrink-0" />
            <span>Dreams</span>
          </button>

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            aria-label={
              unreadNotesCount > 0
                ? `Open more pages drawer, ${unreadNotesCount} unread love notes`
                : 'Open more pages drawer'
            }
            className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[11px] leading-none font-medium transition-colors ${
              isMoreActive || moreOpen ? 'text-[#8B2838]' : 'text-[#49635A]'
            }`}
          >
            <span className="relative inline-flex">
              <MoreHorizontal className="h-5 w-5 shrink-0" />
              {unreadNotesCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-[#8B2838]"
                />
              ) : null}
            </span>
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Drawer */}
      <AnimatePresence>
        {moreOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More navigation links"
            className="fixed inset-0 z-40 flex items-end lg:hidden"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
              onClick={() => setMoreOpen(false)}
              className="absolute inset-0 bg-[#102B23]/55 backdrop-blur-xs"
            />
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
              animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
              transition={{ duration: prefersReducedMotion ? 0.12 : 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="pb-safe relative z-10 w-full rounded-t-3xl border-t border-[#173D32]/12 bg-[#FCF8EF] px-5 pt-3 pb-6 shadow-2xl"
            >
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#173D32]/20" />
              <div className="flex items-center justify-between pb-3">
                <h2 className="font-serif-editorial text-2xl font-semibold text-[#173D32]">
                  More Pages
                </h2>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close drawer"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[#49635A] hover:bg-[#173D32]/8"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="divide-y divide-[#173D32]/10">
                <button
                  type="button"
                  onClick={() => navigate('secret-gifts')}
                  className="flex min-h-[56px] w-full items-center justify-between text-left text-sm font-medium text-[#173D32]"
                >
                  <span className="flex items-center gap-3">
                    <Lock className="h-5 w-5 text-[#8B2838]" />
                    Secret Gifts (Only You)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('love-notes')}
                  className="flex min-h-[56px] w-full items-center justify-between text-left text-sm font-medium text-[#173D32]"
                >
                  <span className="flex items-center gap-3">
                    <Mail className="h-5 w-5 text-[#8B2838]" />
                    Love Notes
                  </span>
                  {unreadNotesCount > 0 ? (
                    <span className="tabular-nums text-xs font-semibold text-[#8B2838]">
                      {unreadNotesCount} unread
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('memories')}
                  className="flex min-h-[56px] w-full items-center justify-between text-left text-sm font-medium text-[#173D32]"
                >
                  <span className="flex items-center gap-3">
                    <Camera className="h-5 w-5 text-[#173D32]" />
                    Memory Gallery
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('settings')}
                  className="flex min-h-[56px] w-full items-center justify-between text-left text-sm font-medium text-[#173D32]"
                >
                  <span className="flex items-center gap-3">
                    <Settings className="h-5 w-5 text-[#173D32]" />
                    Profile &amp; Space Settings
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onLogout();
                  }}
                  className="flex min-h-[56px] w-full items-center gap-3 text-left text-sm font-medium text-[#8B2838]"
                >
                  <LogOut className="h-5 w-5" />
                  Sign Out
                </button>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};
