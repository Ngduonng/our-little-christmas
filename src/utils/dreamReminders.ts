export const DEFAULT_REMINDER_DAYS_BEFORE: number[] = [7, 3, 1];

export const REMINDER_DAY_OPTIONS: { days: number; label: string }[] = [
  { days: 14, label: '14 days before' },
  { days: 7, label: '7 days before' },
  { days: 3, label: '3 days before' },
  { days: 1, label: '1 day before' },
  { days: 0, label: 'On target day' },
];

export const MIN_REMINDER_DAYS = 0;
export const MAX_REMINDER_DAYS = 60;
export const MAX_REMINDER_DAYS_COUNT = 6;
export const DEFAULT_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidReminderEmailOrEmpty(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return trimmed.length <= 160 && EMAIL_PATTERN.test(trimmed);
}

export function isValidReminderEmail(raw: string): boolean {
  const trimmed = raw.trim();
  return Boolean(trimmed) && trimmed.length <= 160 && EMAIL_PATTERN.test(trimmed);
}

export function normalizeReminderDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_REMINDER_DAYS_BEFORE];
  const unique = new Set<number>();
  for (const item of raw) {
    if (typeof item !== 'number' || !Number.isInteger(item)) continue;
    if (item < MIN_REMINDER_DAYS || item > MAX_REMINDER_DAYS) continue;
    unique.add(item);
  }
  const sorted = Array.from(unique).sort((a, b) => b - a);
  if (sorted.length === 0) return [];
  return sorted.slice(0, MAX_REMINDER_DAYS_COUNT);
}

/**
 * Formats a Date as YYYY-MM-DD in the specified IANA time zone (default Asia/Ho_Chi_Minh).
 */
export function formatDateInTimeZone(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIME_ZONE
): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function parseYyyyMmDdToUtcDayIndex(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return Math.floor(dt.getTime() / 86_400_000);
}

/**
 * Pure calendar day difference (targetDate - todayDate).
 * Returns null if either date is invalid.
 */
export function daysUntilTargetDate(targetDate: string, todayDate: string): number | null {
  const targetIdx = parseYyyyMmDdToUtcDayIndex(targetDate);
  const todayIdx = parseYyyyMmDdToUtcDayIndex(todayDate);
  if (targetIdx === null || todayIdx === null) return null;
  return targetIdx - todayIdx;
}

export function buildReminderLogId(
  dreamId: string,
  targetDate: string,
  daysBefore: number
): string {
  const safeDream = dreamId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeDate = targetDate.replace(/[^0-9-]/g, '');
  return `${safeDream}_${safeDate}_${Math.max(0, Math.round(daysBefore))}d`;
}

/**
 * Determines whether a Planned dream should trigger an email reminder today.
 * Returns the exact matching milestone (daysBefore) or null.
 */
export function findDueReminderMilestone(input: {
  status: string;
  targetDate: string;
  todayDate: string;
  reminderDaysBefore: ReadonlyArray<number>;
  alreadySentDays?: ReadonlyArray<number>;
}): number | null {
  if (input.status !== 'Planned') return null;
  const diffDays = daysUntilTargetDate(input.targetDate, input.todayDate);
  if (diffDays === null || diffDays < 0) return null;
  if (!input.reminderDaysBefore.includes(diffDays)) return null;
  if (input.alreadySentDays && input.alreadySentDays.includes(diffDays)) return null;
  return diffDays;
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatReminderTimingText(daysBefore: number): string {
  if (daysBefore === 0) return 'today';
  if (daysBefore === 1) return 'tomorrow (1 day left)';
  return `in ${daysBefore} days`;
}

export function buildDreamReminderEmail(input: {
  dreamTitle: string;
  dreamDescription: string;
  targetDate: string;
  daysBefore: number;
  appUrl?: string;
}): { subject: string; html: string; text: string } {
  const timing = formatReminderTimingText(input.daysBefore);
  const safeTitle = escapeHtml(input.dreamTitle.trim() || 'Shared Dream');
  const safeDesc = escapeHtml(input.dreamDescription.trim());
  const safeDate = escapeHtml(input.targetDate);
  const safeAppUrl =
    input.appUrl && /^https?:\/\//.test(input.appUrl.trim())
      ? input.appUrl.trim()
      : '';

  const subject =
    input.daysBefore === 0
      ? `Today is the day: ${input.dreamTitle.trim()}`
      : `Reminder (${timing}): ${input.dreamTitle.trim()}`;

  const descBlock = safeDesc
    ? `<p style="margin:12px 0 0;color:#49635A;font-size:14px;line-height:1.6;">${safeDesc}</p>`
    : '';
  const ctaBlock = safeAppUrl
    ? `<div style="margin-top:24px;"><a href="${escapeHtml(safeAppUrl)}" style="display:inline-block;background:#173D32;color:#F8F0DF;text-decoration:none;padding:12px 22px;border-radius:10px;font-size:14px;font-weight:600;">Open Our Wishbook</a></div>`
    : '';

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#F8F0DF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#173D32;">
    <div style="max-width:540px;margin:0 auto;background:#FCF8EF;border:1px solid rgba(23,61,50,0.14);border-radius:18px;padding:28px;">
      <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#8B2838;">
        Our Little Christmas Wishbook
      </p>
      <h1 style="margin:10px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:28px;font-weight:600;color:#173D32;">
        ${safeTitle}
      </h1>
      <p style="margin:8px 0 0;font-size:14px;color:#8B2838;font-weight:600;">
        Coming up ${escapeHtml(timing)} · Target date: ${safeDate}
      </p>
      ${descBlock}
      <p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#49635A;">
        Take a moment to check your day-by-day itinerary and shared expenses together before the big day arrives.
      </p>
      ${ctaBlock}
      <p style="margin:26px 0 0;padding-top:16px;border-top:1px solid rgba(23,61,50,0.12);font-size:11px;color:#49635A;">
        You received this email because Planned Dream Reminders are enabled in your Wishbook Settings.
      </p>
    </div>
  </body>
</html>`;

  const textParts = [
    `Our Little Christmas Wishbook — Planned Dream Reminder`,
    ``,
    `${input.dreamTitle.trim()}`,
    `Coming up ${timing} (Target date: ${input.targetDate})`,
  ];
  if (input.dreamDescription.trim()) {
    textParts.push('', input.dreamDescription.trim());
  }
  textParts.push('', 'Check your day-by-day itinerary and shared expenses together.');
  if (safeAppUrl) {
    textParts.push('', `Open Wishbook: ${safeAppUrl}`);
  }

  return { subject, html, text: textParts.join('\n') };
}

export function validateReminderSettingsInput(input: {
  reminderEmail: string;
  dreamRemindersEnabled: boolean;
  reminderDaysBefore: ReadonlyArray<number>;
}): { reminderEmail?: string; reminderDaysBefore?: string } {
  const errors: { reminderEmail?: string; reminderDaysBefore?: string } = {};
  const email = input.reminderEmail.trim();

  if (input.dreamRemindersEnabled && !email) {
    errors.reminderEmail = 'Please enter an email address to receive reminders.';
  } else if (email && !isValidReminderEmailOrEmpty(email)) {
    errors.reminderEmail = 'Please enter a valid email address.';
  }

  if (input.dreamRemindersEnabled && input.reminderDaysBefore.length === 0) {
    errors.reminderDaysBefore = 'Please choose at least one reminder timing.';
  }

  return errors;
}
