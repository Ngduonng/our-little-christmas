import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  Copy,
  Gift,
  Heart,
  Lock,
  Mail,
  Sparkles,
} from 'lucide-react';
import { APP_ASSETS } from '../constants/assets';
import type { AppTab, Couple, UserProfile } from '../types/models';
import { getChristmasCountdown } from '../utils/wishbook';
import { FairyLightsGarland } from './FairyLightsGarland';
import { ChristmasTree3D } from './ChristmasTree3D';
import { PartnerAvatar, ResilientImage } from './ResilientImage';
import { useToast } from './ToastProvider';

interface HomeViewProps {
  currentUserProfile: UserProfile;
  partnerProfile: UserProfile | null;
  couple: Couple;
  hisWishesCount: number;
  herWishesCount: number;
  dreamsCount: number;
  completedDreamsCount: number;
  secretGiftsCount: number;
  unreadNotesCount: number;
  memoriesCount: number;
  onNavigate: (tab: AppTab) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  currentUserProfile,
  partnerProfile,
  couple,
  hisWishesCount,
  herWishesCount,
  dreamsCount,
  completedDreamsCount,
  secretGiftsCount,
  unreadNotesCount,
  memoriesCount,
  onNavigate,
}) => {
  const { showToast } = useToast();
  const [countdown, setCountdown] = useState(() => getChristmasCountdown(new Date()));
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(getChristmasCountdown(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const himProfile =
    currentUserProfile.partnerLabel === 'Him'
      ? currentUserProfile
      : partnerProfile?.partnerLabel === 'Him'
        ? partnerProfile
        : null;

  const herProfile =
    currentUserProfile.partnerLabel === 'Her'
      ? currentUserProfile
      : partnerProfile?.partnerLabel === 'Her'
        ? partnerProfile
        : null;

  const myWishlistTab: AppTab =
    currentUserProfile.partnerLabel === 'Him' ? 'his-wishes' : 'her-wishes';

  const handleCopyInvite = async () => {
    if (!couple.activeInviteCode) return;
    try {
      await navigator.clipboard.writeText(couple.activeInviteCode);
      setCopiedCode(true);
      showToast('Invitation code copied for your partner.');
      window.setTimeout(() => setCopiedCode(false), 2400);
    } catch {
      showToast('Could not copy automatically. Please select and copy the code.', 'error');
    }
  };

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Waiting for Partner Notice */}
      {couple.memberIds.length === 1 ? (
        <section className="paper-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-[#8B2838] uppercase">
              Waiting for your partner
            </p>
            <p className="mt-1 text-sm text-[#49635A]">
              Share your private 10-character invitation code so your partner can join this
              wishbook.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {couple.activeInviteCode ? (
              <>
                <code className="rounded-xl border border-[#173D32]/15 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold tracking-[0.14em] text-[#173D32]">
                  {couple.activeInviteCode}
                </code>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-4 py-2.5 text-xs font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] whitespace-nowrap shrink-0"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-4 w-4 text-[#D5B56E]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy Code
                    </>
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-4 py-2.5 text-xs font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] whitespace-nowrap shrink-0"
              >
                Generate Invite Code
              </button>
            )}
          </div>
        </section>
      ) : null}

      {/* Illustrated Cozy Open Christmas Book Hero */}
      <section aria-label="Our Little Christmas Wishbook Cover Spread">
        <div className="fairy-glow relative overflow-hidden rounded-3xl border border-[#173D32]/15 bg-[#FCF8EF] shadow-[0_14px_38px_-14px_rgba(23,61,50,0.18)]">
          {/* Warm top-edge fairy lights garland */}
          <FairyLightsGarland className="relative z-20 -mb-2 pt-0.5" />

          {/* Two-page open storybook spread */}
          <div className="relative grid lg:grid-cols-12">
            {/* Subtle center bookbinding spine crease on desktop */}
            <div
              aria-hidden="true"
              className="book-spine-shadow pointer-events-none absolute inset-y-0 left-1/2 z-10 hidden w-12 -translate-x-1/2 lg:block"
            />

            {/* Left Page: Editorial Dedication & Primary Actions */}
            <div className="relative flex flex-col justify-between p-6 pt-3 sm:p-10 sm:pt-5 lg:col-span-6 lg:border-r lg:border-[#173D32]/10">
              <div>
                <div className="flex items-center justify-between gap-3 border-b border-[#173D32]/10 pb-3">
                  <p className="text-sm font-medium tracking-wide text-[#8B2838]">
                    Made for two hearts ♡
                  </p>
                  <span className="font-serif-editorial text-xs italic text-[#49635A]">
                    Winter Edition · {countdown.targetYear}
                  </span>
                </div>

                <h1 className="font-serif-editorial text-balance mt-5 text-4xl font-semibold leading-[1.08] tracking-tight text-[#173D32] sm:text-5xl">
                  Our Little Christmas Wishbook
                </h1>
                <p className="font-serif-editorial mt-3 text-xl italic text-[#49635A]">
                  “Two hearts, one little book of wishes.”
                </p>
                <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#49635A]">
                  Keep your holiday wishes in one warm place, tuck away secret Christmas gift plans,
                  dream together, seal winter letters until December 25, and frame the memories you
                  never want to forget.
                </p>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-3 sm:mt-8 sm:gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate(myWishlistTab)}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2.5 rounded-xl bg-[#173D32] px-5 py-3 text-sm font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] whitespace-nowrap sm:flex-initial sm:px-6"
                >
                  Open Our Wishbook
                  <ArrowRight className="h-4 w-4 text-[#D5B56E]" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('love-notes')}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#173D32]/18 bg-white px-5 py-3 text-sm font-medium text-[#173D32] transition-colors hover:bg-[#F8F0DF] whitespace-nowrap sm:flex-initial"
                >
                  <Mail className="h-4 w-4 text-[#8B2838]" />
                  Write a Love Note
                </button>
              </div>
            </div>

            {/* Right Page: Framed Watercolor Keepsake Plate */}
            <div className="relative flex flex-col justify-between border-t border-[#173D32]/10 bg-[#F7EEDC]/65 p-5 pt-4 sm:p-8 sm:pt-5 lg:col-span-6 lg:border-t-0">
              <div className="relative rounded-2xl border border-[#173D32]/12 bg-white p-2.5 shadow-sm">
                {/* Delicate champagne-gold corner photo mounts */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1.5 left-1.5 z-10 h-3.5 w-3.5 rounded-tl-sm border-t-2 border-l-2 border-[#D5B56E]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1.5 right-1.5 z-10 h-3.5 w-3.5 rounded-tr-sm border-t-2 border-r-2 border-[#D5B56E]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-1.5 left-1.5 z-10 h-3.5 w-3.5 rounded-bl-sm border-b-2 border-l-2 border-[#D5B56E]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-1.5 bottom-1.5 z-10 h-3.5 w-3.5 rounded-br-sm border-r-2 border-b-2 border-[#D5B56E]"
                />

                <div className="relative overflow-hidden rounded-xl bg-[#FCF8EF]">
                  <ResilientImage
                    src={APP_ASSETS.heroChristmasTree}
                    alt="Cozy watercolor Christmas tree adorned with champagne gold ribbons, dried oranges, fairy lights, and wrapped linen gifts"
                    fallbackKind="gift"
                    fallbackTitle="Our Little Christmas Wishbook"
                    className="aspect-[16/10] w-full object-cover lg:aspect-[16/11]"
                  />
                  <ChristmasTree3D className="absolute right-3 bottom-3 z-10 h-28 w-24 drop-shadow-lg sm:h-40 sm:w-32" />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-3 px-1">
                <p className="font-serif-editorial text-base italic text-[#49635A]">
                  Plate I · Under the Winter Tree
                </p>
                <span className="text-[11px] font-semibold tracking-[0.14em] text-[#8B2838] uppercase">
                  {couple.memberIds.length === 2 ? 'Two Hearts Synced' : 'Private Edition'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Christmas Countdown / Dec 25 Celebration Banner */}
      <section aria-label="Christmas Countdown">
        {countdown.isChristmasDay ? (
          <div className="rounded-3xl bg-[#173D32] px-5 py-7 text-center text-[#F8F0DF] shadow-lg sm:px-10 sm:py-8">
            <p className="text-xs font-semibold tracking-[0.2em] text-[#D5B56E] uppercase">
              December 25 · {countdown.targetYear}
            </p>
            <h2 className="font-serif-editorial mt-2 text-3xl font-semibold sm:text-5xl">
              Merry Christmas, Two Hearts ♡
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-[#F8F0DF]/85">
              Christmas morning is here! Open your sealed holiday letters, unwrap your secret gifts,
              and save a Polaroid of today in your Memory Gallery.
            </p>
          </div>
        ) : (
          <div className="paper-card rounded-3xl px-4 py-5 sm:px-8 sm:py-7">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
              <div>
                <p className="text-xs font-semibold tracking-[0.16em] text-[#8B2838] uppercase">
                  Countdown to Christmas {countdown.targetYear}
                </p>
                <h2 className="font-serif-editorial mt-1 text-2xl font-semibold text-[#173D32] sm:text-3xl">
                  Until we open gifts under the tree
                </h2>
              </div>

              <div className="grid grid-cols-4 gap-2 sm:gap-4">
                {[
                  { label: 'Days', value: countdown.days },
                  { label: 'Hours', value: countdown.hours },
                  { label: 'Mins', value: countdown.minutes },
                  { label: 'Secs', value: countdown.seconds },
                ].map((unit) => (
                  <div
                    key={unit.label}
                    className="rounded-2xl border border-[#173D32]/10 bg-white px-2 py-2.5 text-center sm:min-w-[82px] sm:px-4 sm:py-3"
                  >
                    <p className="font-serif-editorial tabular-nums text-2xl font-semibold text-[#173D32] sm:text-4xl">
                      {String(unit.value).padStart(2, '0')}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[#49635A]">{unit.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Primary Quick-Access Cards: His Wishes, Her Wishes, Our Shared Dreams */}
      <section aria-label="Quick access wishbook chapters">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-serif-editorial text-3xl font-semibold text-[#173D32]">
            Inside Our Wishbook
          </h2>
          <span className="text-xs text-[#49635A]">Synced live for both partners</span>
        </div>

        <div className="mt-5 grid gap-6 md:grid-cols-3">
          {/* His Wishes */}
          <button
            type="button"
            onClick={() => onNavigate('his-wishes')}
            className="paper-card group flex flex-col justify-between rounded-2xl p-6 text-left transition-transform duration-150 hover:-translate-y-0.5"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <PartnerAvatar
                  src={himProfile?.avatarUrl}
                  name={himProfile?.nickname || 'H'}
                  size="md"
                />
                <Gift className="h-5 w-5 text-[#D5B56E] transition-transform group-hover:scale-105" />
              </div>
              <h3 className="font-serif-editorial mt-5 text-2xl font-semibold text-[#173D32]">
                His Wishes
              </h3>
              <p className="mt-1 text-sm text-[#49635A]">
                {himProfile
                  ? `${himProfile.nickname}’s personal Christmas wishlist`
                  : 'Waiting for him to join the wishbook'}
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-[#173D32]/10 pt-4 text-xs font-medium text-[#173D32]">
              <span className="tabular-nums text-[#49635A]">
                {hisWishesCount} {hisWishesCount === 1 ? 'wish' : 'wishes'}
              </span>
              <span className="inline-flex items-center gap-1 text-[#8B2838]">
                Open <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </button>

          {/* Her Wishes */}
          <button
            type="button"
            onClick={() => onNavigate('her-wishes')}
            className="paper-card group flex flex-col justify-between rounded-2xl p-6 text-left transition-transform duration-150 hover:-translate-y-0.5"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <PartnerAvatar
                  src={herProfile?.avatarUrl}
                  name={herProfile?.nickname || 'H'}
                  size="md"
                />
                <Heart className="h-5 w-5 text-[#8B2838] transition-transform group-hover:scale-105" />
              </div>
              <h3 className="font-serif-editorial mt-5 text-2xl font-semibold text-[#173D32]">
                Her Wishes
              </h3>
              <p className="mt-1 text-sm text-[#49635A]">
                {herProfile
                  ? `${herProfile.nickname}’s personal Christmas wishlist`
                  : 'Waiting for her to join the wishbook'}
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-[#173D32]/10 pt-4 text-xs font-medium text-[#173D32]">
              <span className="tabular-nums text-[#49635A]">
                {herWishesCount} {herWishesCount === 1 ? 'wish' : 'wishes'}
              </span>
              <span className="inline-flex items-center gap-1 text-[#8B2838]">
                Open <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </button>

          {/* Our Shared Dreams */}
          <button
            type="button"
            onClick={() => onNavigate('dreams')}
            className="paper-card group flex flex-col justify-between rounded-2xl p-6 text-left transition-transform duration-150 hover:-translate-y-0.5"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex -space-x-2">
                  <PartnerAvatar
                    src={currentUserProfile.avatarUrl}
                    name={currentUserProfile.nickname}
                    size="md"
                  />
                  {partnerProfile ? (
                    <PartnerAvatar
                      src={partnerProfile.avatarUrl}
                      name={partnerProfile.nickname}
                      size="md"
                    />
                  ) : null}
                </div>
                <Sparkles className="h-5 w-5 text-[#D5B56E] transition-transform group-hover:scale-105" />
              </div>
              <h3 className="font-serif-editorial mt-5 text-2xl font-semibold text-[#173D32]">
                Our Shared Dreams
              </h3>
              <p className="mt-1 text-sm text-[#49635A]">
                Trips, rituals, and cozy goals you are building side by side.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-[#173D32]/10 pt-4 text-xs font-medium text-[#173D32]">
              <span className="tabular-nums text-[#49635A]">
                {dreamsCount} total · {completedDreamsCount} completed
              </span>
              <span className="inline-flex items-center gap-1 text-[#8B2838]">
                Explore <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </button>
        </div>

        {/* Secondary Scrapbook Row */}
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigate('secret-gifts')}
            className="flex items-center justify-between rounded-2xl border border-[#173D32]/10 bg-white/80 px-5 py-4 text-left transition-colors hover:bg-white"
          >
            <div className="flex items-center gap-3.5">
              <Lock className="h-5 w-5 shrink-0 text-[#8B2838]" />
              <div>
                <p className="text-sm font-semibold text-[#173D32]">Secret Gifts</p>
                <p className="tabular-nums text-xs text-[#49635A]">
                  Private to you · {secretGiftsCount} planned
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#49635A]" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('love-notes')}
            className="flex items-center justify-between rounded-2xl border border-[#173D32]/10 bg-white/80 px-5 py-4 text-left transition-colors hover:bg-white"
          >
            <div className="flex items-center gap-3.5">
              <Mail className="h-5 w-5 shrink-0 text-[#8B2838]" />
              <div>
                <p className="text-sm font-semibold text-[#173D32]">Love Notes</p>
                <p className="tabular-nums text-xs text-[#49635A]">
                  {unreadNotesCount > 0
                    ? `${unreadNotesCount} unread letter${unreadNotesCount === 1 ? '' : 's'}`
                    : 'Wax-sealed winter letters'}
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#49635A]" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('memories')}
            className="flex items-center justify-between rounded-2xl border border-[#173D32]/10 bg-white/80 px-5 py-4 text-left transition-colors hover:bg-white"
          >
            <div className="flex items-center gap-3.5">
              <Camera className="h-5 w-5 shrink-0 text-[#173D32]" />
              <div>
                <p className="text-sm font-semibold text-[#173D32]">Memory Gallery</p>
                <p className="tabular-nums text-xs text-[#49635A]">
                  {memoriesCount} Polaroid {memoriesCount === 1 ? 'moment' : 'moments'}
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#49635A]" />
          </button>
        </div>
      </section>
    </div>
  );
};
