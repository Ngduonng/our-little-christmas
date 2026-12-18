import React, { useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  ArrowRight,
  Heart,
  KeyRound,
  Loader2,
  LogOut,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { getFriendlyErrorMessage, requireFirebase } from '../lib/firebase';
import {
  createCoupleSpace,
  createUserProfile,
  joinCoupleWithCode,
} from '../lib/firestoreService';
import type { PartnerLabel, UserProfile } from '../types/models';
import {
  isValidInviteCodeFormat,
  normalizeInviteCode,
  validateProfileInput,
} from '../utils/wishbook';
import { PartnerAvatar } from './ResilientImage';
import { SnowfallOverlay } from './SnowfallOverlay';
import { useToast } from './ToastProvider';

interface OnboardingScreenProps {
  uid: string;
  userEmail: string | null;
  profile: UserProfile | null;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  uid,
  userEmail,
  profile,
}) => {
  const { showToast } = useToast();

  // Step 1: Profile Setup
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [nickname, setNickname] = useState(profile?.nickname ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl ?? '');
  const [partnerLabel, setPartnerLabel] = useState<PartnerLabel>(
    profile?.partnerLabel ?? 'Him'
  );
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [profileSubmitError, setProfileSubmitError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Step 2: Couple Space
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [spaceError, setSpaceError] = useState<string | null>(null);
  const [creatingSpace, setCreatingSpace] = useState(false);
  const [joiningSpace, setJoiningSpace] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateProfileInput({
      displayName,
      nickname,
      avatarUrl,
      partnerLabel,
    });
    setProfileErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setProfileSubmitError(null);
    setSavingProfile(true);
    try {
      await createUserProfile(uid, {
        displayName,
        nickname,
        avatarUrl,
        partnerLabel,
      });
      showToast('Profile saved. Now create or join your couple space.');
    } catch (err) {
      const message = getFriendlyErrorMessage(err);
      setProfileSubmitError(message);
      showToast(message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateSpace = async () => {
    setSpaceError(null);
    setCreatingSpace(true);
    try {
      const { inviteCode } = await createCoupleSpace(uid);
      showToast(`Your space is ready! Invite code: ${inviteCode}`);
    } catch (err) {
      const message = getFriendlyErrorMessage(err);
      setSpaceError(message);
      showToast(message, 'error');
    } finally {
      setCreatingSpace(false);
    }
  };

  const handleJoinSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    setSpaceError(null);
    const normalized = normalizeInviteCode(inviteCodeInput);
    if (!isValidInviteCodeFormat(normalized)) {
      setSpaceError('Please enter the 10-character uppercase invitation code from your partner.');
      return;
    }

    setJoiningSpace(true);
    try {
      await joinCoupleWithCode(uid, normalized);
      showToast('Welcome home! You are now connected to your partner’s wishbook.');
    } catch (err) {
      const message = getFriendlyErrorMessage(err);
      setSpaceError(message);
      showToast(message, 'error');
    } finally {
      setJoiningSpace(false);
    }
  };

  const handleLogout = async () => {
    try {
      const { auth } = requireFirebase();
      await signOut(auth);
      showToast('Signed out.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F8F0DF] px-4 py-8 sm:px-6 lg:py-12">
      <SnowfallOverlay />

      <div className="relative z-20 mx-auto max-w-3xl">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#173D32]/12 pb-5">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-[0.16em] text-[#8B2838] uppercase">
              {profile ? 'Step 2 of 2 · Couple Space' : 'Step 1 of 2 · Your Profile'}
            </p>
            <h1 className="font-serif-editorial mt-1 text-2xl font-semibold text-[#173D32] sm:text-3xl">
              Our Little Christmas Wishbook
            </h1>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#173D32]/15 bg-white/80 px-3.5 py-2 text-xs font-medium text-[#173D32] transition-colors hover:bg-white whitespace-nowrap shrink-0"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </header>

        {!profile ? (
          <section className="paper-card mt-8 rounded-3xl p-6 sm:p-10">
            <h2 className="font-serif-editorial text-3xl font-semibold text-[#173D32]">
              Introduce yourself to the wishbook
            </h2>
            <p className="mt-2 text-sm text-[#49635A]">
              Signed in as <span className="font-medium text-[#173D32]">{userEmail}</span>. Add
              your name, cozy nickname, and partner label so your scrapbook feels like home.
            </p>

            <form onSubmit={handleSaveProfile} className="mt-6 space-y-5" noValidate>
              <div className="flex items-center gap-4 rounded-2xl border border-[#173D32]/10 bg-white/75 p-4">
                <PartnerAvatar
                  src={avatarUrl}
                  name={nickname || displayName || 'W'}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-serif-editorial text-xl font-semibold text-[#173D32] truncate">
                    {nickname.trim() || displayName.trim() || 'Your Nickname'}
                  </p>
                  <p className="text-xs text-[#49635A]">
                    {partnerLabel === 'Him' ? 'His Wishes' : 'Her Wishes'} · Live avatar preview
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="profile-display-name"
                    className="block text-xs font-semibold text-[#173D32]"
                  >
                    Display Name
                  </label>
                  <input
                    id="profile-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Minh Anh"
                    maxLength={80}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
                  />
                  {profileErrors.displayName ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{profileErrors.displayName}</p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="profile-nickname"
                    className="block text-xs font-semibold text-[#173D32]"
                  >
                    Cozy Nickname
                  </label>
                  <input
                    id="profile-nickname"
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="e.g. Bông / Bear"
                    maxLength={40}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
                  />
                  {profileErrors.nickname ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{profileErrors.nickname}</p>
                  ) : null}
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-avatar-url"
                  className="block text-xs font-semibold text-[#173D32]"
                >
                  Avatar Photo URL (Optional)
                </label>
                <input
                  id="profile-avatar-url"
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://example.com/your-photo.jpg"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
                />
                {profileErrors.avatarUrl ? (
                  <p className="mt-1 text-xs text-[#8B2838]">{profileErrors.avatarUrl}</p>
                ) : null}
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#173D32]">
                  Partner Label
                </span>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  {(['Him', 'Her'] as PartnerLabel[]).map((label) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setPartnerLabel(label)}
                      className={`min-h-[48px] rounded-xl border px-4 py-3 text-sm font-semibold transition-colors ${
                        partnerLabel === label
                          ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                          : 'border-[#173D32]/15 bg-white text-[#173D32] hover:bg-[#F8F0DF]'
                      }`}
                    >
                      {label} ({label === 'Him' ? 'His Wishes' : 'Her Wishes'})
                    </button>
                  ))}
                </div>
              </div>

              {profileSubmitError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#8B2838]/25 bg-[#8B2838]/8 px-4 py-3 text-sm text-[#8B2838]"
                >
                  {profileSubmitError}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={savingProfile}
                className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#173D32] px-5 py-3 text-sm font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] disabled:opacity-60"
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving Profile...
                  </>
                ) : (
                  <>
                    Continue to Couple Space
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </section>
        ) : (
          <section className="mt-8 space-y-6">
            <div className="paper-card rounded-3xl p-6 sm:p-8">
              <div className="flex items-center gap-4">
                <PartnerAvatar src={profile.avatarUrl} name={profile.nickname} size="md" />
                <div>
                  <h2 className="font-serif-editorial text-2xl font-semibold text-[#173D32]">
                    Welcome, {profile.nickname}
                  </h2>
                  <p className="text-sm text-[#49635A]">
                    Start a new private couple space or enter the one-time invite code from your
                    partner.
                  </p>
                </div>
              </div>

              {spaceError ? (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-[#8B2838]/25 bg-[#8B2838]/8 px-4 py-3 text-sm text-[#8B2838]"
                >
                  {spaceError}
                </div>
              ) : null}

              <div className="mt-6 grid gap-6 md:grid-cols-2">
                {/* Create Our Space */}
                <div className="flex flex-col justify-between rounded-2xl border border-[#173D32]/12 bg-white p-6">
                  <div>
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#173D32]/10 text-[#173D32]">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <h3 className="font-serif-editorial mt-4 text-2xl font-semibold text-[#173D32]">
                      Create Our Space
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#49635A]">
                      Open a brand-new private wishbook for two and receive a one-time 10-character
                      invitation code valid for 7 days.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateSpace}
                    disabled={creatingSpace || joiningSpace}
                    className="mt-6 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#173D32] px-4 py-2.5 text-sm font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] disabled:opacity-60"
                  >
                    {creatingSpace ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Creating Space...
                      </>
                    ) : (
                      <>
                        <Heart className="h-4 w-4 text-[#D5B56E]" />
                        Create Our Space
                      </>
                    )}
                  </button>
                </div>

                {/* Join Partner's Space */}
                <form
                  onSubmit={handleJoinSpace}
                  className="flex flex-col justify-between rounded-2xl border border-[#173D32]/12 bg-white p-6"
                >
                  <div>
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#8B2838]/10 text-[#8B2838]">
                      <UserPlus className="h-5 w-5" />
                    </div>
                    <h3 className="font-serif-editorial mt-4 text-2xl font-semibold text-[#173D32]">
                      Join Partner’s Space
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#49635A]">
                      Already have an invitation code from your partner? Paste it below to link your
                      two hearts atomically.
                    </p>
                    <div className="mt-4">
                      <label
                        htmlFor="invite-code-input"
                        className="block text-xs font-semibold text-[#173D32]"
                      >
                        10-Character Invite Code
                      </label>
                      <div className="relative mt-1.5">
                        <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#49635A]" />
                        <input
                          id="invite-code-input"
                          type="text"
                          value={inviteCodeInput}
                          onChange={(e) =>
                            setInviteCodeInput(normalizeInviteCode(e.target.value).slice(0, 10))
                          }
                          placeholder="XMAS7K9P2M"
                          maxLength={10}
                          className="min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-[#FCF8EF] py-2.5 pr-4 pl-10 font-mono text-sm tracking-[0.18em] text-[#173D32] uppercase focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={joiningSpace || creatingSpace}
                    className="mt-6 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#8B2838] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#74202E] disabled:opacity-60"
                  >
                    {joiningSpace ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Joining Space...
                      </>
                    ) : (
                      'Join Our Wishbook'
                    )}
                  </button>
                </form>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
