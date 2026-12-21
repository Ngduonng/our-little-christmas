export const DEFAULT_REMINDER_DAYS_BEFORE: number[] = [7, 3, 1];
export const DEFAULT_TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const MAX_EMAIL_ACTIVITIES = 12;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ParsedServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  [key: string]: unknown;
}

export interface ActivityDigestItem {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  category: string;
  locationName: string;
  status: string;
  sortOrder: number;
}

export interface DayDigestGroup {
  date: string;
  dayNumber: number;
  items: ActivityDigestItem[];
}

export interface ItineraryEmailDigest {
  totalCount: number;
  completedCount: number;
  shownCount: number;
  hiddenCount: number;
  days: DayDigestGroup[];
}

/**
 * Parses a Firebase Service Account JSON string (supports either raw JSON or base64-encoded JSON).
 */
export function parseServiceAccountJson(raw: string): ParsedServiceAccount {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is empty.');
  }

  let jsonText = trimmed;
  if (!trimmed.startsWith('{')) {
    try {
      jsonText = Buffer.from(trimmed, 'base64').toString('utf8').trim();
    } catch {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is neither valid JSON nor valid base64.');
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON could not be parsed as JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON must be a JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  if (
    typeof obj.project_id !== 'string' ||
    !obj.project_id.trim() ||
    typeof obj.client_email !== 'string' ||
    !obj.client_email.trim() ||
    typeof obj.private_key !== 'string' ||
    !obj.private_key.trim()
  ) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_JSON is missing required fields (project_id, client_email, private_key).'
    );
  }

  return {
    ...obj,
    project_id: obj.project_id.trim(),
    client_email: obj.client_email.trim(),
    private_key: obj.private_key.replace(/\\n/g, '\n'),
  };
}

export function isValidReminderEmail(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return Boolean(trimmed) && trimmed.length <= 160 && EMAIL_PATTERN.test(trimmed);
}

export function normalizeReminderDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_REMINDER_DAYS_BEFORE];
  const unique = new Set<number>();
  for (const item of raw) {
    if (typeof item !== 'number' || !Number.isInteger(item)) continue;
    if (item < 0 || item > 60) continue;
    unique.add(item);
  }
  return Array.from(unique)
    .sort((a, b) => b - a)
    .slice(0, 6);
}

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

export function findDueReminderMilestone(input: {
  status: string;
  targetDate: string;
  todayDate: string;
  reminderDaysBefore: ReadonlyArray<number>;
}): number | null {
  if (input.status !== 'Planned') return null;
  const diffDays = daysUntilTargetDate(input.targetDate, input.todayDate);
  if (diffDays === null || diffDays < 0) return null;
  if (!input.reminderDaysBefore.includes(diffDays)) return null;
  return diffDays;
}

function compareDigestActivities(a: ActivityDigestItem, b: ActivityDigestItem): number {
  const dateCmp = a.date.localeCompare(b.date);
  if (dateCmp !== 0) return dateCmp;

  const aStart = a.startTime.trim();
  const bStart = b.startTime.trim();
  if (Boolean(aStart) !== Boolean(bStart)) {
    return aStart ? -1 : 1;
  }
  if (aStart && bStart) {
    const startCmp = aStart.localeCompare(bStart);
    if (startCmp !== 0) return startCmp;
  }
  if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
  return a.title.localeCompare(b.title);
}

export function summarizeItineraryForEmail(
  activities: ReadonlyArray<ActivityDigestItem>,
  maxItems: number = MAX_EMAIL_ACTIVITIES
): ItineraryEmailDigest {
  const sorted = activities.slice().sort(compareDigestActivities);
  const completedCount = sorted.filter((a) => a.status === 'Done').length;
  const limited = sorted.slice(0, Math.max(0, maxItems));

  const map = new Map<string, ActivityDigestItem[]>();
  for (const item of limited) {
    const key = item.date || 'Unscheduled';
    const list = map.get(key);
    if (list) list.push(item);
    else map.set(key, [item]);
  }

  const days: DayDigestGroup[] = Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, items], idx) => ({
      date,
      dayNumber: idx + 1,
      items,
    }));

  return {
    totalCount: sorted.length,
    completedCount,
    shownCount: limited.length,
    hiddenCount: Math.max(0, sorted.length - limited.length),
    days,
  };
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatTimingVietnamese(daysBefore: number): string {
  if (daysBefore === 0) return 'Hôm nay là ngày hẹn!';
  if (daysBefore === 1) return 'Ngày mai rồi (còn 1 ngày)';
  return `Còn ${daysBefore} ngày nữa`;
}

export function buildGeminiReminderPrompt(input: {
  dreamTitle: string;
  dreamDescription: string;
  targetDate: string;
  daysBefore: number;
  partnerNames: string[];
  digest: ItineraryEmailDigest;
}): string {
  const names = input.partnerNames.length > 0 ? input.partnerNames.join(' & ') : 'hai bạn';
  const lines: string[] = [
    `Couple names: ${names}`,
    `Shared Dream title: ${input.dreamTitle}`,
    `Target date: ${input.targetDate} (${formatTimingVietnamese(input.daysBefore)})`,
  ];
  if (input.dreamDescription.trim()) {
    lines.push(`Description: ${input.dreamDescription.trim()}`);
  }
  if (input.digest.totalCount > 0) {
    lines.push(
      `Itinerary activities (${input.digest.completedCount}/${input.digest.totalCount} done):`
    );
    for (const day of input.digest.days) {
      lines.push(`- Day ${day.dayNumber} (${day.date}):`);
      for (const act of day.items) {
        const time = act.startTime ? `${act.startTime}${act.endTime ? `-${act.endTime}` : ''}` : 'Anytime';
        const loc = act.locationName ? ` @ ${act.locationName}` : '';
        lines.push(`  * [${time}] ${act.title}${loc}`);
      }
    }
  }
  lines.push(
    '',
    'Write a warm, cozy reminder note in Vietnamese (3-5 short sentences max, plain text, no markdown headers or bold markers) reminding both partners about this upcoming dream and 2-3 practical things to check or pack based ONLY on the facts above. Do not invent places or schedules that are not listed.'
  );
  return lines.join('\n');
}

export function buildAgentReminderEmail(input: {
  dreamTitle: string;
  dreamDescription: string;
  targetDate: string;
  daysBefore: number;
  partnerNames: string[];
  digest: ItineraryEmailDigest;
  aiNote?: string;
  appUrl?: string;
}): { subject: string; html: string; text: string } {
  const title = input.dreamTitle.trim() || 'Shared Dream';
  const timingVi = formatTimingVietnamese(input.daysBefore);
  const greetingNames =
    input.partnerNames.length > 0 ? input.partnerNames.join(' & ') : 'hai bạn';

  const subject =
    input.daysBefore === 0
      ? `[Nhắc lịch hôm nay] ${title}`
      : `[Nhắc lịch · ${timingVi}] ${title}`;

  const safeTitle = escapeHtml(title);
  const safeTiming = escapeHtml(timingVi);
  const safeDate = escapeHtml(input.targetDate);
  const safeGreeting = escapeHtml(greetingNames);
  const safeDesc = escapeHtml(input.dreamDescription.trim());
  const safeAiNote = input.aiNote?.trim()
    ? escapeHtml(input.aiNote.trim()).replace(/\n/g, '<br />')
    : '';
  const safeAppUrl =
    input.appUrl && /^https?:\/\//.test(input.appUrl.trim())
      ? input.appUrl.trim()
      : '';

  const aiBlockHtml = safeAiNote
    ? `<div style="margin-top:18px;padding:16px 18px;border-radius:14px;background:#F8F0DF;border:1px solid rgba(213,181,110,0.45);">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#8B2838;">Lời nhắn từ Wishbook Agent</p>
        <p style="margin:8px 0 0;font-size:14px;line-height:1.65;color:#173D32;">${safeAiNote}</p>
      </div>`
    : '';

  const itineraryHtml =
    input.digest.totalCount > 0
      ? `<div style="margin-top:20px;padding-top:16px;border-top:1px solid rgba(23,61,50,0.12);">
          <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#173D32;">
            Lịch trình đã lên (${input.digest.completedCount}/${input.digest.totalCount} hoàn thành)
          </p>
          ${input.digest.days
            .map(
              (day) => `<div style="margin-top:12px;">
                <p style="margin:0;font-size:13px;font-weight:600;color:#8B2838;">Day ${day.dayNumber} · ${escapeHtml(day.date)}</p>
                <ul style="margin:6px 0 0;padding-left:18px;color:#173D32;font-size:13px;line-height:1.6;">
                  ${day.items
                    .map((act) => {
                      const timeStr = act.startTime
                        ? `${act.startTime}${act.endTime ? `–${act.endTime}` : ''}`
                        : 'Linh hoạt';
                      const locStr = act.locationName
                        ? ` · <span style="color:#49635A;">${escapeHtml(act.locationName)}</span>`
                        : '';
                      return `<li><strong>${escapeHtml(timeStr)}</strong> — ${escapeHtml(act.title)}${locStr}</li>`;
                    })
                    .join('')}
                </ul>
              </div>`
            )
            .join('')}
          ${
            input.digest.hiddenCount > 0
              ? `<p style="margin:10px 0 0;font-size:12px;color:#49635A;">...và ${input.digest.hiddenCount} hoạt động khác trong ứng dụng.</p>`
              : ''
          }
        </div>`
      : '';

  const ctaHtml = safeAppUrl
    ? `<div style="margin-top:24px;">
        <a href="${escapeHtml(safeAppUrl)}" style="display:inline-block;background:#173D32;color:#F8F0DF;text-decoration:none;padding:12px 22px;border-radius:10px;font-size:14px;font-weight:600;">
          Mở Our Little Christmas Wishbook
        </a>
      </div>`
    : '';

  const html = `<!doctype html>
<html lang="vi">
  <body style="margin:0;padding:24px;background:#F8F0DF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#173D32;">
    <div style="max-width:560px;margin:0 auto;background:#FCF8EF;border:1px solid rgba(23,61,50,0.14);border-radius:18px;padding:28px;">
      <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#8B2838;">
        Our Little Christmas Wishbook
      </p>
      <p style="margin:12px 0 0;font-size:14px;color:#49635A;">Gửi ${safeGreeting},</p>
      <h1 style="margin:6px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:28px;font-weight:600;color:#173D32;">
        ${safeTitle}
      </h1>
      <p style="margin:8px 0 0;font-size:14px;font-weight:600;color:#8B2838;">
        ${safeTiming} · Ngày dự kiến: ${safeDate}
      </p>
      ${safeDesc ? `<p style="margin:12px 0 0;font-size:14px;line-height:1.6;color:#49635A;">${safeDesc}</p>` : ''}
      ${aiBlockHtml}
      ${itineraryHtml}
      ${ctaHtml}
      <p style="margin:24px 0 0;padding-top:14px;border-top:1px solid rgba(23,61,50,0.12);font-size:11px;color:#49635A;">
        Email nhắc tự động dành cho các Shared Dream ở trạng thái Planned. Bạn có thể bật/tắt bất cứ lúc nào trong mục Settings.
      </p>
    </div>
  </body>
</html>`;

  const textParts: string[] = [
    `Our Little Christmas Wishbook — Nhắc lịch Shared Dream`,
    `Gửi ${greetingNames},`,
    ``,
    `${title}`,
    `${timingVi} (Ngày dự kiến: ${input.targetDate})`,
  ];
  if (input.dreamDescription.trim()) {
    textParts.push('', input.dreamDescription.trim());
  }
  if (input.aiNote?.trim()) {
    textParts.push('', '--- Lời nhắn từ Wishbook Agent ---', input.aiNote.trim());
  }
  if (input.digest.totalCount > 0) {
    textParts.push(
      '',
      `Lịch trình đã lên (${input.digest.completedCount}/${input.digest.totalCount} hoàn thành):`
    );
    for (const day of input.digest.days) {
      textParts.push(`Day ${day.dayNumber} (${day.date}):`);
      for (const act of day.items) {
        const timeStr = act.startTime
          ? `${act.startTime}${act.endTime ? `-${act.endTime}` : ''}`
          : 'Linh hoạt';
        const locStr = act.locationName ? ` @ ${act.locationName}` : '';
        textParts.push(`  - ${timeStr}: ${act.title}${locStr}`);
      }
    }
    if (input.digest.hiddenCount > 0) {
      textParts.push(`  ...và ${input.digest.hiddenCount} hoạt động khác.`);
    }
  }
  if (safeAppUrl) {
    textParts.push('', `Mở ứng dụng: ${safeAppUrl}`);
  }

  return { subject, html, text: textParts.join('\n') };
}
