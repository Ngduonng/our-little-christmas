import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Calendar,
  ExternalLink,
  Gift,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { APP_ASSETS } from '../constants/assets';
import { getFriendlyErrorMessage } from '../lib/firebase';
import {
  createSecretGift,
  deleteSecretGift,
  updateSecretGift,
} from '../lib/firestoreService';
import {
  SECRET_GIFT_STATUSES,
  type SecretGift,
  type SecretGiftStatus,
} from '../types/models';
import {
  formatDisplayDate,
  formatVnd,
  summarizeSecretGifts,
  validateSecretGiftInput,
} from '../utils/wishbook';
import { ConfirmDialog } from './ConfirmDialog';
import { ChristmasGiftReveal } from './ChristmasGiftReveal';
import { ImageUploadField } from './ImageUploadField';
import { ResilientImage } from './ResilientImage';
import { useToast } from './ToastProvider';

interface SecretGiftsViewProps {
  uid: string;
  coupleId: string;
  gifts: SecretGift[];
  loading: boolean;
}

export const SecretGiftsView: React.FC<SecretGiftsViewProps> = ({
  uid,
  coupleId,
  gifts,
  loading,
}) => {
  const { showToast } = useToast();
  const prefersReducedMotion = useReducedMotion();
  const [statusFilter, setStatusFilter] = useState<SecretGiftStatus | 'All'>('All');

  // Detail modal with gift-unwrapping ribbon animation
  const [inspectedGift, setInspectedGift] = useState<SecretGift | null>(null);
  const [isUnwrapped, setIsUnwrapped] = useState(false);
  const unwrapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (unwrapTimerRef.current) window.clearTimeout(unwrapTimerRef.current);
    };
  }, []);

  const openGiftDetail = (gift: SecretGift) => {
    if (unwrapTimerRef.current) window.clearTimeout(unwrapTimerRef.current);
    setInspectedGift(gift);
    if (prefersReducedMotion) {
      setIsUnwrapped(true);
    } else {
      setIsUnwrapped(false);
      unwrapTimerRef.current = window.setTimeout(() => {
        setIsUnwrapped(true);
      }, 240);
    }
  };

  const closeGiftDetail = () => {
    if (unwrapTimerRef.current) window.clearTimeout(unwrapTimerRef.current);
    setInspectedGift(null);
    setIsUnwrapped(false);
  };

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGift, setEditingGift] = useState<SecretGift | null>(null);
  const [giftName, setGiftName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageUploading, setImageUploading] = useState(false);
  const [productUrl, setProductUrl] = useState('');
  const [personalNote, setPersonalNote] = useState('');
  const [plannedBudget, setPlannedBudget] = useState('');
  const [status, setStatus] = useState<SecretGiftStatus>('Planning');
  const [expectedGiftDate, setExpectedGiftDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Delete dialog
  const [deletingGift, setDeletingGift] = useState<SecretGift | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const { filtered, summary } = useMemo(
    () => summarizeSecretGifts(gifts, statusFilter),
    [gifts, statusFilter]
  );

  const openNewModal = () => {
    setEditingGift(null);
    setGiftName('');
    setImageUrl('');
    setProductUrl('');
    setPersonalNote('');
    setPlannedBudget('');
    setStatus('Planning');
    setExpectedGiftDate('');
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (gift: SecretGift) => {
    setEditingGift(gift);
    setGiftName(gift.wishSnapshot.name);
    setImageUrl(gift.wishSnapshot.imageUrl);
    setProductUrl(gift.wishSnapshot.productUrl);
    setPersonalNote(gift.personalNote);
    setPlannedBudget(String(gift.plannedBudget || ''));
    setStatus(gift.status);
    setExpectedGiftDate(gift.expectedGiftDate);
    setErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateSecretGiftInput({
      giftName,
      imageUrl,
      productUrl,
      personalNote,
      plannedBudget,
      expectedGiftDate,
    });
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const budgetNum = Number(String(plannedBudget).replace(/[^\d]/g, '') || '0');
    setSaving(true);
    try {
      if (editingGift) {
        await updateSecretGift(uid, editingGift.id, {
          wishId: editingGift.wishId,
          wishSnapshot: {
            name: giftName,
            imageUrl,
            estimatedPrice: editingGift.wishSnapshot.estimatedPrice || budgetNum,
            productUrl,
          },
          personalNote,
          plannedBudget: budgetNum,
          status,
          expectedGiftDate,
        });
        showToast('Secret gift updated.');
      } else {
        await createSecretGift(uid, {
          coupleId,
          wishId: null,
          wishSnapshot: {
            name: giftName,
            imageUrl,
            estimatedPrice: budgetNum,
            productUrl,
          },
          personalNote,
          plannedBudget: budgetNum,
          status,
          expectedGiftDate,
        });
        showToast('Secret gift plan added privately.');
      }
      setModalOpen(false);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (gift: SecretGift, nextStatus: SecretGiftStatus) => {
    if (gift.status === nextStatus) return;
    try {
      await updateSecretGift(uid, gift.id, {
        wishId: gift.wishId,
        wishSnapshot: gift.wishSnapshot,
        personalNote: gift.personalNote,
        plannedBudget: gift.plannedBudget,
        status: nextStatus,
        expectedGiftDate: gift.expectedGiftDate,
      });
      showToast(`Status updated to ${nextStatus}.`);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleDelete = async () => {
    if (!deletingGift) return;
    setDeleteBusy(true);
    try {
      await deleteSecretGift(uid, deletingGift.id);
      setDeletingGift(null);
      showToast('Secret gift plan removed.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-[#173D32]/12 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.16em] text-[#8B2838] uppercase">
            <Lock className="h-3.5 w-3.5" />
            Private Vault · Visible Only to You
          </p>
          <h1 className="font-serif-editorial mt-1 text-4xl font-semibold text-[#173D32]">
            My Secret Gifts
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#49635A]">
            Stored in your private account subcollection and locked from your partner at the
            database layer. Plan surprises, track preparation status, and keep your budget organized.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#8B2838] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#74202E] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Secret Idea
        </button>
      </header>

      {/* Budget Summary & Status Filter */}
      <section className="grid gap-4 md:grid-cols-12">
        <div className="paper-card rounded-2xl p-5 md:col-span-5">
          <p className="text-xs font-medium text-[#49635A]">Total Planned Budget</p>
          <p className="font-serif-editorial tabular-nums mt-1 text-3xl font-semibold text-[#173D32]">
            {formatVnd(summary.totalPlannedBudget)}
          </p>
          <p className="tabular-nums mt-1 text-xs text-[#49635A]">
            {summary.totalCount} secret {summary.totalCount === 1 ? 'gift' : 'gifts'} ·{' '}
            {summary.countsByStatus.Ready} ready · {summary.countsByStatus.Gifted} gifted
          </p>
        </div>

        <div className="paper-card flex flex-col justify-center rounded-2xl p-5 md:col-span-7">
          <p className="text-xs font-medium text-[#49635A]">Filter by Preparation Stage</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(['All', ...SECRET_GIFT_STATUSES] as (SecretGiftStatus | 'All')[]).map((st) => {
              const count = st === 'All' ? summary.totalCount : summary.countsByStatus[st];
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                      : 'border-[#173D32]/15 bg-white text-[#173D32] hover:bg-[#F8F0DF]'
                  }`}
                >
                  {st} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Gift Cards */}
      {loading ? (
        <div className="grid gap-6 md:grid-cols-2">
          {[1, 2].map((n) => (
            <div key={n} className="paper-card h-48 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="paper-card mx-auto max-w-xl rounded-3xl p-8 text-center sm:p-10">
          <div className="mx-auto w-48 overflow-hidden rounded-2xl">
            <ResilientImage
              src={APP_ASSETS.emptyWishbookWreath}
              alt="Christmas wreath"
              fallbackKind="gift"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <h2 className="font-serif-editorial mt-5 text-2xl font-semibold text-[#173D32]">
            {gifts.length === 0
              ? 'Your secret Santa sleigh is empty.'
              : 'No secret gifts in this stage yet.'}
          </h2>
          <p className="mt-2 text-sm text-[#49635A]">
            Visit your partner’s wishlist and choose “Prepare a Secret Gift”, or add a surprise idea
            of your own here.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {filtered.map((gift) => (
            <article
              key={gift.id}
              className="paper-card flex flex-col overflow-hidden rounded-2xl sm:flex-row"
            >
              <button
                type="button"
                onClick={() => openGiftDetail(gift)}
                aria-label={`Open secret gift details for "${gift.wishSnapshot.name}"`}
                className="aspect-[4/3] w-full shrink-0 overflow-hidden bg-[#173D32]/5 text-left sm:aspect-auto sm:w-44"
              >
                <ResilientImage
                  src={gift.wishSnapshot.imageUrl}
                  alt={gift.wishSnapshot.name}
                  fallbackTitle={gift.wishSnapshot.name}
                  fallbackKind="gift"
                  className="h-full w-full object-cover transition-transform duration-200 hover:scale-[1.03]"
                />
              </button>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openGiftDetail(gift)}
                      className="font-serif-editorial text-left text-2xl font-semibold leading-snug text-[#173D32] hover:text-[#8B2838]"
                    >
                      {gift.wishSnapshot.name}
                    </button>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#49635A]">
                    <span className="tabular-nums font-semibold text-[#8B2838]">
                      Budget: {formatVnd(gift.plannedBudget)}
                    </span>
                    {gift.expectedGiftDate ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatDisplayDate(gift.expectedGiftDate)}
                        </span>
                      </>
                    ) : null}
                  </div>

                  {gift.personalNote ? (
                    <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[#49635A]">
                      {gift.personalNote}
                    </p>
                  ) : null}
                </div>

                <div className="mt-5 space-y-3 border-t border-[#173D32]/10 pt-4">
                  <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
                    {SECRET_GIFT_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleQuickStatusChange(gift, st)}
                        className={`min-h-[44px] rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:min-h-[38px] ${
                          gift.status === st
                            ? 'bg-[#173D32] text-[#F8F0DF]'
                            : 'bg-[#173D32]/6 text-[#49635A] hover:bg-[#173D32]/14 hover:text-[#173D32]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openGiftDetail(gift)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[#8B2838] underline-offset-4 hover:underline"
                    >
                      <Gift className="h-3.5 w-3.5" />
                      Unwrap Details
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(gift)}
                        aria-label={`Edit secret gift "${gift.wishSnapshot.name}"`}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-[#49635A] hover:bg-[#173D32]/8 hover:text-[#173D32]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingGift(gift)}
                        aria-label={`Delete secret gift "${gift.wishSnapshot.name}"`}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-[#8B2838] hover:bg-[#8B2838]/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Secret Gift Detail Modal with Gift-Unwrapping Ribbon Animation */}
      <AnimatePresence>
        {inspectedGift ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="secret-detail-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeGiftDetail}
              className="absolute inset-0 bg-[#102B23]/65 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="paper-card relative z-10 max-h-[90vh] w-full max-w-lg overflow-hidden rounded-3xl"
            >
              <ChristmasGiftReveal active={isUnwrapped} />
              {/* Subtle Ribbon Unwrapping Overlay */}
              <AnimatePresence>
                {!isUnwrapped ? (
                  <motion.div
                    key="gift-ribbon-wrap"
                    initial={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#F8F0DF]/75 backdrop-blur-[2px]"
                  >
                    {/* Vertical champagne-gold ribbon parting */}
                    <motion.div
                      initial={{ scaleY: 1, opacity: 1 }}
                      exit={{ scaleY: 0, opacity: 0 }}
                      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute inset-y-0 w-7 bg-gradient-to-r from-[#C6A259] via-[#E5CA88] to-[#C6A259] shadow-sm"
                    />
                    {/* Horizontal burgundy ribbon parting */}
                    <motion.div
                      initial={{ scaleX: 1, opacity: 1 }}
                      exit={{ scaleX: 0, opacity: 0 }}
                      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute inset-x-0 h-7 bg-gradient-to-b from-[#9B3041] via-[#8B2838] to-[#74202E] shadow-sm"
                    />
                    {/* Center ribbon knot */}
                    <motion.div
                      initial={{ scale: 0.9, opacity: 1 }}
                      exit={{ scale: 1.35, opacity: 0 }}
                      transition={{ duration: 0.38 }}
                      className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#D5B56E] bg-[#8B2838] text-[#F8F0DF] shadow-xl"
                    >
                      <Gift className="h-7 w-7 text-[#D5B56E]" />
                    </motion.div>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <div className="max-h-[90vh] overflow-y-auto">
                <div className="relative aspect-[4/3] w-full bg-[#173D32]/5">
                  <ResilientImage
                    src={inspectedGift.wishSnapshot.imageUrl}
                    alt={inspectedGift.wishSnapshot.name}
                    fallbackTitle={inspectedGift.wishSnapshot.name}
                    fallbackKind="gift"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={closeGiftDetail}
                    aria-label="Close secret gift details"
                    className="absolute top-3 right-3 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-[#102B23]/80 text-white hover:bg-[#102B23]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="p-6">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#49635A]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#8B2838]">
                      <Lock className="h-3.5 w-3.5" />
                      Private Plan
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#173D32]">{inspectedGift.status}</span>
                    {inspectedGift.expectedGiftDate ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatDisplayDate(inspectedGift.expectedGiftDate)}</span>
                      </>
                    ) : null}
                  </div>

                  <h2
                    id="secret-detail-title"
                    className="font-serif-editorial mt-2 text-3xl font-semibold text-[#173D32]"
                  >
                    {inspectedGift.wishSnapshot.name}
                  </h2>

                  <p className="tabular-nums mt-2 text-lg font-semibold text-[#8B2838]">
                    Planned Budget: {formatVnd(inspectedGift.plannedBudget)}
                  </p>

                  {inspectedGift.personalNote ? (
                    <div className="mt-4 rounded-2xl border border-[#D5B56E]/35 bg-white p-4">
                      <p className="text-xs font-semibold text-[#173D32]">Your Private Note</p>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#49635A]">
                        {inspectedGift.personalNote}
                      </p>
                    </div>
                  ) : null}

                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    {inspectedGift.wishSnapshot.productUrl ? (
                      <a
                        href={inspectedGift.wishSnapshot.productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-4 py-2.5 text-sm font-semibold text-[#F8F0DF] hover:bg-[#102B23]"
                      >
                        <ExternalLink className="h-4 w-4" />
                        Open Product Link
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        const target = inspectedGift;
                        closeGiftDetail();
                        openEditModal(target);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#173D32]/20 bg-white px-4 py-2.5 text-sm font-semibold text-[#173D32] hover:bg-[#F8F0DF]"
                    >
                      <Pencil className="h-4 w-4" />
                      Edit Plan
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Create / Edit Secret Gift Modal */}
      <AnimatePresence>
        {modalOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="secret-form-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !saving && setModalOpen(false)}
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
                  id="secret-form-title"
                  className="font-serif-editorial text-3xl font-semibold text-[#173D32]"
                >
                  {editingGift ? 'Edit Secret Gift' : 'New Secret Gift Plan'}
                </h2>
                <button
                  type="button"
                  onClick={() => !saving && setModalOpen(false)}
                  aria-label="Close secret gift form"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#49635A] hover:bg-[#173D32]/8"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSave} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="sg-name" className="block text-xs font-semibold text-[#173D32]">
                    Gift Name *
                  </label>
                  <input
                    id="sg-name"
                    type="text"
                    value={giftName}
                    onChange={(e) => setGiftName(e.target.value)}
                    placeholder="e.g. Engraved Fountain Pen"
                    maxLength={140}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                  />
                  {errors.giftName ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{errors.giftName}</p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="sg-budget"
                      className="block text-xs font-semibold text-[#173D32]"
                    >
                      Planned Budget (VND ₫)
                    </label>
                    <input
                      id="sg-budget"
                      type="number"
                      min="0"
                      step="1000"
                      value={plannedBudget}
                      onChange={(e) => setPlannedBudget(e.target.value)}
                      placeholder="1500000"
                      className="tabular-nums mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                    />
                    {errors.plannedBudget ? (
                      <p className="mt-1 text-xs text-[#8B2838]">{errors.plannedBudget}</p>
                    ) : null}
                  </div>

                  <div>
                    <label htmlFor="sg-date" className="block text-xs font-semibold text-[#173D32]">
                      Expected Gift Date
                    </label>
                    <input
                      id="sg-date"
                      type="date"
                      value={expectedGiftDate}
                      onChange={(e) => setExpectedGiftDate(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#173D32]">Status</span>
                  <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {SECRET_GIFT_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatus(st)}
                        className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                          status === st
                            ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                            : 'border-[#173D32]/15 bg-white text-[#173D32]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="sg-note" className="block text-xs font-semibold text-[#173D32]">
                    Personal Note
                  </label>
                  <textarea
                    id="sg-note"
                    rows={3}
                    value={personalNote}
                    onChange={(e) => setPersonalNote(e.target.value)}
                    placeholder="Where to buy, card message ideas, wrapping notes..."
                    maxLength={1200}
                    className="mt-1.5 w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                  />
                </div>

                <div>
                  <ImageUploadField coupleId={coupleId} uid={uid} visibility="private" onChange={setImageUrl} onUploadingChange={setImageUploading} disabled={saving} />
                  <label htmlFor="sg-img" className="block text-xs font-semibold text-[#173D32]">
                    Image URL (Optional)
                  </label>
                  <input
                    id="sg-img"
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://example.com/gift.jpg"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                  />
                  {errors.imageUrl ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{errors.imageUrl}</p>
                  ) : null}
                  {imageUrl.trim() ? (
                    <div className="mt-2.5 overflow-hidden rounded-xl border border-[#173D32]/12">
                      <ResilientImage
                        src={imageUrl}
                        alt="Secret gift preview"
                        fallbackTitle={giftName || 'Gift preview'}
                        fallbackKind="gift"
                        className="h-32 w-full object-cover"
                      />
                    </div>
                  ) : null}
                </div>

                <div>
                  <label htmlFor="sg-link" className="block text-xs font-semibold text-[#173D32]">
                    Product Link (Optional)
                  </label>
                  <input
                    id="sg-link"
                    type="url"
                    value={productUrl}
                    onChange={(e) => setProductUrl(e.target.value)}
                    placeholder="https://shop.example.com/item"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                  />
                  {errors.productUrl ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{errors.productUrl}</p>
                  ) : null}
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    disabled={saving}
                    className="min-h-[44px] rounded-xl border border-[#173D32]/15 bg-white px-4 py-2 text-sm font-medium text-[#173D32]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || imageUploading}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#8B2838] px-5 py-2 text-sm font-semibold text-white hover:bg-[#74202E] disabled:opacity-60"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : editingGift ? (
                      'Save Changes'
                    ) : (
                      'Save Secret Plan'
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deletingGift)}
        title="Delete secret gift plan?"
        description={
          deletingGift
            ? `Remove "${deletingGift.wishSnapshot.name}" from your private Secret Gifts vault?`
            : ''
        }
        confirmLabel="Remove Plan"
        busy={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeletingGift(null)}
      />
    </div>
  );
};
