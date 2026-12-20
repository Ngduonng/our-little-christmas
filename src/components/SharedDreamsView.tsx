import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Calendar,
  CalendarDays,
  CheckCircle2,
  Gift,
  LayoutGrid,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Table2,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { APP_ASSETS } from '../constants/assets';
import { getFriendlyErrorMessage } from '../lib/firebase';
import {
  createSharedDream,
  deleteSharedDream,
  updateSharedDream,
} from '../lib/firestoreService';
import {
  DREAM_STATUSES,
  PRIORITIES,
  type DreamStatus,
  type Priority,
  type SharedDream,
  type UserProfile,
} from '../types/models';
import {
  aggregateSharedDreamExpenses,
  computeDreamTotalCost,
  formatSettlementLabel,
  summarizeDreamExpenses,
} from '../utils/dreamExpenses';
import {
  formatDisplayDate,
  formatVnd,
  summarizeSharedDreams,
  validateDreamInput,
} from '../utils/wishbook';
import { ConfirmDialog } from './ConfirmDialog';
import { DreamExpensesModal } from './DreamExpensesModal';
import { RomanticFireworks } from './RomanticFireworks';
import { ImageUploadField } from './ImageUploadField';
import { ResilientImage } from './ResilientImage';
import { SharedDreamItinerary } from './SharedDreamItinerary';
import { SharedExpensesTable } from './SharedExpensesTable';
import { useToast } from './ToastProvider';

interface SharedDreamsViewProps {
  coupleId: string;
  currentUserProfile: UserProfile;
  partnerProfile: UserProfile | null;
  dreams: SharedDream[];
  loading: boolean;
}

export const SharedDreamsView: React.FC<SharedDreamsViewProps> = ({
  coupleId,
  currentUserProfile,
  partnerProfile,
  dreams,
  loading,
}) => {
  const { showToast } = useToast();
  const prefersReducedMotion = useReducedMotion();
  const [statusFilter, setStatusFilter] = useState<DreamStatus | 'All'>('All');
  const [viewMode, setViewMode] = useState<'cards' | 'ledger'>('cards');
  const [celebrationTitle, setCelebrationTitle] = useState<string | null>(null);
  const [celebratingDreamId, setCelebratingDreamId] = useState<string | null>(null);

  // Form modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDream, setEditingDream] = useState<SharedDream | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageUploading, setImageUploading] = useState(false);
  const [targetDate, setTargetDate] = useState('');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [status, setStatus] = useState<DreamStatus>('Wishlist');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Expense Ledger modal (tracked by dream id so live Firestore updates stay fresh)
  const [activeLedgerDreamId, setActiveLedgerDreamId] = useState<string | null>(null);

  // Day-by-Day Itinerary modal (tracked by dream id so status transitions update read-only live)
  const [activeItineraryDreamId, setActiveItineraryDreamId] = useState<string | null>(null);

  // Delete confirmation
  const [deletingDream, setDeletingDream] = useState<SharedDream | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Resolve Him / Her partner display nicknames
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

  const himName = himProfile?.nickname || 'Him';
  const herName = herProfile?.nickname || 'Her';
  const himShortLabel = himName !== 'Him' ? `Him · ${himName}` : 'Him';
  const herShortLabel = herName !== 'Her' ? `Her · ${herName}` : 'Her';

  const { filtered: filteredDreams, summary } = useMemo(
    () => summarizeSharedDreams(dreams, statusFilter),
    [dreams, statusFilter]
  );

  const expenseAgg = useMemo(() => aggregateSharedDreamExpenses(dreams), [dreams]);

  const activeLedgerDream = useMemo(
    () => (activeLedgerDreamId ? dreams.find((d) => d.id === activeLedgerDreamId) ?? null : null),
    [dreams, activeLedgerDreamId]
  );

  const activeItineraryDream = useMemo(() => {
    if (!activeItineraryDreamId) return null;
    const found = dreams.find((d) => d.id === activeItineraryDreamId) ?? null;
    if (!found || found.status === 'Wishlist') return null;
    return found;
  }, [dreams, activeItineraryDreamId]);

  const triggerCelebration = (dreamTitle: string, dreamId?: string) => {
    setCelebrationTitle(dreamTitle);
    if (dreamId) setCelebratingDreamId(dreamId);
    window.setTimeout(() => {
      setCelebrationTitle((curr) => (curr === dreamTitle ? null : curr));
      setCelebratingDreamId((curr) => (curr === dreamId ? null : curr));
    }, 3600);
  };

  const openCreate = () => {
    setEditingDream(null);
    setTitle('');
    setDescription('');
    setImageUrl('');
    setTargetDate('');
    setPriority('Medium');
    setStatus('Wishlist');
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (dream: SharedDream) => {
    setEditingDream(dream);
    setTitle(dream.title);
    setDescription(dream.description);
    setImageUrl(dream.imageUrl);
    setTargetDate(dream.targetDate);
    setPriority(dream.priority);
    setStatus(dream.status);
    setErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateDreamInput({
      title,
      description,
      imageUrl,
      targetDate,
      status,
    });
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const newlyCompleted =
        status === 'Completed' && (!editingDream || editingDream.status !== 'Completed');

      if (editingDream) {
        await updateSharedDream(
          editingDream.id,
          editingDream.status,
          editingDream.completedAt,
          {
            title,
            description,
            imageUrl,
            targetDate,
            priority,
            status,
            expenses: editingDream.expenses,
            cost: editingDream.cost,
          }
        );
        showToast('Shared dream updated.');
      } else {
        const newId = await createSharedDream({
          coupleId,
          createdBy: currentUserProfile.uid,
          title,
          description,
          imageUrl,
          targetDate,
          priority,
          status,
          expenses: [],
          cost: 0,
        });
        showToast('Added to Our Shared Dreams.');
        if (status === 'Planned') {
          setActiveLedgerDreamId(newId);
        }
      }

      setModalOpen(false);
      if (newlyCompleted) {
        triggerCelebration(title.trim());
      }
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusToggle = async (dream: SharedDream, nextStatus: DreamStatus) => {
    if (dream.status === nextStatus) return;
    try {
      await updateSharedDream(dream.id, dream.status, dream.completedAt, {
        title: dream.title,
        description: dream.description,
        imageUrl: dream.imageUrl,
        targetDate: dream.targetDate,
        priority: dream.priority,
        status: nextStatus,
        expenses: dream.expenses,
        cost: dream.cost,
      });

      if (nextStatus === 'Wishlist') {
        if (activeLedgerDreamId === dream.id) {
          setActiveLedgerDreamId(null);
        }
        if (activeItineraryDreamId === dream.id) {
          setActiveItineraryDreamId(null);
        }
      } else if (nextStatus === 'Planned' && dream.expenses.length === 0 && dream.cost === 0) {
        setActiveLedgerDreamId(dream.id);
      }

      if (nextStatus === 'Completed') {
        triggerCelebration(dream.title, dream.id);
        showToast(`Dream completed: "${dream.title}"`);
      } else {
        showToast(`Moved "${dream.title}" to ${nextStatus}.`);
      }
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleDelete = async () => {
    if (!deletingDream) return;
    setDeleteBusy(true);
    try {
      await deleteSharedDream(deletingDream.id, coupleId);
      if (activeLedgerDreamId === deletingDream.id) {
        setActiveLedgerDreamId(null);
      }
      if (activeItineraryDreamId === deletingDream.id) {
        setActiveItineraryDreamId(null);
      }
      setDeletingDream(null);
      showToast('Shared dream removed.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const authorName = (uid: string) => {
    if (uid === currentUserProfile.uid) return currentUserProfile.nickname;
    if (partnerProfile && uid === partnerProfile.uid) return partnerProfile.nickname;
    return 'Partner';
  };

  const overallSettlementText = formatSettlementLabel(
    expenseAgg.summary.himNetBalance,
    himName,
    herName,
    formatVnd
  );

  return (
    <div className="space-y-8">
      <RomanticFireworks active={!!celebrationTitle} />
      {/* Subtle Festive Ribbon Completion Celebration */}
      <AnimatePresence>
        {celebrationTitle ? (
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.28 }}
            role="status"
            className="fairy-glow relative overflow-hidden rounded-2xl bg-[#173D32] px-6 py-4 text-[#F8F0DF]"
          >
            {/* Unfurling champagne-gold ribbon band */}
            {!prefersReducedMotion ? (
              <motion.div
                aria-hidden="true"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                style={{ transformOrigin: 'left center' }}
                className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#8B2838] via-[#D5B56E] to-[#8B2838]"
              />
            ) : null}

            <div className="relative z-10 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <motion.div
                  initial={prefersReducedMotion ? false : { rotate: -14, scale: 0.85 }}
                  animate={{ rotate: 0, scale: 1 }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D5B56E]/45 bg-[#8B2838]/75 text-[#D5B56E]"
                >
                  <Gift className="h-5 w-5" />
                </motion.div>
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.14em] text-[#D5B56E] uppercase">
                    <Sparkles className="h-3.5 w-3.5" />
                    A Shared Dream Came True
                  </p>
                  <p className="font-serif-editorial text-xl font-medium">
                    You completed “{celebrationTitle}” together.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCelebrationTitle(null)}
                aria-label="Dismiss celebration banner"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#F8F0DF]/80 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-[#173D32]/12 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#8B2838] uppercase">
            Collaborative Bucket List
          </p>
          <h1 className="font-serif-editorial mt-1 text-4xl font-semibold text-[#173D32]">
            Our Shared Dreams
          </h1>
          <p className="mt-1 text-sm text-[#49635A]">
            Places to travel, snowy rituals, and milestones you are dreaming up together.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#173D32] px-5 py-2.5 text-sm font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4 text-[#D5B56E]" />
          Add a Dream
        </button>
      </header>

      {/* Shared Spending Summary (Him vs Her) & View/Filter Controls */}
      <section className="grid gap-4 lg:grid-cols-12" aria-label="Shared spending summary and filters">
        <div className="paper-card rounded-2xl p-5 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#49635A]">
                <Wallet className="h-3.5 w-3.5 text-[#8B2838]" />
                Shared Spending Together
              </p>
              <p
                data-testid="shared-dreams-total-spent"
                className="font-serif-editorial tabular-nums mt-0.5 text-3xl font-semibold text-[#173D32]"
              >
                {formatVnd(expenseAgg.grandTotal)}
              </p>
            </div>

            {expenseAgg.summary.itemCount > 0 ? (
              <p className="tabular-nums text-xs font-semibold text-[#8B2838]">
                {overallSettlementText}
              </p>
            ) : (
              <p className="text-xs text-[#49635A]">
                {expenseAgg.summary.itemCount === 0
                  ? 'Add expenses inside any Planned dream'
                  : null}
              </p>
            )}
          </div>

          <div className="mt-3 grid gap-2 text-xs text-[#49635A] sm:grid-cols-2">
            <p className="tabular-nums">
              <strong className="font-semibold text-[#173D32]">{himShortLabel} paid:</strong>{' '}
              {formatVnd(expenseAgg.summary.paidByHim)}
              <span aria-hidden="true"> · </span>
              <span>For His: {formatVnd(expenseAgg.summary.forHim)}</span>
            </p>
            <p className="tabular-nums">
              <strong className="font-semibold text-[#8B2838]">{herShortLabel} paid:</strong>{' '}
              {formatVnd(expenseAgg.summary.paidByHer)}
              <span aria-hidden="true"> · </span>
              <span>For Her: {formatVnd(expenseAgg.summary.forHer)}</span>
            </p>
          </div>

          {expenseAgg.summary.total > 0 ? (
            <div className="mt-3">
              <div
                className="flex h-2 w-full overflow-hidden rounded-full bg-[#173D32]/10"
                aria-label={`${himShortLabel} paid ${expenseAgg.summary.himPaidRatio}%, ${herShortLabel} paid ${expenseAgg.summary.herPaidRatio}%`}
              >
                <div
                  className="h-full bg-[#173D32] transition-all duration-200"
                  style={{ width: `${expenseAgg.summary.himPaidRatio}%` }}
                />
                <div
                  className="h-full bg-[#8B2838] transition-all duration-200"
                  style={{ width: `${expenseAgg.summary.herPaidRatio}%` }}
                />
              </div>
              <p className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#49635A] tabular-nums">
                <span>
                  {himShortLabel} ({expenseAgg.summary.himPaidRatio}%)
                </span>
                <span>
                  Shared for Both: {formatVnd(expenseAgg.summary.forBoth)} ·{' '}
                  {expenseAgg.summary.itemCount} {expenseAgg.summary.itemCount === 1 ? 'item' : 'items'}
                </span>
                <span>
                  {herShortLabel} ({expenseAgg.summary.herPaidRatio}%)
                </span>
              </p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-[#49635A] tabular-nums">
              Planned: {formatVnd(expenseAgg.plannedTotal)} · Completed:{' '}
              {formatVnd(expenseAgg.completedTotal)}
            </p>
          )}
        </div>

        <div className="paper-card flex flex-col justify-between gap-4 rounded-2xl p-5 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#49635A]">View Mode</span>
            <div className="inline-flex items-center gap-1 rounded-xl bg-[#173D32]/6 p-1">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'cards'
                    ? 'bg-white text-[#173D32] shadow-xs'
                    : 'text-[#49635A] hover:text-[#173D32]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Dreams
              </button>
              <button
                type="button"
                onClick={() => setViewMode('ledger')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'ledger'
                    ? 'bg-white text-[#173D32] shadow-xs'
                    : 'text-[#49635A] hover:text-[#173D32]'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                Expense Table ({expenseAgg.summary.itemCount})
              </button>
            </div>
          </div>

          {viewMode === 'cards' ? (
            <div>
              <p className="text-xs font-medium text-[#49635A]">Filter by Stage</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(['All', ...DREAM_STATUSES] as (DreamStatus | 'All')[]).map((st) => {
                  const count = st === 'All' ? summary.totalCount : summary.countsByStatus[st];
                  const active = statusFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
          ) : (
            <p className="text-xs leading-relaxed text-[#49635A]">
              Showing all itemized expenses across your Planned and Completed dreams. Filter by who
              paid ({himShortLabel} / {herShortLabel}) or who it was for.
            </p>
          )}
        </div>
      </section>

      {/* Main Content: Unified Expense Table or Dreams Grid */}
      {viewMode === 'ledger' ? (
        <SharedExpensesTable
          dreams={dreams}
          himName={himName}
          herName={herName}
          onOpenDreamLedger={(dream) => setActiveLedgerDreamId(dream.id)}
        />
      ) : loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="paper-card h-72 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : filteredDreams.length === 0 ? (
        <div className="paper-card mx-auto max-w-xl rounded-3xl p-8 text-center sm:p-10">
          <div className="mx-auto w-48 overflow-hidden rounded-2xl">
            <ResilientImage
              src={APP_ASSETS.emptyWishbookWreath}
              alt="Winter wreath"
              fallbackKind="dream"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <h2 className="font-serif-editorial mt-5 text-2xl font-semibold text-[#173D32]">
            {dreams.length === 0
              ? 'Every beautiful journey starts with a dream.'
              : 'No dreams in this stage yet.'}
          </h2>
          {dreams.length === 0 ? (
            <button
              type="button"
              onClick={openCreate}
              className="mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#173D32] px-5 py-2.5 text-sm font-semibold text-[#F8F0DF]"
            >
              <Plus className="h-4 w-4 text-[#D5B56E]" />
              Add Your First Dream
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDreams.map((dream) => {
            const isCompleted = dream.status === 'Completed';
            const justCompleted = celebratingDreamId === dream.id;
            return (
              <article
                key={dream.id}
                className={`paper-card relative flex flex-col overflow-hidden rounded-2xl ${
                  justCompleted ? 'fairy-glow' : ''
                }`}
              >
                {justCompleted && !prefersReducedMotion ? (
                  <motion.div
                    aria-hidden="true"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformOrigin: 'center' }}
                    className="pointer-events-none absolute inset-x-0 top-0 z-20 h-1.5 bg-gradient-to-r from-[#8B2838] via-[#D5B56E] to-[#8B2838]"
                  />
                ) : null}

                <div className="relative aspect-[4/3] bg-[#173D32]/5">
                  <ResilientImage
                    src={dream.imageUrl}
                    alt={dream.title}
                    fallbackTitle={dream.title}
                    fallbackKind="dream"
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#49635A]">
                      <span
                        className={
                          isCompleted
                            ? 'inline-flex items-center gap-1 font-semibold text-[#173D32]'
                            : 'font-medium text-[#8B2838]'
                        }
                      >
                        {isCompleted ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                        {dream.status}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{dream.priority} Priority</span>
                      <span aria-hidden="true">·</span>
                      <span>By {authorName(dream.createdBy)}</span>
                    </div>

                    <h3 className="font-serif-editorial mt-2 text-2xl font-semibold leading-snug text-[#173D32]">
                      {dream.title}
                    </h3>

                    {dream.targetDate ? (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-[#49635A]">
                        <Calendar className="h-3.5 w-3.5 text-[#8B2838]" />
                        Target: {formatDisplayDate(dream.targetDate)}
                      </p>
                    ) : null}

                    {dream.description ? (
                      <p className="mt-2.5 text-sm leading-relaxed text-[#49635A]">
                        {dream.description}
                      </p>
                    ) : null}

                    {isCompleted && dream.completedAt ? (
                      <p className="mt-3 text-xs font-medium text-[#173D32]">
                        Completed on{' '}
                        {dream.completedAt.toDate().toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </p>
                    ) : null}

                    {/* Itinerary & Per-Person Expense Ledger for Planned & Completed Dreams */}
                    {dream.status === 'Planned' || dream.status === 'Completed' ? (
                      (() => {
                        const ds = summarizeDreamExpenses(dream.expenses);
                        const effectiveTotal = computeDreamTotalCost(dream);
                        const hasItems = dream.expenses.length > 0;
                        return (
                          <div className="mt-3.5 space-y-2.5 border-t border-[#173D32]/10 pt-3">
                            <button
                              type="button"
                              onClick={() => setActiveItineraryDreamId(dream.id)}
                              aria-label={
                                dream.status === 'Planned'
                                  ? `Manage itinerary for "${dream.title}"`
                                  : `View itinerary for "${dream.title}"`
                              }
                              className={`inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                                dream.status === 'Planned'
                                  ? 'border-[#173D32]/20 bg-[#173D32] text-[#F8F0DF] hover:bg-[#102B23]'
                                  : 'border-[#173D32]/18 bg-white text-[#173D32] hover:bg-[#F8F0DF]'
                              }`}
                            >
                              <CalendarDays
                                className={`h-4 w-4 shrink-0 ${
                                  dream.status === 'Planned' ? 'text-[#D5B56E]' : 'text-[#8B2838]'
                                }`}
                              />
                              {dream.status === 'Planned'
                                ? 'Manage Itinerary'
                                : 'View Itinerary (Read-Only)'}
                            </button>

                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              {effectiveTotal > 0 ? (
                                <p className="inline-flex items-center gap-1.5 text-xs text-[#49635A] whitespace-nowrap">
                                  <Wallet className="h-3.5 w-3.5 shrink-0 text-[#8B2838]" />
                                  <span>
                                    {dream.status === 'Completed' ? 'Spent:' : 'Total:'}
                                  </span>
                                  <strong className="tabular-nums text-sm font-semibold text-[#8B2838]">
                                    {formatVnd(effectiveTotal)}
                                  </strong>
                                </p>
                              ) : (
                                <p className="inline-flex items-center gap-1.5 text-xs text-[#49635A]">
                                  <Wallet className="h-3.5 w-3.5 shrink-0 text-[#173D32]/45" />
                                  <span>No expenses logged yet</span>
                                </p>
                              )}

                              <button
                                type="button"
                                onClick={() => setActiveLedgerDreamId(dream.id)}
                                aria-label={`Manage expenses for "${dream.title}"`}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#173D32]/6 px-2.5 py-1 text-xs font-semibold text-[#173D32] transition-colors hover:bg-[#173D32]/12 whitespace-nowrap shrink-0"
                              >
                                <Table2 className="h-3.5 w-3.5" />
                                {hasItems
                                  ? `Expenses (${dream.expenses.length})`
                                  : 'Add expenses'}
                              </button>
                            </div>

                            {effectiveTotal > 0 ? (
                              hasItems ? (
                                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs tabular-nums">
                                  <span className="font-medium text-[#173D32] whitespace-nowrap">
                                    {himName}: {formatVnd(ds.paidByHim)}
                                  </span>
                                  <span className="font-medium text-[#8B2838] whitespace-nowrap">
                                    {herName}: {formatVnd(ds.paidByHer)}
                                  </span>
                                </div>
                              ) : (
                                <p className="text-xs text-[#49635A]">
                                  Open ledger to split by {himName} / {herName}
                                </p>
                              )
                            ) : null}
                          </div>
                        );
                      })()
                    ) : null}
                  </div>

                  <div className="mt-5 space-y-3 border-t border-[#173D32]/10 pt-4">
                    <div className="grid grid-cols-3 gap-1.5">
                      {DREAM_STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleStatusToggle(dream, st)}
                          className={`min-h-[44px] rounded-lg px-2 py-1.5 text-xs font-medium transition-colors sm:min-h-[38px] ${
                            dream.status === st
                              ? 'bg-[#173D32] text-[#F8F0DF]'
                              : 'bg-[#173D32]/6 text-[#49635A] hover:bg-[#173D32]/12 hover:text-[#173D32]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(dream)}
                        aria-label={`Edit dream "${dream.title}"`}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-[#49635A] hover:bg-[#173D32]/8 hover:text-[#173D32]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingDream(dream)}
                        aria-label={`Delete dream "${dream.title}"`}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-[#8B2838] hover:bg-[#8B2838]/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Dream Create / Edit Modal */}
      <AnimatePresence>
        {modalOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dream-form-title"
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
                  id="dream-form-title"
                  className="font-serif-editorial text-3xl font-semibold text-[#173D32]"
                >
                  {editingDream ? 'Edit Shared Dream' : 'Add a Shared Dream'}
                </h2>
                <button
                  type="button"
                  onClick={() => !saving && setModalOpen(false)}
                  aria-label="Close dream form"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#49635A] hover:bg-[#173D32]/8"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSave} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="dream-title" className="block text-xs font-semibold text-[#173D32]">
                    Dream Title *
                  </label>
                  <input
                    id="dream-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Winter Cabin Weekend in Da Lat"
                    maxLength={140}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                  />
                  {errors.title ? <p className="mt-1 text-xs text-[#8B2838]">{errors.title}</p> : null}
                </div>

                <div>
                  <label htmlFor="dream-desc" className="block text-xs font-semibold text-[#173D32]">
                    Description
                  </label>
                  <textarea
                    id="dream-desc"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Hot chocolate by the pines, morning mist, and Polaroids..."
                    maxLength={1500}
                    className="mt-1.5 w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="dream-date"
                      className="block text-xs font-semibold text-[#173D32]"
                    >
                      Target Date (Optional)
                    </label>
                    <input
                      id="dream-date"
                      type="date"
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="dream-priority"
                      className="block text-xs font-semibold text-[#173D32]"
                    >
                      Priority
                    </label>
                    <select
                      id="dream-priority"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as Priority)}
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#173D32]">Status</span>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {DREAM_STATUSES.map((st) => (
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

                {status === 'Planned' || status === 'Completed' ? (
                  <p className="rounded-xl bg-[#173D32]/[0.04] px-3.5 py-2.5 text-xs leading-relaxed text-[#49635A]">
                    {editingDream
                      ? `Track itemized ${himName} & ${herName} expenses from the “Expenses” button on this dream card.`
                      : `Once saved as ${status}, the Expense Ledger will open so you can record individual items paid by or for ${himName} and ${herName}.`}
                  </p>
                ) : null}

                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[#173D32]">
                    Inspiration Photo (Optional)
                  </span>
                  <ImageUploadField
                    coupleId={coupleId}
                    uid={currentUserProfile.uid}
                    value={imageUrl}
                    onChange={setImageUrl}
                    onUploadingChange={setImageUploading}
                    disabled={saving}
                  />
                  {errors.imageUrl ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{errors.imageUrl}</p>
                  ) : null}
                  {imageUrl.trim() ? (
                    <div className="mt-2.5 overflow-hidden rounded-xl border border-[#173D32]/12">
                      <ResilientImage
                        src={imageUrl}
                        alt="Dream preview"
                        fallbackTitle={title || 'Dream preview'}
                        fallbackKind="dream"
                        className="h-36 w-full object-cover"
                      />
                    </div>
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
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-5 py-2 text-sm font-semibold text-[#F8F0DF] hover:bg-[#102B23] disabled:opacity-60"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : editingDream ? (
                      'Save Changes'
                    ) : (
                      'Add Dream'
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <DreamExpensesModal
        dream={activeLedgerDream}
        himName={himName}
        herName={herName}
        defaultPaidBy={currentUserProfile.partnerLabel}
        onClose={() => setActiveLedgerDreamId(null)}
      />

      <SharedDreamItinerary
        dream={activeItineraryDream}
        currentUserProfile={currentUserProfile}
        partnerProfile={partnerProfile}
        readOnly={activeItineraryDream?.status === 'Completed'}
        onClose={() => setActiveItineraryDreamId(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingDream)}
        title="Remove shared dream?"
        description={
          deletingDream
            ? `Are you sure you want to delete "${deletingDream.title}" and all of its itinerary activities?`
            : ''
        }
        confirmLabel="Remove Dream"
        busy={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeletingDream(null)}
      />
    </div>
  );
};
