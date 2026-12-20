import type {
  DreamExpense,
  DreamStatus,
  ExpenseBeneficiary,
  PartnerLabel,
} from '../types/models';
import { isValidDateInput, parseVndInput, type ValidationErrors } from './wishbook';

export const MAX_EXPENSES_PER_DREAM = 100;
export const MAX_EXPENSE_AMOUNT_VND = 100_000_000_000;

export interface ExpenseLedgerSummary {
  total: number;
  itemCount: number;
  paidByHim: number;
  paidByHer: number;
  forHim: number;
  forHer: number;
  forBoth: number;
  himShare: number;
  herShare: number;
  /**
   * Net balance from Him's perspective:
   *  > 0 means Her owes Him this amount (VND)
   *  < 0 means Him owes Her |netBalance| (VND)
   *  = 0 means both are even
   */
  himNetBalance: number;
  himPaidRatio: number;
  herPaidRatio: number;
}

export interface DreamExpenseSource {
  id: string;
  title: string;
  status: DreamStatus;
  cost: number;
  expenses: DreamExpense[];
}

export interface FlattenedDreamExpense extends DreamExpense {
  dreamId: string;
  dreamTitle: string;
  dreamStatus: DreamStatus;
}

export interface ExpenseFilterOptions {
  paidBy?: PartnerLabel | 'All';
  forWhom?: ExpenseBeneficiary | 'All';
  dreamId?: string | 'All';
  search?: string;
}

/**
 * Generates a short collision-resistant ID suitable for an embedded Firestore expense row.
 */
export function createExpenseId(): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
      ? Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) =>
          b.toString(16).padStart(2, '0')
        ).join('')
      : Math.floor(Math.random() * 0xffffffff)
          .toString(16)
          .padStart(8, '0');
  return `exp_${Date.now().toString(36)}_${randomPart}`;
}

/**
 * Safely parses raw Firestore expenses array into validated DreamExpense objects.
 */
export function normalizeDreamExpenses(raw: unknown): DreamExpense[] {
  if (!Array.isArray(raw)) return [];
  const items: DreamExpense[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    if (!id || !title) continue;
    const amountRaw = typeof obj.amount === 'number' ? obj.amount : 0;
    const amount = Number.isFinite(amountRaw) && amountRaw >= 0 ? Math.round(amountRaw) : 0;
    const paidBy: PartnerLabel = obj.paidBy === 'Her' ? 'Her' : 'Him';
    const forWhom: ExpenseBeneficiary =
      obj.forWhom === 'Him' || obj.forWhom === 'Her' || obj.forWhom === 'Both'
        ? obj.forWhom
        : 'Both';
    const date = typeof obj.date === 'string' ? obj.date.trim() : '';
    const note = typeof obj.note === 'string' ? obj.note.trim() : '';
    const createdAtMs =
      typeof obj.createdAtMs === 'number' && Number.isFinite(obj.createdAtMs)
        ? Math.round(obj.createdAtMs)
        : 0;
    items.push({ id, title, amount, paidBy, forWhom, date, note, createdAtMs });
  }
  return items;
}

/**
 * Computes the effective total cost of a dream:
 * When itemized expenses exist, returns their exact sum.
 * Otherwise falls back to legacy single-number `cost` for backwards compatibility.
 */
export function computeDreamTotalCost(dream: {
  cost: number;
  expenses?: ReadonlyArray<Pick<DreamExpense, 'amount'>>;
}): number {
  const list = dream.expenses ?? [];
  if (list.length > 0) {
    return list.reduce((sum, item) => {
      const safe = Number.isFinite(item.amount) && item.amount > 0 ? Math.round(item.amount) : 0;
      return sum + safe;
    }, 0);
  }
  return Number.isFinite(dream.cost) && dream.cost > 0 ? Math.round(dream.cost) : 0;
}

/**
 * Summarizes an array of expense rows into total, paid-by totals, beneficiary totals, and net balance.
 */
export function summarizeDreamExpenses(
  expenses: ReadonlyArray<Pick<DreamExpense, 'amount' | 'paidBy' | 'forWhom'>>
): ExpenseLedgerSummary {
  let paidByHim = 0;
  let paidByHer = 0;
  let forHim = 0;
  let forHer = 0;
  let forBoth = 0;
  let himShare = 0;
  let herShare = 0;

  for (const item of expenses) {
    const amount = Number.isFinite(item.amount) && item.amount > 0 ? Math.round(item.amount) : 0;
    if (item.paidBy === 'Him') paidByHim += amount;
    else paidByHer += amount;

    if (item.forWhom === 'Him') {
      forHim += amount;
      himShare += amount;
    } else if (item.forWhom === 'Her') {
      forHer += amount;
      herShare += amount;
    } else {
      forBoth += amount;
      himShare += amount / 2;
      herShare += amount / 2;
    }
  }

  const total = paidByHim + paidByHer;
  const himNetBalance = Math.round(paidByHim - himShare);
  const himPaidRatio = total > 0 ? Math.round((paidByHim / total) * 100) : 50;
  const herPaidRatio = total > 0 ? 100 - himPaidRatio : 50;

  return {
    total,
    itemCount: expenses.length,
    paidByHim,
    paidByHer,
    forHim,
    forHer,
    forBoth,
    himShare: Math.round(himShare),
    herShare: Math.round(herShare),
    himNetBalance,
    himPaidRatio,
    herPaidRatio,
  };
}

/**
 * Flattens and summarizes all itemized expenses across Planned and Completed dreams.
 * Wishlist items are excluded from spending totals until moved to Planned or Completed.
 */
export function aggregateSharedDreamExpenses(
  dreams: ReadonlyArray<DreamExpenseSource>
): {
  entries: FlattenedDreamExpense[];
  summary: ExpenseLedgerSummary;
  legacyUnitemizedTotal: number;
  plannedTotal: number;
  completedTotal: number;
  grandTotal: number;
} {
  const entries: FlattenedDreamExpense[] = [];
  let legacyUnitemizedTotal = 0;
  let plannedTotal = 0;
  let completedTotal = 0;

  for (const dream of dreams) {
    if (dream.status === 'Wishlist') continue;
    const dreamExpenses = dream.expenses ?? [];
    const effectiveTotal = computeDreamTotalCost(dream);

    if (dream.status === 'Planned') plannedTotal += effectiveTotal;
    else if (dream.status === 'Completed') completedTotal += effectiveTotal;

    if (dreamExpenses.length === 0) {
      if (effectiveTotal > 0) legacyUnitemizedTotal += effectiveTotal;
      continue;
    }

    for (const exp of dreamExpenses) {
      entries.push({
        ...exp,
        dreamId: dream.id,
        dreamTitle: dream.title,
        dreamStatus: dream.status,
      });
    }
  }

  entries.sort((a, b) => {
    const dateCmp = (b.date || '').localeCompare(a.date || '');
    if (dateCmp !== 0) return dateCmp;
    return b.createdAtMs - a.createdAtMs;
  });

  const summary = summarizeDreamExpenses(entries);
  const grandTotal = plannedTotal + completedTotal;

  return {
    entries,
    summary,
    legacyUnitemizedTotal,
    plannedTotal,
    completedTotal,
    grandTotal,
  };
}

/**
 * Filters expense rows by payer, beneficiary, dream, and search query.
 */
export function filterDreamExpenses<
  T extends Pick<DreamExpense, 'title' | 'note' | 'paidBy' | 'forWhom'> & {
    dreamId?: string;
    dreamTitle?: string;
  },
>(expenses: ReadonlyArray<T>, options: ExpenseFilterOptions): T[] {
  const q = (options.search ?? '').trim().toLowerCase();
  return expenses.filter((item) => {
    if (options.paidBy && options.paidBy !== 'All' && item.paidBy !== options.paidBy) {
      return false;
    }
    if (options.forWhom && options.forWhom !== 'All' && item.forWhom !== options.forWhom) {
      return false;
    }
    if (options.dreamId && options.dreamId !== 'All' && item.dreamId !== options.dreamId) {
      return false;
    }
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.note.toLowerCase().includes(q) ||
      (item.dreamTitle ?? '').toLowerCase().includes(q)
    );
  });
}

/**
 * Validates a single DreamExpense input row.
 */
export function validateDreamExpenseInput(input: {
  title: string;
  amount: string | number;
  paidBy: PartnerLabel;
  forWhom: ExpenseBeneficiary;
  date: string;
  note: string;
}): ValidationErrors<'title' | 'amount' | 'paidBy' | 'forWhom' | 'date' | 'note'> {
  const errors: ValidationErrors<'title' | 'amount' | 'paidBy' | 'forWhom' | 'date' | 'note'> = {};
  const title = input.title.trim();

  if (!title) errors.title = 'Please enter an expense description.';
  else if (title.length > 120) errors.title = 'Description must be 120 characters or fewer.';

  const amountStr = typeof input.amount === 'string' ? input.amount.trim() : String(input.amount);
  if (!amountStr) {
    errors.amount = 'Please enter an amount in VND.';
  } else {
    const parsed = parseVndInput(input.amount);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > MAX_EXPENSE_AMOUNT_VND) {
      errors.amount = 'Please enter a valid amount greater than 0 ₫.';
    }
  }

  if (input.paidBy !== 'Him' && input.paidBy !== 'Her') {
    errors.paidBy = 'Please choose who paid.';
  }

  if (input.forWhom !== 'Him' && input.forWhom !== 'Her' && input.forWhom !== 'Both') {
    errors.forWhom = 'Please choose who this expense is for.';
  }

  if (!isValidDateInput(input.date)) {
    errors.date = 'Please pick a valid date (YYYY-MM-DD).';
  }

  if (input.note.trim().length > 240) {
    errors.note = 'Note must be 240 characters or fewer.';
  }

  return errors;
}

/**
 * Returns today's local date in YYYY-MM-DD format for defaulting new expense rows.
 */
export function getTodayDateString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a concise human-readable settlement sentence from Him's net balance.
 */
export function formatSettlementLabel(
  himNetBalance: number,
  himName: string,
  herName: string,
  formatAmount: (n: number) => string
): string {
  const rounded = Math.round(himNetBalance);
  if (rounded === 0) return 'All settled — both even';
  if (rounded > 0) return `${herName} owes ${himName} ${formatAmount(rounded)}`;
  return `${himName} owes ${herName} ${formatAmount(-rounded)}`;
}
