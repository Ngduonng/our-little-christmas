import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  ExternalLink,
  ListChecks,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { getFriendlyErrorMessage } from '../lib/firebase';
import {
  createDreamActivity,
  deleteDreamActivity,
  reorderDreamActivities,
  subscribeDreamActivities,
  updateDreamActivity,
  updateDreamActivityLocations,
  updateDreamActivityStatus,
  type DreamActivityWriteInput,
} from '../lib/firestoreService';
import type {
  ActivityStatus,
  SharedDream,
  SharedDreamActivity,
  UserProfile,
} from '../types/models';
import {
  ACTIVITY_TEMPLATES,
  buildGoogleMapsUrl,
  computeItineraryProgress,
  computeUntimedReorderUpdates,
  formatDurationLabel,
  formatLocalDateString,
  formatTimeRange,
  getNextDayDateString,
  getNextSortOrder,
  groupActivitiesByDate,
  isValidCalendarDate,
  normalizeActivityLocations,
  toggleSelectedLocation,
  type ActivityTemplate,
} from '../utils/dreamItinerary';
import { formatDisplayDate, formatVnd } from '../utils/wishbook';
import { ConfirmDialog } from './ConfirmDialog';
import {
  ACTIVITY_CATEGORY_META,
  SharedDreamActivityForm,
} from './SharedDreamActivityForm';
import { useToast } from './ToastProvider';

interface SharedDreamItineraryProps {
  dream: SharedDream | null;
  currentUserProfile: UserProfile;
  partnerProfile: UserProfile | null;
  readOnly: boolean;
  onClose: () => void;
}

export const SharedDreamItinerary: React.FC<SharedDreamItineraryProps> = ({
  dream,
  currentUserProfile,
  partnerProfile,
  readOnly,
  onClose,
}) => {
  const { showToast } = useToast();
  const [activities, setActivities] = useState<SharedDreamActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Local UI state for empty added days & day focus filter (not a data source of truth)
  const [extraDates, setExtraDates] = useState<string[]>([]);
  const [selectedDayDate, setSelectedDayDate] = useState<string>('ALL');
  const [addingDayOpen, setAddingDayOpen] = useState(false);
  const [newDayDate, setNewDayDate] = useState('');

  // Form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<SharedDreamActivity | null>(null);
  const [formDefaultDate, setFormDefaultDate] = useState<string>('');
  const [formTemplateId, setFormTemplateId] = useState<ActivityTemplate['id'] | undefined>(
    undefined
  );
  const [submitting, setSubmitting] = useState(false);

  // Quick status / reorder / delete state
  const [busyActivityId, setBusyActivityId] = useState<string | null>(null);
  const [deletingActivity, setDeletingActivity] = useState<SharedDreamActivity | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const dreamId = dream?.id ?? null;
  const coupleId = dream?.coupleId ?? null;
  const dreamTargetDate = dream?.targetDate ?? '';

  // Reset transient UI state whenever the active dream changes or closes
  useEffect(() => {
    setActivities([]);
    setLoadError(null);
    setExtraDates([]);
    setSelectedDayDate('ALL');
    setAddingDayOpen(false);
    setFormOpen(false);
    setEditingActivity(null);
    setDeletingActivity(null);
    setBusyActivityId(null);
    setSubmitting(false);
  }, [dreamId]);

  // Real-time Firestore subscription with guaranteed cleanup
  useEffect(() => {
    if (!dreamId || !coupleId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    const unsubscribe = subscribeDreamActivities(
      dreamId,
      coupleId,
      (items) => {
        setActivities(items);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        setLoadError(getFriendlyErrorMessage(err));
      }
    );

    return () => {
      unsubscribe();
    };
  }, [dreamId, coupleId]);

  // Close form automatically if dream transitions into read-only mode
  useEffect(() => {
    if (readOnly && formOpen) {
      setFormOpen(false);
      setEditingActivity(null);
    }
  }, [readOnly, formOpen]);

  // Reset scroll position to the top whenever entering or leaving the activity form
  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [formOpen, editingActivity]);

  // Escape key closes top-most layer safely
  useEffect(() => {
    if (!dreamId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deletingActivity || deleteBusy || submitting) return;
      if (formOpen) {
        setFormOpen(false);
        setEditingActivity(null);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dreamId, deletingActivity, deleteBusy, submitting, formOpen, onClose]);

  const dayGroups = useMemo(
    () => groupActivitiesByDate(activities, extraDates),
    [activities, extraDates]
  );

  const visibleGroups = useMemo(() => {
    if (selectedDayDate === 'ALL') return dayGroups;
    const found = dayGroups.filter((g) => g.date === selectedDayDate);
    return found.length > 0 ? found : dayGroups;
  }, [dayGroups, selectedDayDate]);

  const progress = useMemo(() => computeItineraryProgress(activities), [activities]);

  const authorName = (uid: string) => {
    if (uid === currentUserProfile.uid) return currentUserProfile.nickname || 'You';
    if (partnerProfile && uid === partnerProfile.uid) {
      return partnerProfile.nickname || 'Partner';
    }
    return 'Partner';
  };

  const resolveDefaultDate = () => {
    if (selectedDayDate !== 'ALL' && isValidCalendarDate(selectedDayDate)) {
      return selectedDayDate;
    }
    if (isValidCalendarDate(dreamTargetDate)) {
      return dreamTargetDate;
    }
    if (dayGroups.length > 0) {
      return dayGroups[0].date;
    }
    return formatLocalDateString();
  };

  const openAddActivity = (date?: string, templateId?: ActivityTemplate['id']) => {
    if (readOnly) return;
    const targetDate = date && isValidCalendarDate(date) ? date : resolveDefaultDate();
    setEditingActivity(null);
    setFormDefaultDate(targetDate);
    setFormTemplateId(templateId);
    setFormOpen(true);
  };

  const openEditActivity = (activity: SharedDreamActivity) => {
    if (readOnly) return;
    setEditingActivity(activity);
    setFormDefaultDate(activity.date);
    setFormTemplateId(undefined);
    setFormOpen(true);
  };

  const handleOpenAddDay = () => {
    if (readOnly) return;
    const base =
      dayGroups.length > 0
        ? getNextDayDateString(dayGroups[dayGroups.length - 1].date)
        : isValidCalendarDate(dreamTargetDate)
          ? dreamTargetDate
          : formatLocalDateString();
    setNewDayDate(base);
    setAddingDayOpen(true);
  };

  const handleConfirmAddDay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidCalendarDate(newDayDate)) {
      showToast('Please pick a valid calendar date.', 'error');
      return;
    }
    if (!extraDates.includes(newDayDate)) {
      setExtraDates((prev) => [...prev, newDayDate]);
    }
    setSelectedDayDate(newDayDate);
    setAddingDayOpen(false);
  };

  const handleFormSubmit = async (payload: DreamActivityWriteInput) => {
    if (!dream || readOnly) return;
    setSubmitting(true);
    try {
      if (editingActivity) {
        await updateDreamActivity(dream.id, editingActivity.id, payload);
        showToast('Activity updated.');
      } else {
        await createDreamActivity(dream.id, dream.coupleId, currentUserProfile.uid, payload);
        showToast('Activity added to itinerary.');
      }
      // Once saved to Firestore, extra placeholder for this date is no longer needed
      setExtraDates((prev) => prev.filter((d) => d !== payload.date));
      setFormOpen(false);
      setEditingActivity(null);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleDone = async (activity: SharedDreamActivity) => {
    if (!dream || readOnly || busyActivityId === activity.id) return;
    const nextStatus: ActivityStatus = activity.status === 'Done' ? 'Planned' : 'Done';
    setBusyActivityId(activity.id);
    try {
      await updateDreamActivityStatus(dream.id, activity.id, nextStatus);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setBusyActivityId(null);
    }
  };

  const handleToggleLocationChoice = async (
    activity: SharedDreamActivity,
    locationId: string
  ) => {
    if (!dream || readOnly || busyActivityId === activity.id) return;
    const currentLocations = normalizeActivityLocations({
      locations: activity.locations,
      locationName: activity.locationName,
      address: activity.address,
      mapsUrl: activity.mapsUrl,
    });
    const nextLocations = toggleSelectedLocation(currentLocations, locationId);
    setBusyActivityId(activity.id);
    try {
      await updateDreamActivityLocations(dream.id, activity.id, nextLocations);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setBusyActivityId(null);
    }
  };

  const handleMoveUntimed = async (
    untimedItems: SharedDreamActivity[],
    movingId: string,
    direction: 'up' | 'down'
  ) => {
    if (!dream || readOnly || busyActivityId) return;
    const updates = computeUntimedReorderUpdates(untimedItems, movingId, direction);
    if (updates.length === 0) return;
    setBusyActivityId(movingId);
    try {
      await reorderDreamActivities(dream.id, updates);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setBusyActivityId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!dream || !deletingActivity || readOnly) return;
    setDeleteBusy(true);
    try {
      await deleteDreamActivity(dream.id, deletingActivity.id);
      setDeletingActivity(null);
      showToast('Activity removed.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const sortOrderForCreate = getNextSortOrder(activities, formDefaultDate);

  return (
    <>
      <AnimatePresence>
        {dream ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="itinerary-modal-title"
            className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !submitting && !deleteBusy && onClose()}
              className="absolute inset-0 bg-[#102B23]/55 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="paper-card relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
            >
              {/* Modal Header */}
              <div className="shrink-0 border-b border-[#173D32]/12 bg-[#FCF8EF] px-5 pt-5 pb-4 sm:px-7">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-[0.14em] text-[#8B2838] uppercase">
                      {readOnly ? 'Completed Itinerary · Read-Only' : 'Day-by-Day Itinerary'}
                    </p>
                    <h2
                      id="itinerary-modal-title"
                      className="font-serif-editorial mt-0.5 text-2xl font-semibold leading-tight text-[#173D32] sm:text-3xl"
                    >
                      {dream.title}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#49635A]">
                      {dream.targetDate ? (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-[#8B2838]" />
                          Target: {formatDisplayDate(dream.targetDate)}
                        </span>
                      ) : null}
                      {progress.estimatedTotalVnd > 0 ? (
                        <span className="tabular-nums">
                          Est. {formatVnd(progress.estimatedTotalVnd)}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => !submitting && !deleteBusy && onClose()}
                    aria-label="Close itinerary"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#49635A] transition-colors hover:bg-[#173D32]/8 hover:text-[#173D32]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Progress Indicator */}
                <div className="mt-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      data-testid="itinerary-progress-text"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#173D32] tabular-nums"
                    >
                      <ListChecks className="h-4 w-4 text-[#8B2838]" />
                      {progress.completed} of {progress.total}{' '}
                      {progress.total === 1 ? 'activity' : 'activities'} completed
                    </span>
                    <span className="text-[#49635A] tabular-nums">
                      {progress.skipped > 0 ? `${progress.skipped} skipped · ` : ''}
                      {progress.percent}%
                    </span>
                  </div>
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full bg-[#173D32]/10"
                    role="progressbar"
                    aria-valuenow={progress.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Itinerary completion progress"
                  >
                    <div
                      className="h-full bg-[#173D32] transition-all duration-300"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>

                {readOnly ? (
                  <p className="mt-3 rounded-xl bg-[#173D32]/[0.05] px-3.5 py-2 text-xs text-[#49635A]">
                    This shared dream is marked as Completed. Its itinerary is preserved here for
                    memories in read-only mode.
                  </p>
                ) : null}

                {/* Controls & Day Filter Tabs */}
                {!formOpen ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex max-w-full items-center gap-1.5 overflow-x-auto pb-1">
                      {dayGroups.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => setSelectedDayDate('ALL')}
                          className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            selectedDayDate === 'ALL'
                              ? 'bg-[#173D32] text-[#F8F0DF]'
                              : 'bg-[#173D32]/6 text-[#49635A] hover:bg-[#173D32]/12 hover:text-[#173D32]'
                          }`}
                        >
                          All Days ({dayGroups.length})
                        </button>
                      ) : null}
                      {dayGroups.map((group) => (
                        <button
                          key={group.date}
                          type="button"
                          onClick={() => setSelectedDayDate(group.date)}
                          className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            selectedDayDate === group.date
                              ? 'bg-[#173D32] text-[#F8F0DF]'
                              : 'bg-[#173D32]/6 text-[#49635A] hover:bg-[#173D32]/12 hover:text-[#173D32]'
                          }`}
                        >
                          Day {group.dayNumber} · {group.shortDate}
                        </button>
                      ))}
                    </div>

                    {!readOnly ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleOpenAddDay}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#173D32]/18 bg-white px-3 py-1.5 text-xs font-semibold text-[#173D32] transition-colors hover:bg-[#F8F0DF] whitespace-nowrap shrink-0"
                        >
                          <CalendarPlus className="h-3.5 w-3.5 text-[#8B2838]" />
                          Add Day
                        </button>
                        <button
                          type="button"
                          onClick={() => openAddActivity()}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#173D32] px-3.5 py-1.5 text-xs font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] whitespace-nowrap shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5 text-[#D5B56E]" />
                          Add Activity
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Inline Add Day picker */}
                {addingDayOpen && !readOnly && !formOpen ? (
                  <form
                    onSubmit={handleConfirmAddDay}
                    className="mt-3 flex flex-wrap items-end gap-2.5 border-t border-[#173D32]/10 pt-3"
                  >
                    <div>
                      <label
                        htmlFor="itinerary-new-day"
                        className="block text-xs font-semibold text-[#173D32]"
                      >
                        Choose calendar date for new day
                      </label>
                      <input
                        id="itinerary-new-day"
                        type="date"
                        value={newDayDate}
                        onChange={(e) => setNewDayDate(e.target.value)}
                        className="mt-1 min-h-[40px] rounded-xl border border-[#173D32]/18 bg-white px-3 py-1.5 text-sm text-[#173D32]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="min-h-[40px] rounded-xl bg-[#173D32] px-4 py-1.5 text-xs font-semibold text-[#F8F0DF] hover:bg-[#102B23]"
                    >
                      Show Day
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingDayOpen(false)}
                      className="min-h-[40px] rounded-xl border border-[#173D32]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#49635A] hover:bg-[#F8F0DF]"
                    >
                      Cancel
                    </button>
                  </form>
                ) : null}
              </div>

              {/* Scrollable Body */}
              <div
                ref={scrollBodyRef}
                className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7"
              >
                {formOpen && !readOnly ? (
                  <div>
                    <h3 className="font-serif-editorial mb-4 text-2xl font-semibold text-[#173D32]">
                      {editingActivity ? 'Edit Activity' : 'Add an Activity'}
                    </h3>
                    <SharedDreamActivityForm
                      mode={editingActivity ? 'edit' : 'create'}
                      defaultDate={formDefaultDate}
                      editingActivity={editingActivity}
                      initialTemplateId={formTemplateId}
                      sortOrderForCreate={sortOrderForCreate}
                      submitting={submitting}
                      onSubmit={handleFormSubmit}
                      onCancel={() => {
                        setFormOpen(false);
                        setEditingActivity(null);
                      }}
                    />
                  </div>
                ) : loading ? (
                  <div className="space-y-4 py-2" aria-label="Loading itinerary">
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="h-20 animate-pulse rounded-2xl bg-[#173D32]/6" />
                    ))}
                  </div>
                ) : loadError ? (
                  <div className="rounded-2xl border border-[#8B2838]/25 bg-[#8B2838]/[0.04] p-5 text-sm text-[#8B2838]">
                    {loadError}
                  </div>
                ) : dayGroups.length === 0 ? (
                  <div className="py-10 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#173D32]/8 text-[#173D32]">
                      <Calendar className="h-6 w-6" />
                    </div>
                    <h3 className="font-serif-editorial mt-4 text-2xl font-semibold text-[#173D32]">
                      {readOnly
                        ? 'No activities were recorded for this dream.'
                        : 'Start shaping your days together.'}
                    </h3>
                    <p className="mx-auto mt-1.5 max-w-md text-sm text-[#49635A]">
                      {readOnly
                        ? 'Completed itineraries appear here in read-only mode to keep your trip memories safe.'
                        : 'Plan breakfasts, sightseeing stops, cozy cafes, and check-ins. Both of you see updates instantly.'}
                    </p>
                    {!readOnly ? (
                      <div className="mt-6 flex flex-col items-center gap-4">
                        <button
                          type="button"
                          onClick={() => openAddActivity()}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-5 py-2.5 text-sm font-semibold text-[#F8F0DF] hover:bg-[#102B23]"
                        >
                          <Plus className="h-4 w-4 text-[#D5B56E]" />
                          Add Your First Activity
                        </button>
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          {ACTIVITY_TEMPLATES.map((tpl) => (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => openAddActivity(undefined, tpl.id)}
                              className="min-h-[36px] rounded-lg border border-[#173D32]/15 bg-white px-3 py-1 text-xs font-medium text-[#173D32] hover:bg-[#F8F0DF]"
                            >
                              + {tpl.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-8">
                    {visibleGroups.map((group) => {
                      const untimedItems = group.items.filter((item) => !item.startTime.trim());
                      return (
                        <section key={group.date} aria-label={`Day ${group.dayNumber} — ${group.heading}`}>
                          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#173D32]/14 pb-2.5">
                            <div className="min-w-0">
                              <h3 className="font-serif-editorial text-2xl font-semibold text-[#173D32]">
                                Day {group.dayNumber}
                                <span className="mx-2 text-[#D5B56E]" aria-hidden="true">
                                  —
                                </span>
                                <span className="font-normal">{group.heading}</span>
                              </h3>
                              <p className="mt-0.5 text-xs text-[#49635A] tabular-nums">
                                {group.totalCount === 0
                                  ? 'No activities yet'
                                  : `${group.completedCount} of ${group.totalCount} completed`}
                              </p>
                            </div>
                            {!readOnly ? (
                              <button
                                type="button"
                                onClick={() => openAddActivity(group.date)}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#8B2838] transition-colors hover:bg-[#8B2838]/8 whitespace-nowrap shrink-0"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Add to Day {group.dayNumber}
                              </button>
                            ) : null}
                          </div>

                          {group.items.length === 0 ? (
                            <div className="mt-3 rounded-2xl border border-dashed border-[#173D32]/18 px-5 py-6 text-center">
                              <p className="text-sm text-[#49635A]">
                                No activities planned for {group.shortDate} yet.
                              </p>
                              {!readOnly ? (
                                <button
                                  type="button"
                                  onClick={() => openAddActivity(group.date)}
                                  className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#173D32]/8 px-4 py-1.5 text-xs font-semibold text-[#173D32] hover:bg-[#173D32]/14"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Add activity
                                </button>
                              ) : null}
                            </div>
                          ) : (
                            <ol className="relative mt-4 space-y-0">
                              {/* Vertical timeline spine (hidden when a day has only one activity) */}
                              {group.items.length > 1 ? (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute top-5 bottom-8 left-[15px] w-px bg-[#173D32]/15 sm:left-[17px]"
                                />
                              ) : null}

                              {group.items.map((activity) => {
                                const meta = ACTIVITY_CATEGORY_META[activity.category];
                                const Icon = meta.icon;
                                const isDone = activity.status === 'Done';
                                const isSkipped = activity.status === 'Skipped';
                                const duration = formatDurationLabel(
                                  activity.startTime,
                                  activity.endTime
                                );
                                const activityLocations = normalizeActivityLocations({
                                  locations: activity.locations,
                                  locationName: activity.locationName,
                                  address: activity.address,
                                  mapsUrl: activity.mapsUrl,
                                });

                                const isUntimed = !activity.startTime.trim();
                                const untimedIdx = isUntimed
                                  ? untimedItems.findIndex((u) => u.id === activity.id)
                                  : -1;
                                const canReorder =
                                  !readOnly && isUntimed && untimedItems.length > 1;
                                const isBusy = busyActivityId === activity.id;

                                return (
                                  <li
                                    key={activity.id}
                                    className="relative flex gap-3.5 pb-5 last:pb-0 sm:gap-4"
                                  >
                                    {/* Timeline Checkbox Node */}
                                    <div className="relative z-10 mt-1 shrink-0">
                                      <button
                                        type="button"
                                        disabled={readOnly || isBusy}
                                        onClick={() => handleToggleDone(activity)}
                                        aria-label={
                                          isDone
                                            ? `Mark "${activity.title}" as planned`
                                            : `Mark "${activity.title}" as completed`
                                        }
                                        aria-pressed={isDone}
                                        className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-colors sm:h-9 sm:w-9 ${
                                          isDone
                                            ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                                            : isSkipped
                                              ? 'border-dashed border-[#8B2838]/55 bg-[#FCF8EF] text-[#8B2838]'
                                              : 'border-[#D5B56E] bg-[#FCF8EF] text-transparent hover:border-[#173D32]'
                                        } ${readOnly ? 'cursor-default' : 'cursor-pointer'}`}
                                      >
                                        {isBusy ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#173D32]" />
                                        ) : isDone ? (
                                          <Check className="h-4 w-4" />
                                        ) : isSkipped ? (
                                          <span className="h-1.5 w-1.5 rounded-full bg-[#8B2838]" />
                                        ) : (
                                          <Check className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                    </div>

                                    {/* Activity Content */}
                                    <div className="min-w-0 flex-1 border-b border-[#173D32]/10 pb-4 last:border-b-0">
                                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                                        <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-[#8B2838]">
                                          <Clock className="h-3.5 w-3.5 shrink-0" />
                                          {formatTimeRange(activity.startTime, activity.endTime)}
                                        </span>
                                        {duration ? (
                                          <span className="tabular-nums text-[#49635A]">
                                            ({duration})
                                          </span>
                                        ) : null}
                                        <span
                                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${meta.toneClass}`}
                                        >
                                          <Icon className="h-3 w-3 shrink-0" />
                                          {meta.label}
                                        </span>
                                        {isSkipped ? (
                                          <span className="text-[11px] font-semibold text-[#8B2838]">
                                            Skipped
                                          </span>
                                        ) : null}
                                      </div>

                                      <div className="mt-1.5 flex items-start justify-between gap-3">
                                        <h4
                                          className={`font-sans-body text-[15px] font-semibold leading-snug ${
                                            isDone
                                              ? 'text-[#49635A] line-through'
                                              : isSkipped
                                                ? 'text-[#49635A]/80'
                                                : 'text-[#173D32]'
                                          }`}
                                        >
                                          {activity.title}
                                        </h4>
                                        {activity.estimatedCost > 0 ? (
                                          <span className="shrink-0 text-sm font-semibold tabular-nums text-[#173D32]">
                                            {formatVnd(activity.estimatedCost)}
                                          </span>
                                        ) : null}
                                      </div>

                                      {activityLocations.length === 1 ? (() => {
                                        const spot = activityLocations[0];
                                        const spotHref = buildGoogleMapsUrl({
                                          mapsUrl: spot.mapsUrl,
                                          locationName: spot.name,
                                          address: spot.address,
                                        });
                                        const spotLabel = [spot.name, spot.address]
                                          .map((s) => s.trim())
                                          .filter(Boolean)
                                          .join(' · ');
                                        return (
                                          <div className="mt-1.5 space-y-0.5 text-xs text-[#49635A]">
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                              {spotLabel ? (
                                                <span className="inline-flex items-center gap-1">
                                                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8B2838]" />
                                                  <span className="break-words">{spotLabel}</span>
                                                </span>
                                              ) : null}
                                              {spotHref ? (
                                                <a
                                                  href={spotHref}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="inline-flex items-center gap-1 font-medium text-[#173D32] underline decoration-[#D5B56E] underline-offset-2 hover:text-[#8B2838] whitespace-nowrap shrink-0"
                                                >
                                                  Open in Maps
                                                  <ExternalLink className="h-3 w-3" />
                                                </a>
                                              ) : null}
                                            </div>
                                            {spot.note ? (
                                              <p className="pl-4.5 text-[11px] italic text-[#49635A]/90">
                                                {spot.note}
                                              </p>
                                            ) : null}
                                          </div>
                                        );
                                      })() : activityLocations.length > 1 ? (
                                        <div className="mt-2 space-y-1.5">
                                          <p className="text-[11px] font-semibold tracking-wide text-[#49635A] uppercase">
                                            {activity.category === 'Food'
                                              ? `${activityLocations.length} shop options`
                                              : `${activityLocations.length} place options`}
                                          </p>
                                          <ul className="space-y-1.5">
                                            {activityLocations.map((spot, spotIdx) => {
                                              const spotHref = buildGoogleMapsUrl({
                                                mapsUrl: spot.mapsUrl,
                                                locationName: spot.name,
                                                address: spot.address,
                                              });
                                              const spotTitle = spot.name.trim() || spot.address.trim() || `Option ${spotIdx + 1}`;
                                              const spotAddress = spot.name.trim() ? spot.address.trim() : '';
                                              return (
                                                <li
                                                  key={spot.id}
                                                  className={`flex flex-wrap items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                                                    spot.isSelected
                                                      ? 'border-[#173D32]/30 bg-[#173D32]/[0.04]'
                                                      : 'border-[#173D32]/10 bg-white/75'
                                                  }`}
                                                >
                                                  <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                                      <span className="font-semibold tabular-nums text-[#8B2838]">
                                                        {spotIdx + 1}.
                                                      </span>
                                                      <span className="font-semibold text-[#173D32] break-words">
                                                        {spotTitle}
                                                      </span>
                                                      {spot.isSelected ? (
                                                        <span className="text-[11px] font-semibold text-[#173D32]">
                                                          · Chosen
                                                        </span>
                                                      ) : null}
                                                    </div>
                                                    {spotAddress ? (
                                                      <p className="mt-0.5 text-[11px] text-[#49635A] break-words">
                                                        {spotAddress}
                                                      </p>
                                                    ) : null}
                                                    {spot.note ? (
                                                      <p className="mt-0.5 text-[11px] italic text-[#49635A]/90 break-words">
                                                        {spot.note}
                                                      </p>
                                                    ) : null}
                                                  </div>

                                                  <div className="flex items-center gap-2 shrink-0">
                                                    {!readOnly ? (
                                                      <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                          handleToggleLocationChoice(activity, spot.id)
                                                        }
                                                        aria-pressed={Boolean(spot.isSelected)}
                                                        aria-label={
                                                          spot.isSelected
                                                            ? `Unselect "${spotTitle}"`
                                                            : `Choose "${spotTitle}"`
                                                        }
                                                        className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                                                          spot.isSelected
                                                            ? 'bg-[#173D32] text-[#F8F0DF]'
                                                            : 'text-[#49635A] hover:bg-[#173D32]/8 hover:text-[#173D32]'
                                                        }`}
                                                      >
                                                        <Star
                                                          className={`h-3 w-3 ${
                                                            spot.isSelected
                                                              ? 'fill-[#D5B56E] text-[#D5B56E]'
                                                              : ''
                                                          }`}
                                                        />
                                                        {spot.isSelected ? 'Chosen' : 'Pick'}
                                                      </button>
                                                    ) : null}
                                                    {spotHref ? (
                                                      <a
                                                        href={spotHref}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex min-h-[30px] items-center gap-1 font-medium text-[#173D32] underline decoration-[#D5B56E] underline-offset-2 hover:text-[#8B2838] whitespace-nowrap shrink-0"
                                                      >
                                                        Maps
                                                        <ExternalLink className="h-3 w-3" />
                                                      </a>
                                                    ) : null}
                                                  </div>
                                                </li>
                                              );
                                            })}
                                          </ul>
                                        </div>
                                      ) : null}

                                      {activity.notes ? (
                                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#49635A]">
                                          {activity.notes}
                                        </p>
                                      ) : null}

                                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-[11px] text-[#49635A]/85">
                                          Added by {authorName(activity.createdBy)}
                                        </span>

                                        {!readOnly ? (
                                          <div className="flex items-center gap-1">
                                            {canReorder ? (
                                              <>
                                                <button
                                                  type="button"
                                                  disabled={untimedIdx <= 0 || isBusy}
                                                  onClick={() =>
                                                    handleMoveUntimed(
                                                      untimedItems,
                                                      activity.id,
                                                      'up'
                                                    )
                                                  }
                                                  aria-label={`Move "${activity.title}" earlier`}
                                                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#49635A] hover:bg-[#173D32]/8 hover:text-[#173D32] disabled:opacity-35"
                                                >
                                                  <ArrowUp className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                  type="button"
                                                  disabled={
                                                    untimedIdx >= untimedItems.length - 1 || isBusy
                                                  }
                                                  onClick={() =>
                                                    handleMoveUntimed(
                                                      untimedItems,
                                                      activity.id,
                                                      'down'
                                                    )
                                                  }
                                                  aria-label={`Move "${activity.title}" later`}
                                                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#49635A] hover:bg-[#173D32]/8 hover:text-[#173D32] disabled:opacity-35"
                                                >
                                                  <ArrowDown className="h-3.5 w-3.5" />
                                                </button>
                                              </>
                                            ) : null}
                                            <button
                                              type="button"
                                              onClick={() => openEditActivity(activity)}
                                              aria-label={`Edit activity "${activity.title}"`}
                                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#49635A] hover:bg-[#173D32]/8 hover:text-[#173D32]"
                                            >
                                              <Pencil className="h-3.5 w-3.5" />
                                              Edit
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setDeletingActivity(activity)}
                                              aria-label={`Delete activity "${activity.title}"`}
                                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#8B2838] hover:bg-[#8B2838]/10"
                                            >
                                              <Trash2 className="h-3.5 w-3.5" />
                                              Delete
                                            </button>
                                          </div>
                                        ) : null}
                                      </div>
                                    </div>
                                  </li>
                                );
                              })}
                            </ol>
                          )}
                        </section>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deletingActivity)}
        title="Delete activity?"
        description={
          deletingActivity
            ? `Remove "${deletingActivity.title}" from ${dream?.title ?? 'this itinerary'}?`
            : ''
        }
        confirmLabel="Delete Activity"
        busy={deleteBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingActivity(null)}
      />
    </>
  );
};
