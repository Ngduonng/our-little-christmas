import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Clock,
  Feather,
  Heart,
  Loader2,
  Lock,
  Mail,
  MailOpen,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { APP_ASSETS } from '../constants/assets';
import { getFriendlyErrorMessage } from '../lib/firebase';
import {
  createLoveNote,
  deleteLoveNote,
  fetchLoveNoteContent,
  markLoveNoteAsRead,
} from '../lib/firestoreService';
import type { LoveNote, LoveNoteEnvelope, UserProfile } from '../types/models';
import {
  getNextChristmasUnlockDate,
  getUnlockCountdown,
  isLoveNoteLocked,
  validateLoveNoteInput,
} from '../utils/wishbook';
import { ConfirmDialog } from './ConfirmDialog';
import { AnimatedEnvelope } from './AnimatedEnvelope';
import { ResilientImage } from './ResilientImage';
import { useToast } from './ToastProvider';

interface LoveNotesViewProps {
  coupleId: string;
  currentUserProfile: UserProfile;
  partnerProfile: UserProfile | null;
  envelopes: LoveNoteEnvelope[];
  loading: boolean;
}

type SealOption = 'now' | 'christmas' | 'custom';

export const LoveNotesView: React.FC<LoveNotesViewProps> = ({
  coupleId,
  currentUserProfile,
  partnerProfile,
  envelopes,
  loading,
}) => {
  const { showToast } = useToast();
  const prefersReducedMotion = useReducedMotion();
  const [boxTab, setBoxTab] = useState<'inbox' | 'sent'>('inbox');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Compose modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [sealOption, setSealOption] = useState<SealOption>('now');
  const [customUnlockDate, setCustomUnlockDate] = useState('');
  const [composeErrors, setComposeErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);

  // Reading modal (interactive wax-seal envelope opening animation)
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [openedNote, setOpenedNote] = useState<LoveNote | null>(null);
  const [envelopeStage, setEnvelopeStage] = useState<'sealed' | 'breaking' | 'revealed'>('sealed');
  const envelopeTimerRef = useRef<number | null>(null);

  // Delete confirmation (sender only)
  const [deletingEnvelope, setDeletingEnvelope] = useState<LoveNoteEnvelope | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    return () => {
      if (envelopeTimerRef.current) {
        window.clearTimeout(envelopeTimerRef.current);
      }
    };
  }, []);

  const closeOpenedNote = () => {
    if (envelopeTimerRef.current) {
      window.clearTimeout(envelopeTimerRef.current);
      envelopeTimerRef.current = null;
    }
    setOpenedNote(null);
    setEnvelopeStage('sealed');
  };

  const handleBreakWaxSeal = () => {
    if (envelopeStage !== 'sealed') return;
    if (prefersReducedMotion) {
      setEnvelopeStage('revealed');
      return;
    }
    setEnvelopeStage('breaking');
    envelopeTimerRef.current = window.setTimeout(() => {
      setEnvelopeStage('revealed');
    }, 620);
  };

  const inbox = useMemo(
    () => envelopes.filter((e) => e.recipientId === currentUserProfile.uid),
    [envelopes, currentUserProfile.uid]
  );

  const sent = useMemo(
    () => envelopes.filter((e) => e.senderId === currentUserProfile.uid),
    [envelopes, currentUserProfile.uid]
  );

  const unreadCount = useMemo(
    () => inbox.filter((e) => !e.isRead).length,
    [inbox]
  );

  const displayedList = boxTab === 'inbox' ? inbox : sent;

  const openCompose = () => {
    setTitle('');
    setContent('');
    setSealOption('now');
    setCustomUnlockDate('');
    setComposeErrors({});
    setComposeOpen(true);
  };

  const handleSendNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerProfile) {
      showToast('Your partner needs to join your space before you can send letters.', 'info');
      return;
    }

    const errs = validateLoveNoteInput({ title, content });
    let unlockAt: Date | null = null;

    if (sealOption === 'christmas') {
      unlockAt = getNextChristmasUnlockDate(new Date());
    } else if (sealOption === 'custom') {
      if (!customUnlockDate) {
        errs.title = errs.title ?? '';
        setComposeErrors({ ...errs, unlockAt: 'Please select an unlock date and time.' });
        return;
      }
      const parsed = new Date(customUnlockDate);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        setComposeErrors({ ...errs, unlockAt: 'Unlock date must be in the future.' });
        return;
      }
      unlockAt = parsed;
    }

    setComposeErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSending(true);
    try {
      await createLoveNote({
        coupleId,
        senderId: currentUserProfile.uid,
        recipientId: partnerProfile.uid,
        title,
        content,
        unlockAt,
      });
      setComposeOpen(false);
      setBoxTab('sent');
      showToast(
        unlockAt
          ? 'Your love letter has been wax-sealed until the reveal date.'
          : 'Love letter delivered to your partner.'
      );
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const handleOpenEnvelope = async (envelope: LoveNoteEnvelope) => {
    const unlockMs = envelope.unlockAt?.toMillis() ?? null;
    if (isLoveNoteLocked(unlockMs, currentUserProfile.uid, envelope.recipientId, Date.now())) {
      showToast('This letter is wax-sealed until its reveal time.', 'info');
      return;
    }

    setOpeningId(envelope.id);
    try {
      const fullNote = await fetchLoveNoteContent(envelope.id);
      if (!fullNote) {
        showToast('Could not open this letter.', 'error');
        return;
      }
      setEnvelopeStage(prefersReducedMotion ? 'revealed' : 'sealed');
      setOpenedNote(fullNote);

      if (fullNote.recipientId === currentUserProfile.uid && !fullNote.isRead) {
        await markLoveNoteAsRead(fullNote.id);
      }
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setOpeningId(null);
    }
  };

  const handleDeleteNote = async () => {
    if (!deletingEnvelope) return;
    setDeleteBusy(true);
    try {
      await deleteLoveNote(deletingEnvelope.id);
      if (openedNote?.id === deletingEnvelope.id) setOpenedNote(null);
      setDeletingEnvelope(null);
      showToast('Letter removed.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const formatDateTime = (ms: number) =>
    new Date(ms).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-[#173D32]/12 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#8B2838] uppercase">
            Wax-Sealed Correspondence
          </p>
          <h1 className="font-serif-editorial mt-1 text-4xl font-semibold text-[#173D32]">
            Love Notes
          </h1>
          <p className="mt-1 text-sm text-[#49635A]">
            Exchange Christmas letters — open them right away, or seal them at the database layer
            until December 25.
          </p>
        </div>

        <button
          type="button"
          onClick={openCompose}
          disabled={!partnerProfile}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#8B2838] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#74202E] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Feather className="h-4 w-4" />
          Write a Love Note
        </button>
      </header>

      {!partnerProfile ? (
        <div className="paper-card rounded-2xl p-5 text-sm text-[#49635A]">
          Invite your partner to join your couple space before sending your first sealed Christmas
          letter.
        </div>
      ) : null}

      {/* Mailbox Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setBoxTab('inbox')}
          className={`min-h-[44px] rounded-xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            boxTab === 'inbox'
              ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
              : 'border-[#173D32]/15 bg-white text-[#173D32] hover:bg-[#F8F0DF]'
          }`}
        >
          Inbox ({inbox.length})
          {unreadCount > 0 ? ` · ${unreadCount} unread` : ''}
        </button>
        <button
          type="button"
          onClick={() => setBoxTab('sent')}
          className={`min-h-[44px] rounded-xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            boxTab === 'sent'
              ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
              : 'border-[#173D32]/15 bg-white text-[#173D32] hover:bg-[#F8F0DF]'
          }`}
        >
          Sent ({sent.length})
        </button>
      </div>

      {/* Letters Grid */}
      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="paper-card h-56 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : displayedList.length === 0 ? (
        <div className="paper-card mx-auto max-w-xl rounded-3xl p-8 text-center sm:p-10">
          <div className="mx-auto w-56 overflow-hidden rounded-2xl">
            <ResilientImage
              src={APP_ASSETS.waxSealLetter}
              alt="Ivory envelope sealed with burgundy wax stamp"
              fallbackKind="letter"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <h2 className="font-serif-editorial mt-5 text-2xl font-semibold text-[#173D32]">
            A little letter is waiting to be written.
          </h2>
          {partnerProfile ? (
            <button
              type="button"
              onClick={openCompose}
              className="mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#8B2838] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#74202E]"
            >
              <Feather className="h-4 w-4" />
              Compose a Letter
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {displayedList.map((env) => {
            const unlockMs = env.unlockAt?.toMillis() ?? null;
            const locked = isLoveNoteLocked(
              unlockMs,
              currentUserProfile.uid,
              env.recipientId,
              nowMs
            );
            const countdown = unlockMs ? getUnlockCountdown(unlockMs, nowMs) : null;
            const isInbox = env.recipientId === currentUserProfile.uid;
            const isUnread = isInbox && !env.isRead;
            const isOpening = openingId === env.id;

            return (
              <article
                key={env.id}
                className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border p-6 transition-transform duration-150 ${
                  locked
                    ? 'border-[#D5B56E]/55 bg-[#173D32] text-[#F8F0DF]'
                    : 'paper-card hover:-translate-y-0.5'
                }`}
              >
                <div>
                  {/* Envelope Top Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-full ${
                        locked
                          ? 'border border-[#D5B56E]/50 bg-[#8B2838] text-[#F8F0DF]'
                          : isUnread
                            ? 'bg-[#8B2838]/12 text-[#8B2838]'
                            : 'bg-[#173D32]/8 text-[#173D32]'
                      }`}
                    >
                      {locked ? (
                        <Lock className="h-5 w-5" />
                      ) : isUnread ? (
                        <Mail className="h-5 w-5" />
                      ) : (
                        <MailOpen className="h-5 w-5" />
                      )}
                    </div>

                    <span
                      className={`text-xs font-medium ${
                        locked
                          ? 'text-[#D5B56E]'
                          : isUnread
                            ? 'font-semibold text-[#8B2838]'
                            : 'text-[#49635A]'
                      }`}
                    >
                      {locked
                        ? 'Wax-Sealed'
                        : isInbox
                          ? env.isRead
                            ? 'Opened'
                            : 'Unread'
                          : env.isRead
                            ? 'Read by partner'
                            : 'Delivered'}
                    </span>
                  </div>

                  <h3
                    className={`font-serif-editorial mt-5 text-2xl font-semibold leading-snug ${
                      locked ? 'text-[#F8F0DF]' : 'text-[#173D32]'
                    }`}
                  >
                    {env.title}
                  </h3>

                  <p
                    className={`mt-1.5 text-xs ${
                      locked ? 'text-[#F8F0DF]/75' : 'text-[#49635A]'
                    }`}
                  >
                    {isInbox
                      ? `From ${partnerProfile?.nickname ?? 'Your Partner'}`
                      : `To ${partnerProfile?.nickname ?? 'Your Partner'}`}
                    {env.createdAt
                      ? ` · ${env.createdAt.toDate().toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}`
                      : ''}
                  </p>

                  {locked && unlockMs && countdown ? (
                    <div className="mt-5 rounded-xl border border-[#D5B56E]/30 bg-[#102B23]/70 p-3.5 text-xs">
                      <p className="inline-flex items-center gap-1.5 font-semibold text-[#D5B56E]">
                        <Clock className="h-3.5 w-3.5" />
                        Opens in {countdown.days}d {countdown.hours}h {countdown.minutes}m
                      </p>
                      <p className="mt-1 text-[#F8F0DF]/75">
                        Unlocks {formatDateTime(unlockMs)}
                      </p>
                    </div>
                  ) : unlockMs && !isInbox && nowMs < unlockMs ? (
                    <p className="mt-3 text-xs text-[#8B2838]">
                      Sealed for your partner until {formatDateTime(unlockMs)}
                    </p>
                  ) : null}
                </div>

                <div
                  className={`mt-6 flex items-center justify-between gap-2 border-t pt-4 ${
                    locked ? 'border-[#F8F0DF]/15' : 'border-[#173D32]/10'
                  }`}
                >
                  {locked ? (
                    <span className="text-xs italic text-[#F8F0DF]/75">
                      Protected until reveal time
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleOpenEnvelope(env)}
                      disabled={isOpening}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-4 py-2 text-xs font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] disabled:opacity-60"
                    >
                      {isOpening ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Opening...
                        </>
                      ) : (
                        <>
                          <MailOpen className="h-3.5 w-3.5 text-[#D5B56E]" />
                          Open Envelope
                        </>
                      )}
                    </button>
                  )}

                  {env.senderId === currentUserProfile.uid ? (
                    <button
                      type="button"
                      onClick={() => setDeletingEnvelope(env)}
                      aria-label={`Delete letter "${env.title}"`}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-[#8B2838] hover:bg-[#8B2838]/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Interactive Wax-Seal Envelope Opening Modal */}
      <AnimatePresence>
        {openedNote ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="opened-letter-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeOpenedNote}
              className="absolute inset-0 bg-[#102B23]/70 backdrop-blur-xs"
            />

            <AnimatePresence mode="wait">
              {envelopeStage !== 'revealed' ? (
                <motion.div
                  key="sealed-envelope"
                  initial={{ opacity: 0, scale: 0.94, y: 14 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: -12 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 w-full max-w-lg"
                >
                  <div className="relative overflow-hidden rounded-3xl border border-[#D5B56E]/55 bg-[#F6ECD7] shadow-2xl">
                    {/* Close button */}
                    <button
                      type="button"
                      onClick={closeOpenedNote}
                      aria-label="Close envelope"
                      className="absolute top-3.5 right-3.5 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-[#173D32] hover:bg-white"
                    >
                      <X className="h-5 w-5" />
                    </button>

                    {/* Envelope Top Flap */}
                    <div
                      className="relative h-44 w-full sm:h-48"
                      style={{ perspective: '900px' }}
                    >
                      <motion.div
                        aria-hidden="true"
                        animate={
                          envelopeStage === 'breaking'
                            ? { rotateX: -165, opacity: 0.55 }
                            : { rotateX: 0, opacity: 1 }
                        }
                        transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
                        style={{
                          transformOrigin: 'top center',
                          clipPath: 'polygon(0 0, 100% 0, 50% 94%)',
                        }}
                        className="absolute inset-x-0 top-0 z-10 h-full bg-gradient-to-b from-[#EDE0C6] to-[#F8F0DF] shadow-md"
                      />

                      {/* Subtle gold envelope seam line */}
                      <div
                        aria-hidden="true"
                        style={{ clipPath: 'polygon(0 0, 50% 94%, 100% 0, 100% 3%, 50% 97%, 0 3%)' }}
                        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-full bg-[#D5B56E]/45"
                      />

                      {/* Interactive Wax Seal Stamp */}
                      <div className="absolute inset-x-0 bottom-0 z-20 flex translate-y-1/2 justify-center">
                        <button
                          type="button"
                          onClick={handleBreakWaxSeal}
                          aria-label="Break wax seal to read letter"
                          className="group relative flex h-20 w-20 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#173D32]"
                        >
                          {envelopeStage === 'breaking' ? (
                            <>
                              <motion.span
                                aria-hidden="true"
                                initial={{ x: 0, rotate: 0, opacity: 1 }}
                                animate={{ x: -22, rotate: -18, opacity: 0 }}
                                transition={{ duration: 0.45, ease: 'easeOut' }}
                                style={{ clipPath: 'inset(0 50% 0 0)' }}
                                className="absolute inset-0 rounded-full border-2 border-[#D5B56E]/60 bg-[#8B2838] shadow-lg"
                              />
                              <motion.span
                                aria-hidden="true"
                                initial={{ x: 0, rotate: 0, opacity: 1 }}
                                animate={{ x: 22, rotate: 18, opacity: 0 }}
                                transition={{ duration: 0.45, ease: 'easeOut' }}
                                style={{ clipPath: 'inset(0 0 0 50%)' }}
                                className="absolute inset-0 rounded-full border-2 border-[#D5B56E]/60 bg-[#8B2838] shadow-lg"
                              />
                            </>
                          ) : (
                            <motion.span
                              whileHover={{ scale: 1.06 }}
                              whileTap={{ scale: 0.94 }}
                              className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#D5B56E]/70 bg-gradient-to-br from-[#9F3042] via-[#8B2838] to-[#6E1E2B] text-[#F8F0DF] shadow-xl"
                            >
                              <Heart className="h-7 w-7 fill-[#D5B56E]/30 text-[#D5B56E]" />
                            </motion.span>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Envelope Front Pocket */}
                    <div className="px-6 pt-14 pb-8 text-center sm:px-8">
                      <p className="text-xs font-semibold tracking-[0.16em] text-[#8B2838] uppercase">
                        {openedNote.senderId === currentUserProfile.uid
                          ? `To ${partnerProfile?.nickname ?? 'Your Partner'}`
                          : `From ${partnerProfile?.nickname ?? 'Your Partner'}`}
                      </p>
                      <h2
                        id="opened-letter-title"
                        className="font-serif-editorial mt-2 text-3xl font-semibold text-[#173D32]"
                      >
                        {openedNote.title}
                      </h2>
                      <p className="mt-3 text-xs text-[#49635A]">
                        {envelopeStage === 'breaking'
                          ? 'Unfolding your letter...'
                          : 'Tap the burgundy wax seal to break open your letter'}
                      </p>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="revealed-stationery"
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 28, scale: 0.96 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 16, scale: 0.97 }}
                  transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                  className="stationery-lined relative z-10 max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#D5B56E]/55 p-6 pl-10 shadow-2xl sm:p-10 sm:pl-14"
                >
                  <div className="flex items-start justify-between gap-4 border-b border-[#173D32]/12 pb-5">
                    <div>
                      <p className="text-xs font-semibold tracking-[0.16em] text-[#8B2838] uppercase">
                        {openedNote.senderId === currentUserProfile.uid
                          ? `Letter to ${partnerProfile?.nickname ?? 'Your Partner'}`
                          : `From ${partnerProfile?.nickname ?? 'Your Partner'}`}
                      </p>
                      <h2
                        id="opened-letter-title"
                        className="font-serif-editorial mt-1.5 text-3xl font-semibold text-[#173D32] sm:text-4xl"
                      >
                        {openedNote.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={closeOpenedNote}
                      aria-label="Close letter"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#49635A] hover:bg-[#173D32]/8"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="mt-6">
                    <AnimatedEnvelope title={openedNote.title} message={openedNote.content} open={envelopeStage === "revealed"} />
                  </div>

                  <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-[#173D32]/12 pt-5 text-xs text-[#49635A]">
                    <span>
                      Written{' '}
                      {openedNote.createdAt
                        ? formatDateTime(openedNote.createdAt.toMillis())
                        : 'just now'}
                    </span>
                    <span className="font-serif-editorial text-base italic text-[#8B2838]">
                      With all my heart ♡
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Compose Love Note Modal */}
      <AnimatePresence>
        {composeOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="compose-letter-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !sending && setComposeOpen(false)}
              className="absolute inset-0 bg-[#102B23]/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="paper-card relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl p-6 sm:p-7"
            >
              <div className="flex items-center justify-between gap-4">
                <h2
                  id="compose-letter-title"
                  className="font-serif-editorial text-3xl font-semibold text-[#173D32]"
                >
                  Write to {partnerProfile?.nickname ?? 'Your Partner'}
                </h2>
                <button
                  type="button"
                  onClick={() => !sending && setComposeOpen(false)}
                  aria-label="Close compose letter modal"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#49635A] hover:bg-[#173D32]/8"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSendNote} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="note-title" className="block text-xs font-semibold text-[#173D32]">
                    Letter Subject *
                  </label>
                  <input
                    id="note-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. For Christmas Morning by the Tree"
                    maxLength={140}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                  />
                  {composeErrors.title ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{composeErrors.title}</p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="note-content"
                    className="block text-xs font-semibold text-[#173D32]"
                  >
                    Your Letter *
                  </label>
                  <textarea
                    id="note-content"
                    rows={6}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Write something warm they will treasure..."
                    maxLength={5000}
                    className="mt-1.5 w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-3 text-sm leading-relaxed text-[#173D32]"
                  />
                  {composeErrors.content ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{composeErrors.content}</p>
                  ) : null}
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#173D32]">
                    Delivery &amp; Wax Seal
                  </span>
                  <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
                    {[
                      { id: 'now' as SealOption, label: 'Open Right Away' },
                      { id: 'christmas' as SealOption, label: 'Seal Until Dec 25' },
                      { id: 'custom' as SealOption, label: 'Custom Unlock Date' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSealOption(opt.id)}
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                          sealOption === opt.id
                            ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                            : 'border-[#173D32]/15 bg-white text-[#173D32]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {sealOption === 'christmas' ? (
                    <p className="mt-2 text-xs text-[#49635A]">
                      Sealed until{' '}
                      {formatDateTime(getNextChristmasUnlockDate(new Date()).getTime())}. Enforced
                      at the database layer so it cannot be opened early.
                    </p>
                  ) : null}

                  {sealOption === 'custom' ? (
                    <div className="mt-2.5">
                      <label htmlFor="note-unlock-custom" className="sr-only">
                        Custom unlock date and time
                      </label>
                      <input
                        id="note-unlock-custom"
                        type="datetime-local"
                        value={customUnlockDate}
                        onChange={(e) => setCustomUnlockDate(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2 text-sm text-[#173D32]"
                      />
                      {composeErrors.unlockAt ? (
                        <p className="mt-1 text-xs text-[#8B2838]">{composeErrors.unlockAt}</p>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setComposeOpen(false)}
                    disabled={sending}
                    className="min-h-[44px] rounded-xl border border-[#173D32]/15 bg-white px-4 py-2 text-sm font-medium text-[#173D32]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#8B2838] px-5 py-2 text-sm font-semibold text-white hover:bg-[#74202E] disabled:opacity-60"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Sealing...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        {sealOption === 'now' ? 'Send Love Note' : 'Seal & Send'}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deletingEnvelope)}
        title="Delete this letter?"
        description={
          deletingEnvelope
            ? `Permanently delete "${deletingEnvelope.title}"? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Letter"
        busy={deleteBusy}
        onConfirm={handleDeleteNote}
        onCancel={() => setDeletingEnvelope(null)}
      />
    </div>
  );
};
