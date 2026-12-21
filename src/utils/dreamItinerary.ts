import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_STATUSES,
  type ActivityCategory,
  type ActivityLocation,
  type ActivityStatus,
  type SharedDreamActivity,
} from '../types/models';
import { isValidHttpUrl, parseVndInput, type ValidationErrors } from './wishbook';

export const DEFAULT_ACTIVITY_CURRENCY = 'VND';
export const MAX_ACTIVITY_COST_VND = 100_000_000_000;
export const MAX_BATCH_WRITE_OPS = 450;
export const MAX_ACTIVITY_LOCATIONS = 15;

export type ActivityTemplateId =
  | 'meal'
  | 'visit'
  | 'transport'
  | 'hotel'
  | 'custom';

export interface ActivityLocationFormItem {
  id: string;
  name: string;
  address: string;
  mapsUrl: string;
  note: string;
  isSelected: boolean;
}

export interface ActivityFormValues {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  category: ActivityCategory;
  locationName: string;
  address: string;
  mapsUrl: string;
  locations: ActivityLocationFormItem[];
  notes: string;
  estimatedCost: string;
  status: ActivityStatus;
}

export interface ActivityTemplate {
  id: ActivityTemplateId;
  label: string;
  description: string;
  defaults: Partial<ActivityFormValues>;
}

export const ACTIVITY_TEMPLATES: ActivityTemplate[] = [
  {
    id: 'meal',
    label: 'Meal',
    description: 'Breakfast, lunch, dinner, or cafe',
    defaults: {
      title: 'Meal together',
      category: 'Food',
      startTime: '12:00',
      endTime: '13:30',
      notes: '',
    },
  },
  {
    id: 'visit',
    label: 'Visit a place',
    description: 'Sightseeing, museum, or viewpoint',
    defaults: {
      title: 'Visit local attraction',
      category: 'Attraction',
      startTime: '09:30',
      endTime: '11:00',
      notes: '',
    },
  },
  {
    id: 'transport',
    label: 'Transportation',
    description: 'Flight, train, taxi, or transfer',
    defaults: {
      title: 'Transfer / ride',
      category: 'Transport',
      startTime: '08:00',
      endTime: '09:00',
      notes: '',
    },
  },
  {
    id: 'hotel',
    label: 'Hotel check-in',
    description: 'Check-in, rest, or cabin arrival',
    defaults: {
      title: 'Hotel check-in',
      category: 'Accommodation',
      startTime: '14:00',
      endTime: '15:00',
      notes: '',
    },
  },
  {
    id: 'custom',
    label: 'Custom activity',
    description: 'Start from a blank plan',
    defaults: {
      title: '',
      category: 'Other',
      startTime: '',
      endTime: '',
      notes: '',
    },
  },
];

export type ActivityFormErrorKey =
  | 'title'
  | 'date'
  | 'startTime'
  | 'endTime'
  | 'category'
  | 'status'
  | 'locationName'
  | 'address'
  | 'mapsUrl'
  | 'locations'
  | 'notes'
  | 'estimatedCost';

export interface LocationRowError {
  name?: string;
  address?: string;
  mapsUrl?: string;
  note?: string;
}

export interface ActivitySortable {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  sortOrder: number;
  status: ActivityStatus;
  estimatedCost: number;
  createdAtMs?: number;
}

export interface ItineraryDayGroup<T extends ActivitySortable> {
  date: string;
  dayNumber: number;
  heading: string;
  shortDate: string;
  items: T[];
  completedCount: number;
  skippedCount: number;
  totalCount: number;
}

export interface ItineraryProgress {
  total: number;
  completed: number;
  skipped: number;
  planned: number;
  percent: number;
  estimatedTotalVnd: number;
}

/**
 * Formats a JS Date into a local calendar string YYYY-MM-DD (never shifted by UTC).
 */
export function formatLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a local YYYY-MM-DD string into a Date at local midnight, or null if invalid.
 */
export function parseLocalDateString(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    return null;
  }
  return dt;
}

export function isValidCalendarDate(raw: string): boolean {
  return parseLocalDateString(raw) !== null;
}

/**
 * Validates a 24-hour HH:MM time string. Empty string is treated as invalid here;
 * callers handle optionality explicitly.
 */
export function isValidTimeString(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) return false;
  return true;
}

export function timeToMinutes(raw: string): number | null {
  if (!isValidTimeString(raw)) return null;
  const [h, m] = raw.trim().split(':').map(Number);
  return h * 60 + m;
}

export function formatItineraryDayHeading(dateStr: string): string {
  const dt = parseLocalDateString(dateStr);
  if (!dt) return dateStr;
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatItineraryShortDate(dateStr: string): string {
  const dt = parseLocalDateString(dateStr);
  if (!dt) return dateStr;
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function getNextDayDateString(dateStr: string): string {
  const base = parseLocalDateString(dateStr) ?? new Date();
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1);
  return formatLocalDateString(next);
}

export function formatTimeRange(startTime: string, endTime: string): string {
  const start = startTime.trim();
  const end = endTime.trim();
  if (start && end) return `${start}–${end}`;
  if (start) return start;
  if (end) return `Until ${end}`;
  return 'Anytime';
}

export function formatDurationLabel(startTime: string, endTime: string): string {
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if (startMin === null || endMin === null || endMin <= startMin) return '';
  const diff = endMin - startMin;
  const hours = Math.floor(diff / 60);
  const minutes = diff % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}

/**
 * Resolves an external Google Maps URL safely without requiring an API key.
 * - Uses the explicit URL when provided and valid (http:// or https://).
 * - Otherwise generates a Google Maps search link from locationName / address.
 * - Never invents coordinates, distances, or travel durations.
 */
export function buildGoogleMapsUrl(input: {
  mapsUrl?: string;
  locationName?: string;
  address?: string;
}): string {
  const explicit = (input.mapsUrl ?? '').trim();
  if (explicit && isValidHttpUrl(explicit)) {
    return explicit;
  }

  const parts = [(input.locationName ?? '').trim(), (input.address ?? '').trim()].filter(Boolean);
  if (parts.length === 0) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.join(', '))}`;
}

export function isExplicitMapsUrl(mapsUrl?: string): boolean {
  const explicit = (mapsUrl ?? '').trim();
  return Boolean(explicit && isValidHttpUrl(explicit));
}

let locationCounter = 0;

export function createLocationId(): string {
  locationCounter += 1;
  return `loc_${Date.now().toString(36)}_${locationCounter.toString(36)}`;
}

export function createEmptyLocationOption(id?: string): ActivityLocationFormItem {
  return {
    id: id ?? createLocationId(),
    name: '',
    address: '',
    mapsUrl: '',
    note: '',
    isSelected: false,
  };
}

/**
 * Normalizes Firestore activity location data into a clean, bounded ActivityLocation list.
 * Automatically migrates legacy single-location fields (locationName / address / mapsUrl)
 * when the `locations` array is absent.
 */
export function normalizeActivityLocations(raw: {
  locations?: unknown;
  locationName?: string;
  address?: string;
  mapsUrl?: string;
}): ActivityLocation[] {
  const result: ActivityLocation[] = [];

  if (Array.isArray(raw.locations)) {
    let hasSelected = false;
    for (let i = 0; i < raw.locations.length && result.length < MAX_ACTIVITY_LOCATIONS; i += 1) {
      const entry = raw.locations[i];
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 140) : '';
      const address = typeof obj.address === 'string' ? obj.address.trim().slice(0, 240) : '';
      const mapsUrl = typeof obj.mapsUrl === 'string' ? obj.mapsUrl.trim().slice(0, 1000) : '';
      const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 200) : '';
      if (!name && !address && !mapsUrl && !note) continue;

      const rawId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 64) : `loc_${i + 1}`;
      const isSelected = Boolean(obj.isSelected) && !hasSelected;
      if (isSelected) hasSelected = true;

      const normalized: ActivityLocation = {
        id: rawId,
        name,
        address,
        mapsUrl,
      };
      if (note) normalized.note = note;
      if (isSelected) normalized.isSelected = true;
      result.push(normalized);
    }
    return result;
  }

  const legacyName = (raw.locationName ?? '').trim().slice(0, 140);
  const legacyAddress = (raw.address ?? '').trim().slice(0, 240);
  const legacyMapsUrl = (raw.mapsUrl ?? '').trim().slice(0, 1000);
  if (legacyName || legacyAddress || legacyMapsUrl) {
    result.push({
      id: 'loc_primary',
      name: legacyName,
      address: legacyAddress,
      mapsUrl: legacyMapsUrl,
    });
  }
  return result;
}

/**
 * Derives legacy single-location fields from a multi-location list so email digests
 * and legacy readers always show the preferred (or first) spot.
 */
export function derivePrimaryLocation(locations: ReadonlyArray<ActivityLocation>): {
  locationName: string;
  address: string;
  mapsUrl: string;
} {
  if (locations.length === 0) {
    return { locationName: '', address: '', mapsUrl: '' };
  }
  const chosen = locations.find((loc) => loc.isSelected) ?? locations[0];
  return {
    locationName: chosen.name.trim(),
    address: chosen.address.trim(),
    mapsUrl: chosen.mapsUrl.trim(),
  };
}

/**
 * Toggles which spot is marked as the chosen / preferred place on an activity.
 * Clicking an unselected spot selects it and clears others; clicking the already-selected spot clears it.
 */
export function toggleSelectedLocation(
  locations: ReadonlyArray<ActivityLocation>,
  targetId: string
): ActivityLocation[] {
  const target = locations.find((loc) => loc.id === targetId);
  if (!target) return locations.slice();
  const nextSelected = !target.isSelected;
  return locations.map((loc) => {
    const copy: ActivityLocation = {
      id: loc.id,
      name: loc.name,
      address: loc.address,
      mapsUrl: loc.mapsUrl,
    };
    if (loc.note) copy.note = loc.note;
    if (nextSelected && loc.id === targetId) {
      copy.isSelected = true;
    }
    return copy;
  });
}

export function validateLocationRows(
  locations: ReadonlyArray<Pick<ActivityLocationFormItem, 'name' | 'address' | 'mapsUrl' | 'note'>>
): { rowErrors: Record<number, LocationRowError>; listError?: string } {
  const rowErrors: Record<number, LocationRowError> = {};
  if (locations.length > MAX_ACTIVITY_LOCATIONS) {
    return {
      rowErrors,
      listError: `You can add up to ${MAX_ACTIVITY_LOCATIONS} places per activity.`,
    };
  }

  locations.forEach((loc, idx) => {
    const err: LocationRowError = {};
    const name = loc.name.trim();
    const address = loc.address.trim();
    const mapsUrl = loc.mapsUrl.trim();
    const note = loc.note.trim();

    if (name.length > 140) {
      err.name = 'Place name must be 140 characters or fewer.';
    }
    if (address.length > 240) {
      err.address = 'Address must be 240 characters or fewer.';
    }
    if (mapsUrl) {
      if (mapsUrl.length > 1000) {
        err.mapsUrl = 'Google Maps link must be 1,000 characters or fewer.';
      } else if (!isValidHttpUrl(mapsUrl)) {
        err.mapsUrl = 'Link must start with http:// or https://.';
      }
    }
    if (note.length > 200) {
      err.note = 'Short note must be 200 characters or fewer.';
    }
    if (note && !name && !address && !mapsUrl) {
      err.name = 'Enter a place name, address, or Maps link for this option.';
    }

    if (Object.keys(err).length > 0) {
      rowErrors[idx] = err;
    }
  });

  return { rowErrors };
}

export function createInitialActivityForm(
  defaultDate: string,
  template?: ActivityTemplate
): ActivityFormValues {
  const baseDate = isValidCalendarDate(defaultDate) ? defaultDate : formatLocalDateString();
  const d = template?.defaults;
  return {
    title: d?.title ?? '',
    date: baseDate,
    startTime: d?.startTime ?? '',
    endTime: d?.endTime ?? '',
    category: d?.category ?? 'Attraction',
    locationName: d?.locationName ?? '',
    address: d?.address ?? '',
    mapsUrl: d?.mapsUrl ?? '',
    locations: [createEmptyLocationOption()],
    notes: d?.notes ?? '',
    estimatedCost: d?.estimatedCost ?? '',
    status: 'Planned',
  };
}

export function activityToFormValues(activity: SharedDreamActivity): ActivityFormValues {
  const normalized = normalizeActivityLocations({
    locations: activity.locations,
    locationName: activity.locationName,
    address: activity.address,
    mapsUrl: activity.mapsUrl,
  });

  const formLocations: ActivityLocationFormItem[] =
    normalized.length > 0
      ? normalized.map((loc) => ({
          id: loc.id,
          name: loc.name,
          address: loc.address,
          mapsUrl: loc.mapsUrl,
          note: loc.note ?? '',
          isSelected: Boolean(loc.isSelected),
        }))
      : [createEmptyLocationOption()];

  return {
    title: activity.title,
    date: activity.date,
    startTime: activity.startTime,
    endTime: activity.endTime,
    category: activity.category,
    locationName: activity.locationName,
    address: activity.address,
    mapsUrl: activity.mapsUrl,
    locations: formLocations,
    notes: activity.notes,
    estimatedCost: activity.estimatedCost > 0 ? String(Math.round(activity.estimatedCost)) : '',
    status: activity.status,
  };
}

export function validateActivityInput(input: {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  category: ActivityCategory;
  status: ActivityStatus;
  locationName: string;
  address: string;
  mapsUrl: string;
  locations?: ReadonlyArray<Pick<ActivityLocationFormItem, 'name' | 'address' | 'mapsUrl' | 'note'>>;
  notes: string;
  estimatedCost: string | number;
}): ValidationErrors<ActivityFormErrorKey> {
  const errors: ValidationErrors<ActivityFormErrorKey> = {};

  const title = input.title.trim();
  if (!title) {
    errors.title = 'Please enter an activity title.';
  } else if (title.length > 120) {
    errors.title = 'Title must be 120 characters or fewer.';
  }

  const date = input.date.trim();
  if (!date) {
    errors.date = 'Please select a date.';
  } else if (!isValidCalendarDate(date)) {
    errors.date = 'Please enter a valid calendar date (YYYY-MM-DD).';
  }

  const startTime = input.startTime.trim();
  const endTime = input.endTime.trim();

  if (startTime && !isValidTimeString(startTime)) {
    errors.startTime = 'Use 24-hour time format (HH:MM).';
  }
  if (endTime && !isValidTimeString(endTime)) {
    errors.endTime = 'Use 24-hour time format (HH:MM).';
  }
  if (startTime && endTime && !errors.startTime && !errors.endTime) {
    const startMin = timeToMinutes(startTime)!;
    const endMin = timeToMinutes(endTime)!;
    if (endMin <= startMin) {
      errors.endTime = 'End time must be later than start time.';
    }
  }

  if (!ACTIVITY_CATEGORIES.includes(input.category)) {
    errors.category = 'Please choose a valid category.';
  }

  if (!ACTIVITY_STATUSES.includes(input.status)) {
    errors.status = 'Please choose a valid status.';
  }

  if (input.locations) {
    const { rowErrors, listError } = validateLocationRows(input.locations);
    if (listError) {
      errors.locations = listError;
    } else if (Object.keys(rowErrors).length > 0) {
      errors.locations = 'Please check the highlighted place details.';
    }
  } else {
    if (input.locationName.trim().length > 140) {
      errors.locationName = 'Location name must be 140 characters or fewer.';
    }

    if (input.address.trim().length > 240) {
      errors.address = 'Address must be 240 characters or fewer.';
    }

    const mapsUrl = input.mapsUrl.trim();
    if (mapsUrl) {
      if (mapsUrl.length > 1000) {
        errors.mapsUrl = 'Google Maps link must be 1,000 characters or fewer.';
      } else if (!isValidHttpUrl(mapsUrl)) {
        errors.mapsUrl = 'Link must start with http:// or https://.';
      }
    }
  }

  if (input.notes.trim().length > 1200) {
    errors.notes = 'Notes must be 1,200 characters or fewer.';
  }

  const rawCost =
    typeof input.estimatedCost === 'string' ? input.estimatedCost.trim() : input.estimatedCost;
  if (rawCost !== '') {
    const parsed = parseVndInput(rawCost);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_ACTIVITY_COST_VND) {
      errors.estimatedCost = 'Estimated cost must be 0 or higher (up to 100 billion VND).';
    }
  }

  return errors;
}

/**
 * Sorts activities by:
 * 1) Date ascending (YYYY-MM-DD)
 * 2) Timed activities (with startTime) before untimed activities
 * 3) startTime ascending
 * 4) endTime ascending (earlier end first when tied)
 * 5) sortOrder ascending
 * 6) createdAtMs ascending
 */
export function compareActivities(a: ActivitySortable, b: ActivitySortable): number {
  const dateCmp = a.date.localeCompare(b.date);
  if (dateCmp !== 0) return dateCmp;

  const aStart = a.startTime.trim();
  const bStart = b.startTime.trim();
  const aHasTime = Boolean(aStart);
  const bHasTime = Boolean(bStart);

  if (aHasTime !== bHasTime) {
    return aHasTime ? -1 : 1;
  }

  if (aHasTime && bHasTime) {
    const startCmp = aStart.localeCompare(bStart);
    if (startCmp !== 0) return startCmp;

    const aEnd = a.endTime.trim();
    const bEnd = b.endTime.trim();
    if (aEnd !== bEnd) {
      if (!aEnd) return 1;
      if (!bEnd) return -1;
      const endCmp = aEnd.localeCompare(bEnd);
      if (endCmp !== 0) return endCmp;
    }
  }

  const orderA = Number.isFinite(a.sortOrder) ? a.sortOrder : 0;
  const orderB = Number.isFinite(b.sortOrder) ? b.sortOrder : 0;
  if (orderA !== orderB) return orderA - orderB;

  const createdA = a.createdAtMs ?? Number.MAX_SAFE_INTEGER;
  const createdB = b.createdAtMs ?? Number.MAX_SAFE_INTEGER;
  if (createdA !== createdB) return createdA - createdB;

  return a.id.localeCompare(b.id);
}

/**
 * Groups activities by local calendar date YYYY-MM-DD in ascending chronological order.
 * extraDates allows displaying newly added empty days clearly before adding their first activity.
 */
export function groupActivitiesByDate<T extends ActivitySortable>(
  activities: T[],
  extraDates: ReadonlyArray<string> = []
): ItineraryDayGroup<T>[] {
  const map = new Map<string, T[]>();

  for (const rawDate of extraDates) {
    if (isValidCalendarDate(rawDate) && !map.has(rawDate)) {
      map.set(rawDate, []);
    }
  }

  for (const item of activities) {
    const key = isValidCalendarDate(item.date) ? item.date : formatLocalDateString();
    const list = map.get(key);
    if (list) {
      list.push(item);
    } else {
      map.set(key, [item]);
    }
  }

  const sortedDates = Array.from(map.keys()).sort((a, b) => a.localeCompare(b));

  return sortedDates.map((date, idx) => {
    const items = (map.get(date) ?? []).slice().sort(compareActivities);
    let completedCount = 0;
    let skippedCount = 0;
    for (const item of items) {
      if (item.status === 'Done') completedCount += 1;
      else if (item.status === 'Skipped') skippedCount += 1;
    }
    return {
      date,
      dayNumber: idx + 1,
      heading: formatItineraryDayHeading(date),
      shortDate: formatItineraryShortDate(date),
      items,
      completedCount,
      skippedCount,
      totalCount: items.length,
    };
  });
}

export function computeItineraryProgress(
  activities: ReadonlyArray<Pick<ActivitySortable, 'status' | 'estimatedCost'>>
): ItineraryProgress {
  let completed = 0;
  let skipped = 0;
  let planned = 0;
  let estimatedTotalVnd = 0;

  for (const act of activities) {
    if (act.status === 'Done') completed += 1;
    else if (act.status === 'Skipped') skipped += 1;
    else planned += 1;

    if (Number.isFinite(act.estimatedCost) && act.estimatedCost > 0) {
      estimatedTotalVnd += Math.round(act.estimatedCost);
    }
  }

  const total = activities.length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    completed,
    skipped,
    planned,
    percent,
    estimatedTotalVnd,
  };
}

export function getNextSortOrder(
  activities: ReadonlyArray<Pick<ActivitySortable, 'date' | 'sortOrder'>>,
  date: string
): number {
  let maxOrder = -1;
  for (const act of activities) {
    if (act.date === date && Number.isFinite(act.sortOrder)) {
      maxOrder = Math.max(maxOrder, act.sortOrder);
    }
  }
  return maxOrder + 1;
}

/**
 * Computes new sortOrder updates for reordering untimed activities within a single day.
 * Normalizes order values across all untimed items when ties exist so moves always persist cleanly.
 */
export function computeUntimedReorderUpdates(
  untimedDayItems: ReadonlyArray<Pick<ActivitySortable, 'id' | 'sortOrder'>>,
  movingId: string,
  direction: 'up' | 'down'
): { id: string; sortOrder: number }[] {
  const index = untimedDayItems.findIndex((item) => item.id === movingId);
  if (index === -1) return [];
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= untimedDayItems.length) return [];

  const reordered = untimedDayItems.slice();
  const [moved] = reordered.splice(index, 1);
  reordered.splice(targetIndex, 0, moved);

  const updates: { id: string; sortOrder: number }[] = [];
  for (let i = 0; i < reordered.length; i += 1) {
    const item = reordered[i];
    if (item.sortOrder !== i) {
      updates.push({ id: item.id, sortOrder: i });
    }
  }
  return updates;
}

/**
 * Splits items into bounded chunks for Firestore writeBatch operations (limit 500 ops/batch).
 */
export function chunkBatchItems<T>(
  items: ReadonlyArray<T>,
  maxChunkSize: number = MAX_BATCH_WRITE_OPS
): T[][] {
  const size = Math.max(1, Math.floor(maxChunkSize));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}
