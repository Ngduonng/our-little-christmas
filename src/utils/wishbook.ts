import type {
  DreamStatus,
  PartnerLabel,
  Priority,
  SecretGiftStatus,
  WishCategory,
} from '../types/models';

export interface ChristmasCountdown {
  isChristmasDay: boolean;
  targetYear: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/**
 * Computes the local-timezone countdown to December 25.
 * On December 25 itself, returns isChristmasDay: true with zeroed counters (never negative).
 * After December 25, automatically targets December 25 of the next year.
 */
export function getChristmasCountdown(now: Date = new Date()): ChristmasCountdown {
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed, December === 11
  const day = now.getDate();

  if (month === 11 && day === 25) {
    return {
      isChristmasDay: true,
      targetYear: year,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }

  const targetYear = month === 11 && day > 25 ? year + 1 : year;
  const target = new Date(targetYear, 11, 25, 0, 0, 0, 0);
  const diffMs = Math.max(0, target.getTime() - now.getTime());

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    isChristmasDay: false,
    targetYear,
    days,
    hours,
    minutes,
    seconds,
  };
}

/**
 * Formats a number in Vietnamese Dong (₫) with thousand separators.
 */
export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : 0;
  const formatted = safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${formatted} ₫`;
}

/**
 * Parses a VND numeric input string (allowing spaces, dots, or commas as thousand separators).
 * Returns 0 for empty input, or NaN for negative / invalid text.
 */
export function parseVndInput(raw: string | number | undefined): number {
  if (raw === undefined || raw === null) return 0;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw) : Number.NaN;
  }
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  if (trimmed.startsWith('-')) return Number.NaN;
  // Strip currency symbol and common thousand separators (dots, commas, spaces)
  const cleaned = trimmed.replace(/[₫\s.,]/g, '');
  if (!/^\d+$/.test(cleaned)) return Number.NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num) : Number.NaN;
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a 10-character uppercase alphanumeric invitation code.
 * Matches Firestore rule regex ^[A-Z0-9]{10}$.
 */
export function generateInviteCode(randomBytes?: Uint8Array): string {
  const bytes = new Uint8Array(10);
  if (randomBytes && randomBytes.length >= 10) {
    bytes.set(randomBytes.subarray(0, 10));
  } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 10; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let code = '';
  for (let i = 0; i < 10; i += 1) {
    code += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return code;
}

export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidInviteCodeFormat(code: string): boolean {
  return /^[A-Z0-9]{10}$/.test(code);
}

const PRIORITY_RANK: Record<Priority, number> = {
  High: 3,
  Medium: 2,
  Low: 1,
};

export interface FilterableWish {
  id: string;
  name: string;
  description: string;
  category: WishCategory;
  priority: Priority;
  createdAtMs: number;
}

export interface WishFilterOptions {
  search: string;
  category: WishCategory | 'All';
  sortBy: 'priority' | 'newest';
}

export function filterAndSortWishes<T extends FilterableWish>(
  wishes: T[],
  options: WishFilterOptions
): T[] {
  const query = options.search.trim().toLowerCase();

  const filtered = wishes.filter((wish) => {
    if (options.category !== 'All' && wish.category !== options.category) {
      return false;
    }
    if (!query) return true;
    return (
      wish.name.toLowerCase().includes(query) ||
      wish.description.toLowerCase().includes(query) ||
      wish.category.toLowerCase().includes(query)
    );
  });

  return [...filtered].sort((a, b) => {
    if (options.sortBy === 'priority') {
      const rankDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      if (rankDiff !== 0) return rankDiff;
    }
    return b.createdAtMs - a.createdAtMs;
  });
}

export interface SummarizableSecretGift {
  status: SecretGiftStatus;
  plannedBudget: number;
}

export interface SecretGiftSummary {
  totalPlannedBudget: number;
  filteredPlannedBudget: number;
  countsByStatus: Record<SecretGiftStatus, number>;
  totalCount: number;
}

export function summarizeSecretGifts<T extends SummarizableSecretGift>(
  gifts: T[],
  statusFilter: SecretGiftStatus | 'All'
): { filtered: T[]; summary: SecretGiftSummary } {
  const countsByStatus: Record<SecretGiftStatus, number> = {
    Planning: 0,
    Preparing: 0,
    Ready: 0,
    Gifted: 0,
  };

  let totalPlannedBudget = 0;
  for (const gift of gifts) {
    countsByStatus[gift.status] += 1;
    totalPlannedBudget += Number.isFinite(gift.plannedBudget) ? Math.max(0, gift.plannedBudget) : 0;
  }

  const filtered =
    statusFilter === 'All' ? gifts : gifts.filter((gift) => gift.status === statusFilter);
  const filteredPlannedBudget = filtered.reduce(
    (sum, g) => sum + (Number.isFinite(g.plannedBudget) ? Math.max(0, g.plannedBudget) : 0),
    0
  );

  return {
    filtered,
    summary: {
      totalPlannedBudget,
      filteredPlannedBudget,
      countsByStatus,
      totalCount: gifts.length,
    },
  };
}

export interface SummarizableSharedDream {
  status: DreamStatus;
  cost: number;
}

export interface SharedDreamsSummary {
  totalCount: number;
  countsByStatus: Record<DreamStatus, number>;
  plannedSpent: number;
  completedSpent: number;
  totalTogetherSpent: number;
  plannedWithCostCount: number;
  completedWithCostCount: number;
}

/**
 * Computes Shared Dreams counts and combined couple spending across Planned and Completed stages.
 * Wishlist items are excluded from spending totals until moved to Planned or Completed.
 */
export function summarizeSharedDreams<T extends SummarizableSharedDream>(
  dreams: T[],
  statusFilter: DreamStatus | 'All'
): { filtered: T[]; summary: SharedDreamsSummary } {
  const countsByStatus: Record<DreamStatus, number> = {
    Wishlist: 0,
    Planned: 0,
    Completed: 0,
  };

  let plannedSpent = 0;
  let completedSpent = 0;
  let plannedWithCostCount = 0;
  let completedWithCostCount = 0;

  for (const dream of dreams) {
    countsByStatus[dream.status] += 1;
    const safeCost = Number.isFinite(dream.cost) && dream.cost > 0 ? Math.round(dream.cost) : 0;
    if (dream.status === 'Planned') {
      plannedSpent += safeCost;
      if (safeCost > 0) plannedWithCostCount += 1;
    } else if (dream.status === 'Completed') {
      completedSpent += safeCost;
      if (safeCost > 0) completedWithCostCount += 1;
    }
  }

  const filtered =
    statusFilter === 'All' ? dreams : dreams.filter((dream) => dream.status === statusFilter);

  return {
    filtered,
    summary: {
      totalCount: dreams.length,
      countsByStatus,
      plannedSpent,
      completedSpent,
      totalTogetherSpent: plannedSpent + completedSpent,
      plannedWithCostCount,
      completedWithCostCount,
    },
  };
}

/**
 * Determines whether a love note is currently sealed (time-locked) for a given viewer.
 * Senders can always view their own letters; recipients are locked until unlockAtMs.
 */
export function isLoveNoteLocked(
  unlockAtMs: number | null,
  viewerUid: string,
  recipientUid: string,
  nowMs: number = Date.now()
): boolean {
  if (!unlockAtMs) return false;
  if (viewerUid !== recipientUid) return false;
  return nowMs < unlockAtMs;
}

export interface UnlockCountdown {
  unlocked: boolean;
  days: number;
  hours: number;
  minutes: number;
}

export function getUnlockCountdown(
  unlockAtMs: number,
  nowMs: number = Date.now()
): UnlockCountdown {
  const diff = unlockAtMs - nowMs;
  if (diff <= 0) {
    return { unlocked: true, days: 0, hours: 0, minutes: 0 };
  }
  const totalMinutes = Math.ceil(diff / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  return { unlocked: false, days, hours, minutes };
}

/**
 * Returns local-timezone Date for the upcoming December 25 at 00:00:00.
 */
export function getNextChristmasUnlockDate(now: Date = new Date()): Date {
  const year = now.getFullYear();
  const thisChristmas = new Date(year, 11, 25, 0, 0, 0, 0);
  if (now.getTime() < thisChristmas.getTime()) {
    return thisChristmas;
  }
  return new Date(year + 1, 11, 25, 0, 0, 0, 0);
}

export function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidImageSource(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) {
    return (
      trimmed.length >= 24 &&
      trimmed.length <= 450_000 &&
      (trimmed.startsWith('data:image/jpeg;base64,') ||
        trimmed.startsWith('data:image/png;base64,') ||
        trimmed.startsWith('data:image/webp;base64,'))
    );
  }
  return trimmed.length <= 1000 && isValidHttpUrl(trimmed);
}

export function isValidDateInput(raw: string): boolean {
  if (!raw.trim()) return true;
  return /^\d{4}-\d{2}-\d{2}$/.test(raw.trim());
}

export type ValidationErrors<T extends string> = Partial<Record<T, string>>;

export function validateProfileInput(input: {
  displayName: string;
  nickname: string;
  avatarUrl: string;
  partnerLabel: PartnerLabel;
}): ValidationErrors<'displayName' | 'nickname' | 'avatarUrl' | 'partnerLabel'> {
  const errors: ValidationErrors<'displayName' | 'nickname' | 'avatarUrl' | 'partnerLabel'> = {};
  const displayName = input.displayName.trim();
  const nickname = input.nickname.trim();
  const avatarUrl = input.avatarUrl.trim();

  if (!displayName) errors.displayName = 'Please enter your display name.';
  else if (displayName.length > 80) errors.displayName = 'Display name must be 80 characters or fewer.';

  if (!nickname) errors.nickname = 'Please enter a cozy nickname.';
  else if (nickname.length > 40) errors.nickname = 'Nickname must be 40 characters or fewer.';

  if (avatarUrl && !isValidImageSource(avatarUrl)) {
    errors.avatarUrl = 'Please upload a valid JPG, PNG, or WebP image.';
  }

  if (input.partnerLabel !== 'Him' && input.partnerLabel !== 'Her') {
    errors.partnerLabel = 'Please choose Him or Her.';
  }

  return errors;
}

export function validateWishInput(input: {
  name: string;
  description: string;
  imageUrl: string;
  productUrl: string;
  estimatedPrice: string | number;
}): ValidationErrors<'name' | 'description' | 'imageUrl' | 'productUrl' | 'estimatedPrice'> {
  const errors: ValidationErrors<
    'name' | 'description' | 'imageUrl' | 'productUrl' | 'estimatedPrice'
  > = {};

  const name = input.name.trim();
  if (!name) errors.name = 'Please give your wish a title.';
  else if (name.length > 140) errors.name = 'Wish title must be 140 characters or fewer.';

  if (input.description.trim().length > 1000) {
    errors.description = 'Description must be 1,000 characters or fewer.';
  }

  const imageUrl = input.imageUrl.trim();
  if (imageUrl && !isValidImageSource(imageUrl)) {
    errors.imageUrl = 'Please upload a valid JPG, PNG, or WebP image.';
  }

  const productUrl = input.productUrl.trim();
  if (productUrl && !isValidHttpUrl(productUrl)) {
    errors.productUrl = 'Product link must start with http:// or https://.';
  } else if (productUrl.length > 1000) {
    errors.productUrl = 'Product link is too long.';
  }

  const priceNum =
    typeof input.estimatedPrice === 'number'
      ? input.estimatedPrice
      : Number(String(input.estimatedPrice).replace(/[^\d.-]/g, '') || '0');
  if (!Number.isFinite(priceNum) || priceNum < 0 || priceNum > 100_000_000_000) {
    errors.estimatedPrice = 'Please enter a valid price in VND (0 or higher).';
  }

  return errors;
}

export function validateSecretGiftInput(input: {
  giftName: string;
  imageUrl: string;
  productUrl: string;
  personalNote: string;
  plannedBudget: string | number;
  expectedGiftDate: string;
}): ValidationErrors<
  'giftName' | 'imageUrl' | 'productUrl' | 'personalNote' | 'plannedBudget' | 'expectedGiftDate'
> {
  const errors: ValidationErrors<
    'giftName' | 'imageUrl' | 'productUrl' | 'personalNote' | 'plannedBudget' | 'expectedGiftDate'
  > = {};

  const giftName = input.giftName.trim();
  if (!giftName) errors.giftName = 'Please enter a gift name.';
  else if (giftName.length > 140) errors.giftName = 'Gift name must be 140 characters or fewer.';

  const imageUrl = input.imageUrl.trim();
  if (imageUrl && !isValidImageSource(imageUrl)) {
    errors.imageUrl = 'Please upload a valid JPG, PNG, or WebP image.';
  }

  const productUrl = input.productUrl.trim();
  if (productUrl && !isValidHttpUrl(productUrl)) {
    errors.productUrl = 'Product link must start with http:// or https://.';
  }

  if (input.personalNote.trim().length > 1200) {
    errors.personalNote = 'Personal note must be 1,200 characters or fewer.';
  }

  const budget =
    typeof input.plannedBudget === 'number'
      ? input.plannedBudget
      : Number(String(input.plannedBudget).replace(/[^\d.-]/g, '') || '0');
  if (!Number.isFinite(budget) || budget < 0 || budget > 100_000_000_000) {
    errors.plannedBudget = 'Please enter a valid planned budget in VND.';
  }

  if (!isValidDateInput(input.expectedGiftDate)) {
    errors.expectedGiftDate = 'Please choose a valid date (YYYY-MM-DD).';
  }

  return errors;
}

export function validateDreamInput(input: {
  title: string;
  description: string;
  imageUrl: string;
  targetDate: string;
  status: DreamStatus;
  cost?: string | number;
}): ValidationErrors<'title' | 'description' | 'imageUrl' | 'targetDate' | 'cost'> {
  const errors: ValidationErrors<'title' | 'description' | 'imageUrl' | 'targetDate' | 'cost'> = {};
  const title = input.title.trim();
  if (!title) errors.title = 'Please name your shared dream.';
  else if (title.length > 140) errors.title = 'Title must be 140 characters or fewer.';

  if (input.description.trim().length > 1500) {
    errors.description = 'Description must be 1,500 characters or fewer.';
  }

  const imageUrl = input.imageUrl.trim();
  if (imageUrl && !isValidImageSource(imageUrl)) {
    errors.imageUrl = 'Please upload a valid JPG, PNG, or WebP image.';
  }

  if (!isValidDateInput(input.targetDate)) {
    errors.targetDate = 'Please choose a valid target date.';
  }

  if (input.cost !== undefined && String(input.cost).trim() !== '') {
    const parsedCost = parseVndInput(input.cost);
    if (!Number.isFinite(parsedCost) || parsedCost < 0 || parsedCost > 100_000_000_000) {
      errors.cost = 'Please enter a valid cost in VND (0 or higher).';
    }
  }

  return errors;
}

export function validateLoveNoteInput(input: {
  title: string;
  content: string;
}): ValidationErrors<'title' | 'content'> {
  const errors: ValidationErrors<'title' | 'content'> = {};
  const title = input.title.trim();
  const content = input.content.trim();

  if (!title) errors.title = 'Please add a subject line for your letter.';
  else if (title.length > 140) errors.title = 'Title must be 140 characters or fewer.';

  if (!content) errors.content = 'Write a few words from your heart.';
  else if (content.length > 5000) errors.content = 'Letter must be 5,000 characters or fewer.';

  return errors;
}

export function validateMemoryInput(input: {
  imageUrl: string;
  caption: string;
  memoryDate: string;
}): ValidationErrors<'imageUrl' | 'caption' | 'memoryDate'> {
  const errors: ValidationErrors<'imageUrl' | 'caption' | 'memoryDate'> = {};
  const imageUrl = input.imageUrl.trim();
  const caption = input.caption.trim();

  if (!imageUrl) errors.imageUrl = 'Please upload a photo for this memory.';
  else if (!isValidImageSource(imageUrl)) errors.imageUrl = 'Please upload a valid JPG, PNG, or WebP photo.';

  if (!caption) errors.caption = 'Please write a short caption for this moment.';
  else if (caption.length > 600) errors.caption = 'Caption must be 600 characters or fewer.';

  if (!isValidDateInput(input.memoryDate)) {
    errors.memoryDate = 'Please select a valid memory date.';
  }

  return errors;
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * A member can leave their couple space to join another partner's space only while
 * they are the sole member (no second partner has joined yet).
 */
export function canLeaveCoupleSpace(
  memberIds: ReadonlyArray<string>,
  uid: string
): boolean {
  return Boolean(uid) && memberIds.length === 1 && memberIds[0] === uid;
}
