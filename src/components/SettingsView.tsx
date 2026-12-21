import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  ShieldOff,
  Users,
} from 'lucide-react';
import { getFriendlyErrorMessage } from '../lib/firebase';
import {
  getInvitation,
  regenerateInviteCode,
  revokeInviteCode,
  updateDreamReminderSettings,
  updateUserProfile,
} from '../lib/firestoreService';
import type { Couple, Invitation, PartnerLabel, UserProfile } from '../types/models';
import {
  DEFAULT_REMINDER_DAYS_BEFORE,
  normalizeReminderDays,
  REMINDER_DAY_OPTIONS,
  validateReminderSettingsInput,
} from '../utils/dreamReminders';
import { canLeaveCoupleSpace, validateProfileInput } from '../utils/wishbook';
import { ConfirmDialog } from './ConfirmDialog';
import { ImageUploadField } from './ImageUploadField';
import { PartnerAvatar } from './ResilientImage';
import { useToast } from './ToastProvider';
import { useSeasonalEffects } from './SeasonalEffectsProvider';

interface SettingsViewProps {
  userEmail: string | null;
  currentUserProfile: UserProfile;
  partnerProfile: UserProfile | null;
  couple: Couple;
  onLeaveSoloSpace: () => Promise<void>;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  userEmail,
  currentUserProfile,
  partnerProfile,
  couple,
  onLeaveSoloSpace,
  onLogout,
}) => {
  const { showToast } = useToast();
  const { settings, update } = useSeasonalEffects();

  const [displayName, setDisplayName] = useState(currentUserProfile.displayName);
  const [nickname, setNickname] = useState(currentUserProfile.nickname);
  const [avatarUrl, setAvatarUrl] = useState(currentUserProfile.avatarUrl);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [partnerLabel, setPartnerLabel] = useState<PartnerLabel>(
    currentUserProfile.partnerLabel
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Invite management (only when partner hasn't joined yet)
  const [activeInvite, setActiveInvite] = useState<Invitation | null>(null);
  const [loadingInvite, setLoadingInvite] = useState(false);
  const [copied, setCopied] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [confirmLeaveSpace, setConfirmLeaveSpace] = useState(false);
  const [leavingSpace, setLeavingSpace] = useState(false);

  // Dream email reminders
  const [reminderEmail, setReminderEmail] = useState(
    currentUserProfile.reminderEmail || userEmail || ''
  );
  const [dreamRemindersEnabled, setDreamRemindersEnabled] = useState(
    Boolean(currentUserProfile.dreamRemindersEnabled)
  );
  const [reminderDaysBefore, setReminderDaysBefore] = useState<number[]>(
    couple.reminderDaysBefore ? normalizeReminderDays(couple.reminderDaysBefore) : [...DEFAULT_REMINDER_DAYS_BEFORE]
  );
  const [reminderErrors, setReminderErrors] = useState<{
    reminderEmail?: string;
    reminderDaysBefore?: string;
  }>({});
  const [savingReminders, setSavingReminders] = useState(false);

  const canLeave = canLeaveCoupleSpace(couple.memberIds, currentUserProfile.uid);

  useEffect(() => {
    setDisplayName(currentUserProfile.displayName);
    setNickname(currentUserProfile.nickname);
    setAvatarUrl(currentUserProfile.avatarUrl);
    setPartnerLabel(currentUserProfile.partnerLabel);
    setReminderEmail(currentUserProfile.reminderEmail || userEmail || '');
    setDreamRemindersEnabled(Boolean(currentUserProfile.dreamRemindersEnabled));
  }, [currentUserProfile, userEmail]);

  useEffect(() => {
    if (couple.reminderDaysBefore) {
      setReminderDaysBefore(normalizeReminderDays(couple.reminderDaysBefore));
    }
  }, [couple.reminderDaysBefore]);

  useEffect(() => {
    let active = true;
    const code = couple.activeInviteCode;
    if (!code || couple.memberIds.length >= 2) {
      setActiveInvite(null);
      return;
    }

    setLoadingInvite(true);
    getInvitation(code)
      .then((inv) => {
        if (active) setActiveInvite(inv);
      })
      .catch(() => {
        if (active) setActiveInvite(null);
      })
      .finally(() => {
        if (active) setLoadingInvite(false);
      });

    return () => {
      active = false;
    };
  }, [couple.activeInviteCode, couple.memberIds.length]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateProfileInput({
      displayName,
      nickname,
      avatarUrl,
      partnerLabel,
    });
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      await updateUserProfile(currentUserProfile.uid, {
        displayName,
        nickname,
        avatarUrl,
        partnerLabel,
      });
      showToast('Profile settings saved.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleReminderDay = (day: number) => {
    setReminderDaysBefore((prev) => {
      const next = prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day];
      return next.sort((a, b) => b - a);
    });
    if (reminderErrors.reminderDaysBefore) {
      setReminderErrors((prev) => ({ ...prev, reminderDaysBefore: undefined }));
    }
  };

  const handleSaveReminders = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateReminderSettingsInput({
      reminderEmail,
      dreamRemindersEnabled,
      reminderDaysBefore,
    });
    setReminderErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingReminders(true);
    try {
      await updateDreamReminderSettings({
        uid: currentUserProfile.uid,
        coupleId: couple.id,
        reminderEmail,
        dreamRemindersEnabled,
        reminderDaysBefore,
      });
      showToast(
        dreamRemindersEnabled
          ? 'Email reminder preferences saved.'
          : 'Email reminders turned off for your account.'
      );
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSavingReminders(false);
    }
  };

  const handleCopyCode = async () => {
    if (!couple.activeInviteCode) return;
    try {
      await navigator.clipboard.writeText(couple.activeInviteCode);
      setCopied(true);
      showToast('Invitation code copied.');
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      showToast('Could not copy automatically.', 'error');
    }
  };

  const handleRegenerate = async () => {
    setInviteBusy(true);
    try {
      const code = await regenerateInviteCode(
        couple.id,
        currentUserProfile.uid,
        couple.activeInviteCode
      );
      showToast(`Generated a fresh invite code: ${code}`);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (!couple.activeInviteCode) return;
    setInviteBusy(true);
    try {
      await revokeInviteCode(couple.id, couple.activeInviteCode);
      setConfirmRevoke(false);
      showToast('Invitation code revoked.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleLeaveSpace = async () => {
    setLeavingSpace(true);
    try {
      await onLeaveSoloSpace();
      setConfirmLeaveSpace(false);
      showToast('You left your solo space. Enter your partner’s invitation code to join theirs.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setLeavingSpace(false);
    }
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[#173D32]/12 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#8B2838] uppercase">
            Account &amp; Space
          </p>
          <h1 className="font-serif-editorial mt-1 text-4xl font-semibold text-[#173D32]">
            Profile &amp; Space Settings
          </h1>
          <p className="mt-1 text-sm text-[#49635A]">
            Signed in as <span className="font-medium text-[#173D32]">{userEmail}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#8B2838]/25 bg-white px-4 py-2 text-sm font-semibold text-[#8B2838] transition-colors hover:bg-[#8B2838] hover:text-white whitespace-nowrap shrink-0"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </header>

      <section className="paper-card rounded-3xl p-6 sm:p-8">
        <div className="mb-5">
          <p className="text-xs font-semibold tracking-[.14em] text-[#8B2838] uppercase">A little winter magic</p>
          <h2 className="font-serif-editorial mt-1 text-2xl font-semibold text-[#173D32]">Seasonal Effects</h2>
          <p className="mt-1 text-sm text-[#49635A]">Preferences are saved on this device. Music is opt-in.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {([
            ['enabled','Enable Christmas Effects'],
            ['snowfall','Snowfall'],
            ['idleFrost','Idle Window Frost (30s)'],
            ['music','Music'],
            ['reducedMotion','Reduced Motion'],
          ] as const).map(([key,label]) => (
            <label key={key} className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#173D32]/10 bg-white/80 px-4 py-3 text-sm font-medium text-[#173D32]">
              <span>{label}</span>
              <input type="checkbox" checked={settings[key]} onChange={(event) => update({ [key]: event.target.checked })} className="h-4 w-4 accent-[#8B2838]" />
            </label>
          ))}
        </div>
      </section>

      {/* Planned Dream Email Reminders (Firebase Cloud Functions + Resend) */}
      <section className="paper-card rounded-3xl p-6 sm:p-8" aria-labelledby="dream-reminders-heading">
        <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.14em] text-[#8B2838] uppercase">
              <Bell className="h-3.5 w-3.5" />
              Scheduled Cloud Check · 08:00 GMT+7
            </p>
            <h2
              id="dream-reminders-heading"
              className="font-serif-editorial mt-1 text-2xl font-semibold text-[#173D32]"
            >
              Planned Dream Email Reminders
            </h2>
            <p className="mt-1 text-sm text-[#49635A]">
              Automatically send emails to both partners before a Planned dream’s target date.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveReminders} className="space-y-5" noValidate>
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-3 rounded-2xl border border-[#173D32]/10 bg-white/80 p-4 sm:p-5 lg:col-span-7">
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-semibold text-[#173D32]">
                <span>Enable email reminders for me</span>
                <input
                  type="checkbox"
                  checked={dreamRemindersEnabled}
                  onChange={(e) => {
                    setDreamRemindersEnabled(e.target.checked);
                    setReminderErrors({});
                  }}
                  className="h-4 w-4 accent-[#8B2838]"
                />
              </label>

              <div>
                <label
                  htmlFor="reminder-email"
                  className="block text-xs font-semibold text-[#173D32]"
                >
                  Your reminder email
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#49635A]/60" />
                  <input
                    id="reminder-email"
                    type="email"
                    value={reminderEmail}
                    onChange={(e) => {
                      setReminderEmail(e.target.value);
                      if (reminderErrors.reminderEmail) {
                        setReminderErrors((prev) => ({ ...prev, reminderEmail: undefined }));
                      }
                    }}
                    placeholder="you@example.com"
                    maxLength={160}
                    className="min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white py-2.5 pr-3.5 pl-9 text-sm text-[#173D32]"
                  />
                </div>
                {reminderErrors.reminderEmail ? (
                  <p className="mt-1 text-xs text-[#8B2838]">{reminderErrors.reminderEmail}</p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-[#173D32]/10 bg-white/60 p-4 sm:p-5 lg:col-span-5">
              <div>
                <p className="text-xs font-semibold tracking-[0.08em] text-[#49635A] uppercase">
                  Partner status
                </p>
                {partnerProfile ? (
                  <div className="mt-2.5 space-y-1">
                    <p className="text-sm font-semibold text-[#173D32]">
                      {partnerProfile.nickname} ({partnerProfile.partnerLabel})
                    </p>
                    {partnerProfile.dreamRemindersEnabled && partnerProfile.reminderEmail ? (
                      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#173D32]">
                        <Check className="h-3.5 w-3.5 text-[#173D32]" />
                        Ready · {partnerProfile.reminderEmail}
                      </p>
                    ) : (
                      <p className="text-xs text-[#49635A]">
                        Not enabled yet. Ask {partnerProfile.nickname} to turn on reminders in their
                        Settings.
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[#49635A]">
                    Once your partner joins, they can add their reminder email here too.
                  </p>
                )}
              </div>
              <p className="mt-4 border-t border-[#173D32]/10 pt-3 text-[11px] leading-relaxed text-[#49635A]">
                Powered by the included GitHub Actions Reminder Agent (free with Gmail SMTP) or
                optional Firebase Cloud Functions.
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#173D32]">
              When to remind (shared for both partners)
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {REMINDER_DAY_OPTIONS.map((opt) => {
                const active = reminderDaysBefore.includes(opt.days);
                return (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => toggleReminderDay(opt.days)}
                    aria-pressed={active}
                    className={`min-h-[40px] rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                        : 'border-[#173D32]/15 bg-white text-[#173D32] hover:bg-[#F8F0DF]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {reminderErrors.reminderDaysBefore ? (
              <p className="mt-1.5 text-xs text-[#8B2838]">{reminderErrors.reminderDaysBefore}</p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-[#49635A]">
              Only <strong className="font-semibold text-[#173D32]">Planned</strong> dreams with a
              target date trigger reminders. Each milestone sends at most once.
            </p>
            <button
              type="submit"
              disabled={savingReminders}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-5 py-2 text-sm font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {savingReminders ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Reminder Settings'
              )}
            </button>
          </div>
        </form>
      </section>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Profile Form */}
        <section className="paper-card rounded-3xl p-6 sm:p-8 lg:col-span-7">
          <h2 className="font-serif-editorial text-2xl font-semibold text-[#173D32]">
            Your Scrapbook Profile
          </h2>

          <form onSubmit={handleSaveProfile} className="mt-6 space-y-5" noValidate>
            <div className="flex items-center gap-4 rounded-2xl border border-[#173D32]/10 bg-white/80 p-4">
              <PartnerAvatar
                src={avatarUrl}
                name={nickname || displayName || 'W'}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <p className="font-serif-editorial truncate text-xl font-semibold text-[#173D32]">
                  {nickname.trim() || displayName.trim() || 'Your Nickname'}
                </p>
                <p className="text-xs text-[#49635A]">
                  {displayName.trim() || 'Display Name'} · {partnerLabel}
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-display" className="block text-xs font-semibold text-[#173D32]">
                  Display Name
                </label>
                <input
                  id="set-display"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={80}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                />
                {errors.displayName ? (
                  <p className="mt-1 text-xs text-[#8B2838]">{errors.displayName}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="set-nick" className="block text-xs font-semibold text-[#173D32]">
                  Nickname
                </label>
                <input
                  id="set-nick"
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength={40}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                />
                {errors.nickname ? (
                  <p className="mt-1 text-xs text-[#8B2838]">{errors.nickname}</p>
                ) : null}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[#173D32]">
                Avatar Photo (Optional)
              </span>
              <ImageUploadField
                coupleId={couple.id}
                uid={currentUserProfile.uid}
                value={avatarUrl}
                onChange={setAvatarUrl}
                onUploadingChange={setAvatarUploading}
                disabled={saving}
                maxDimension={360}
                cropShape="round"
                aspectPreset="1:1"
                allowAspectSwitch={false}
              />
              {errors.avatarUrl ? (
                <p className="mt-1 text-xs text-[#8B2838]">{errors.avatarUrl}</p>
              ) : null}
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#173D32]">Partner Label</span>
              <div className="mt-1.5 grid grid-cols-2 gap-3">
                {(['Him', 'Her'] as PartnerLabel[]).map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setPartnerLabel(label)}
                    className={`min-h-[44px] rounded-xl border text-sm font-semibold transition-colors ${
                      partnerLabel === label
                        ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                        : 'border-[#173D32]/15 bg-white text-[#173D32]'
                    }`}
                  >
                    {label} ({label === 'Him' ? 'His Wishes' : 'Her Wishes'})
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving || avatarUploading}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#173D32] px-6 py-2.5 text-sm font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Profile Changes'
              )}
            </button>
          </form>
        </section>

        {/* Couple Space Panel */}
        <aside className="paper-card flex flex-col justify-between rounded-3xl p-6 sm:p-8 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2.5 text-[#8B2838]">
              <Users className="h-5 w-5" />
              <span className="text-xs font-semibold tracking-[0.14em] uppercase">
                Our Private Couple Space
              </span>
            </div>

            <h2 className="font-serif-editorial mt-2 text-2xl font-semibold text-[#173D32]">
              {couple.memberIds.length === 2
                ? 'Two hearts connected'
                : 'Waiting for your partner'}
            </h2>

            <div className="mt-5 space-y-3">
              <div className="flex items-center gap-3 rounded-2xl border border-[#173D32]/10 bg-white p-3.5">
                <PartnerAvatar
                  src={currentUserProfile.avatarUrl}
                  name={currentUserProfile.nickname}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#173D32]">
                    {currentUserProfile.nickname} (You)
                  </p>
                  <p className="text-xs text-[#49635A]">
                    {currentUserProfile.displayName} · {currentUserProfile.partnerLabel}
                  </p>
                </div>
              </div>

              {partnerProfile ? (
                <div className="flex items-center gap-3 rounded-2xl border border-[#173D32]/10 bg-white p-3.5">
                  <PartnerAvatar
                    src={partnerProfile.avatarUrl}
                    name={partnerProfile.nickname}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#173D32]">
                      {partnerProfile.nickname}
                    </p>
                    <p className="text-xs text-[#49635A]">
                      {partnerProfile.displayName} · {partnerProfile.partnerLabel}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#173D32]/25 bg-white/60 p-4 text-sm text-[#49635A]">
                  Your partner has not joined yet. Share your one-time invitation code below.
                </div>
              )}
            </div>

            {couple.memberIds.length === 1 ? (
              <div className="mt-6 rounded-2xl border border-[#173D32]/12 bg-white p-5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#173D32]">
                  <KeyRound className="h-4 w-4 text-[#8B2838]" />
                  One-Time Invitation Code
                </div>

                {loadingInvite ? (
                  <p className="mt-3 text-xs text-[#49635A]">Checking invitation status...</p>
                ) : couple.activeInviteCode ? (
                  <>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#173D32]/15 bg-[#FCF8EF] px-3.5 py-2.5">
                      <code className="font-mono text-base font-bold tracking-[0.16em] text-[#173D32]">
                        {couple.activeInviteCode}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#173D32] px-3.5 py-2 text-xs font-semibold text-[#F8F0DF] hover:bg-[#102B23] whitespace-nowrap shrink-0"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#D5B56E]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                    {activeInvite?.expiresAt ? (
                      <p className="mt-2 text-xs text-[#49635A]">
                        Expires{' '}
                        {activeInvite.expiresAt.toDate().toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </p>
                    ) : null}

                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleRegenerate}
                        disabled={inviteBusy}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#173D32]/15 bg-white px-3 py-2 text-xs font-semibold text-[#173D32] hover:bg-[#F8F0DF] disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Regenerate
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRevoke(true)}
                        disabled={inviteBusy}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#8B2838]/20 bg-white px-3.5 py-2 text-xs font-semibold text-[#8B2838] hover:bg-[#8B2838]/8 disabled:opacity-50"
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        Revoke
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="mt-3">
                    <p className="text-xs text-[#49635A]">
                      No active invite code right now. Generate a fresh one valid for 7 days.
                    </p>
                    <button
                      type="button"
                      onClick={handleRegenerate}
                      disabled={inviteBusy}
                      className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#173D32] px-4 py-2 text-xs font-semibold text-[#F8F0DF] hover:bg-[#102B23] disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Generate New Invite Code
                    </button>
                  </div>
                )}
              </div>
            ) : null}

            {canLeave ? (
              <div className="mt-4 rounded-2xl border border-[#8B2838]/15 bg-[#8B2838]/[0.03] p-5">
                <p className="text-xs font-semibold text-[#173D32]">
                  Have a code from your partner instead?
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#49635A]">
                  Since nobody else has joined this space yet, you can leave it to enter your
                  partner’s 10-character invitation code.
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmLeaveSpace(true)}
                  disabled={leavingSpace || inviteBusy}
                  className="mt-3.5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#8B2838]/25 bg-white px-4 py-2 text-xs font-semibold text-[#8B2838] transition-colors hover:bg-[#8B2838] hover:text-white disabled:opacity-50"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Leave Space &amp; Join Partner’s Space
                </button>
              </div>
            ) : null}
          </div>

          <p className="mt-6 border-t border-[#173D32]/10 pt-4 text-xs leading-relaxed text-[#49635A]">
            Each couple space holds at most two partners. Secret Gifts remain strictly private to
            your account.
          </p>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmRevoke}
        title="Revoke invitation code?"
        description="Your current 10-character invitation code will immediately stop working. You can generate a new one anytime."
        confirmLabel="Revoke Code"
        busy={inviteBusy}
        onConfirm={handleRevoke}
        onCancel={() => setConfirmRevoke(false)}
      />

      <ConfirmDialog
        open={confirmLeaveSpace}
        title="Leave this solo space?"
        description="This deletes your empty 1-person space and cancels its invite code, taking you back to enter your partner’s invitation code."
        confirmLabel="Leave Space"
        busy={leavingSpace}
        onConfirm={handleLeaveSpace}
        onCancel={() => setConfirmLeaveSpace(false)}
      />
    </div>
  );
};
