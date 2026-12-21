export const FIXED_REMINDER_DAYS_BEFORE: readonly number[] = [1];
export const DEFAULT_REMINDER_DAYS_BEFORE: number[] = [1];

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

export function formatVietnameseDisplayDate(dateStr: string): string {
  const trimmed = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const [y, m, d] = trimmed.split('-');
  return `${d}/${m}/${y}`;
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
 * Defaults strictly to 1 day before the target date.
 */
export function findDueReminderMilestone(input: {
  status: string;
  targetDate: string;
  todayDate: string;
  reminderDaysBefore?: ReadonlyArray<number>;
  alreadySentDays?: ReadonlyArray<number>;
}): number | null {
  if (input.status !== 'Planned') return null;
  const diffDays = daysUntilTargetDate(input.targetDate, input.todayDate);
  if (diffDays === null || diffDays < 0) return null;
  const allowedDays = input.reminderDaysBefore ?? FIXED_REMINDER_DAYS_BEFORE;
  if (!allowedDays.includes(diffDays)) return null;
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
  if (daysBefore === 0) return 'Hôm nay là ngày hẹn';
  if (daysBefore === 1) return 'Ngày mai lên đường';
  return `Còn ${daysBefore} ngày nữa`;
}

export function buildDreamReminderEmail(input: {
  dreamTitle: string;
  dreamDescription: string;
  targetDate: string;
  daysBefore: number;
  appUrl?: string;
}): { subject: string; html: string; text: string } {
  const title = input.dreamTitle.trim() || 'Shared Dream';
  const timing = formatReminderTimingText(input.daysBefore);
  const displayDate = formatVietnameseDisplayDate(input.targetDate);
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(input.dreamDescription.trim());
  const safeDate = escapeHtml(displayDate);
  const safeAppUrl =
    input.appUrl && /^https?:\/\//.test(input.appUrl.trim())
      ? input.appUrl.trim()
      : '';

  const sansFont =
    "'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,'Helvetica Neue',Arial,sans-serif";

  const subject =
    input.daysBefore === 1
      ? `🎄 Ngày mai đến hẹn rồi: ${title}`
      : input.daysBefore === 0
        ? `🎄 Hôm nay là ngày hẹn: ${title}`
        : `🎄 Nhắc lịch (${timing}): ${title}`;

  const descBlock = safeDesc
    ? `<p style="margin:0;font-family:${sansFont};color:#24443B;font-size:15px;line-height:1.68;">${safeDesc}</p>`
    : `<p style="margin:0;font-family:${sansFont};color:#24443B;font-size:15px;line-height:1.68;">Chỉ còn một đêm nữa thôi là đến lịch hẹn đặc biệt của hai bạn rồi. Cùng kiểm tra lại lịch trình và chuẩn bị thật chu đáo nhé!</p>`;

  const ctaBlock = safeAppUrl
    ? `<tr><td align="center" style="padding:24px 28px 6px;"><a href="${escapeHtml(safeAppUrl)}" style="display:inline-block;background-color:#9B2335;color:#FFF9EE;font-family:${sansFont};text-decoration:none;padding:13px 26px;border-radius:12px;border:1px solid #D9B66C;font-size:14px;font-weight:700;">&#127876; Mở Our Little Christmas Wishbook</a></td></tr>`
    : '';

  const html = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light dark" />
    <meta name="supported-color-schemes" content="light dark" />
    <title>${safeTitle}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#0F2922;font-family:${sansFont};color:#14382E;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#0F2922;padding:28px 14px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;background-color:#FFFDF8;border:2px solid #D9B66C;border-radius:20px;overflow:hidden;">
            <tr><td style="height:6px;background-color:#9B2335;font-size:0;line-height:0;">&nbsp;</td></tr>
            <tr>
              <td align="center" style="background-color:#14382E;padding:30px 28px 28px;border-bottom:3px solid #D9B66C;">
                <p style="margin:0;font-family:${sansFont};font-size:14px;letter-spacing:0.35em;color:#F3DC9B;">&#10052; &#10022; &#9733; &#10022; &#10052;</p>
                <p style="margin:12px 0 0;font-family:${sansFont};font-size:11px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;color:#F3DC9B;">OUR LITTLE CHRISTMAS WISHBOOK</p>
                <h1 style="margin:12px 0 0;font-family:${sansFont};font-size:26px;font-weight:700;line-height:1.32;color:#FFF9EE;text-wrap:balance;">${safeTitle}</h1>
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:18px auto 0;background-color:#9B2335;border:1px solid #F3DC9B;border-radius:10px;">
                  <tr>
                    <td style="padding:9px 18px;font-family:${sansFont};font-size:13px;font-weight:700;color:#FFF9EE;text-align:center;">
                      &#128276; ${escapeHtml(timing)} &nbsp;&bull;&nbsp; ${safeDate}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:26px 28px 0;">
                ${descBlock}
              </td>
            </tr>
            ${ctaBlock}
            <tr>
              <td align="center" style="padding:22px 28px 18px;">
                <p style="margin:0;font-family:${sansFont};font-size:13px;line-height:1.6;color:#526C63;font-style:italic;">
                  Chúc hai bạn có một hành trình thật ấm áp và đầy ắp kỷ niệm đẹp! &#10052;
                </p>
              </td>
            </tr>
            <tr>
              <td align="center" style="background-color:#F7EFE0;padding:16px 28px;border-top:1px solid #E7DAC2;">
                <p style="margin:0;font-family:${sansFont};font-size:12px;letter-spacing:0.25em;color:#9B2335;">&#10052; &middot; &#10022; &middot; &#10052;</p>
                <p style="margin:8px 0 0;font-family:${sansFont};font-size:11px;line-height:1.55;color:#526C63;">
                  Thư nhắc tự động gửi trước chuyến đi 1 ngày (08:00 GMT+7) cho các Shared Dream ở trạng thái Planned.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textParts = [
    `❄ OUR LITTLE CHRISTMAS WISHBOOK — NHẮC LỊCH CHUYẾN ĐI ❄`,
    ``,
    title,
    `${timing} · Ngày hẹn: ${displayDate}`,
  ];
  if (input.dreamDescription.trim()) {
    textParts.push('', input.dreamDescription.trim());
  }
  textParts.push('', 'Cùng kiểm tra lại lịch trình từng ngày và chi phí chung của hai bạn nhé!');
  if (safeAppUrl) {
    textParts.push('', `Mở Our Little Christmas Wishbook: ${safeAppUrl}`);
  }

  return { subject, html, text: textParts.join('\n') };
}

export function validateReminderSettingsInput(input: {
  reminderEmail: string;
  dreamRemindersEnabled: boolean;
}): { reminderEmail?: string } {
  const errors: { reminderEmail?: string } = {};
  const email = input.reminderEmail.trim();

  if (input.dreamRemindersEnabled && !email) {
    errors.reminderEmail = 'Please enter an email address to receive reminders.';
  } else if (email && !isValidReminderEmailOrEmpty(email)) {
    errors.reminderEmail = 'Please enter a valid email address.';
  }

  return errors;
}
