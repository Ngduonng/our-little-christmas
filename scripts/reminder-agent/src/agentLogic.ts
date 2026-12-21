export const FIXED_REMINDER_DAYS_BEFORE: readonly number[] = [1];
export const DEFAULT_REMINDER_DAYS_BEFORE: number[] = [1];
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

export function addDaysToYyyyMmDd(dateStr: string, offsetDays: number): string {
  const trimmed = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const year = String(dt.getUTCFullYear()).padStart(4, '0');
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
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
  reminderDaysBefore?: ReadonlyArray<number>;
}): number | null {
  if (input.status !== 'Planned') return null;
  const diffDays = daysUntilTargetDate(input.targetDate, input.todayDate);
  if (diffDays === null || diffDays < 0) return null;
  const allowedDays = input.reminderDaysBefore ?? FIXED_REMINDER_DAYS_BEFORE;
  if (!allowedDays.includes(diffDays)) return null;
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
  if (daysBefore === 0) return 'Hôm nay là ngày hẹn';
  if (daysBefore === 1) return 'Ngày mai lên đường';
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
  const displayDate = formatVietnameseDisplayDate(input.targetDate);
  const lines: string[] = [
    `Couple names: ${names}`,
    `Shared Dream title: ${input.dreamTitle}`,
    `Target date: ${displayDate} (${formatTimingVietnamese(input.daysBefore)})`,
  ];
  if (input.dreamDescription.trim()) {
    lines.push(`Description: ${input.dreamDescription.trim()}`);
  }
  if (input.digest.totalCount > 0) {
    lines.push(
      `Itinerary activities (${input.digest.completedCount}/${input.digest.totalCount} done):`
    );
    for (const day of input.digest.days) {
      lines.push(`- Ngày ${day.dayNumber} (${formatVietnameseDisplayDate(day.date)}):`);
      for (const act of day.items) {
        const time = act.startTime ? `${act.startTime}${act.endTime ? `-${act.endTime}` : ''}` : 'Linh hoạt';
        const loc = act.locationName ? ` @ ${act.locationName}` : '';
        lines.push(`  * [${time}] ${act.title}${loc}`);
      }
    }
  }
  lines.push(
    '',
    'Write a warm, festive Christmas-spirited reminder note in Vietnamese (3-4 short heartfelt sentences, plain text, no markdown headers or asterisks) reminding both partners that their planned trip/date is coming up tomorrow and listing 2-3 practical things to check or pack based ONLY on the facts above. Do not invent places or schedules that are not listed.'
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
  const displayDate = formatVietnameseDisplayDate(input.targetDate);
  const greetingNames =
    input.partnerNames.length > 0 ? input.partnerNames.join(' & ') : 'hai bạn';

  const subject =
    input.daysBefore === 1
      ? `🎄 Ngày mai đến hẹn rồi: ${title}`
      : input.daysBefore === 0
        ? `🎄 Hôm nay là ngày hẹn: ${title}`
        : `🎄 Nhắc lịch (${timingVi}): ${title}`;

  const safeTitle = escapeHtml(title);
  const safeTiming = escapeHtml(timingVi);
  const safeDate = escapeHtml(displayDate);
  const safeGreeting = escapeHtml(greetingNames);
  const safeDesc = escapeHtml(input.dreamDescription.trim());
  const safeAiNote = input.aiNote?.trim()
    ? escapeHtml(input.aiNote.trim()).replace(/\n/g, '<br />')
    : '';
  const safeAppUrl =
    input.appUrl && /^https?:\/\//.test(input.appUrl.trim())
      ? input.appUrl.trim()
      : '';

  // Vietnamese-native font stack avoids Georgia's broken stacked diacritics ("kế t nố i")
  const sansFont =
    "'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,'Helvetica Neue',Arial,sans-serif";

  const aiBlockHtml = safeAiNote
    ? `<tr>
        <td style="padding:20px 28px 0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#204538;border:1px solid #D9B66C;border-radius:14px;">
            <tr>
              <td style="padding:16px 20px;">
                <p style="margin:0;font-family:${sansFont};font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#F3DC9B;">
                  &#10022; Lời nhắn ấm áp mùa Giáng Sinh
                </p>
                <p style="margin:10px 0 0;font-family:${sansFont};font-size:14px;line-height:1.68;color:#FFF9EE;">
                  ${safeAiNote}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>`
    : '';

  const itineraryDaysHtml = input.digest.days
    .map((day) => {
      const formattedDayDate = escapeHtml(formatVietnameseDisplayDate(day.date));
      const rowsHtml = day.items
        .map((act, idx) => {
          const timeStr = act.startTime
            ? `${act.startTime}${act.endTime ? `–${act.endTime}` : ''}`
            : 'Linh hoạt';
          const locHtml = act.locationName
            ? `<div style="margin-top:3px;font-family:${sansFont};font-size:12px;color:#526C63;">&#128205; ${escapeHtml(act.locationName)}</div>`
            : '';
          const statusMark = act.status === 'Done' ? '&#10003;' : '&#10022;';
          const statusColor = act.status === 'Done' ? '#1E6B4B' : '#A62B3D';
          const borderTop = idx === 0 ? 'none' : '1px dashed #E5D7BE';
          return `<tr>
              <td style="padding:10px 0;border-top:${borderTop};vertical-align:top;width:96px;font-family:${sansFont};font-size:12px;font-weight:700;color:#9B2335;white-space:nowrap;">
                ${escapeHtml(timeStr)}
              </td>
              <td style="padding:10px 0 10px 10px;border-top:${borderTop};vertical-align:top;">
                <div style="font-family:${sansFont};font-size:14px;font-weight:600;line-height:1.45;color:#14382E;">
                  <span style="color:${statusColor};font-weight:700;margin-right:6px;">${statusMark}</span>${escapeHtml(act.title)}
                </div>
                ${locHtml}
              </td>
            </tr>`;
        })
        .join('');

      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;background-color:#FFFFFF;border:1px solid #E7DAC2;border-radius:12px;">
          <tr>
            <td style="padding:10px 16px;background-color:#F7EFE0;border-bottom:1px solid #E7DAC2;border-radius:12px 12px 0 0;">
              <p style="margin:0;font-family:${sansFont};font-size:12px;font-weight:700;letter-spacing:0.06em;color:#9B2335;">
                &#127876; NGÀY ${day.dayNumber} &nbsp;&middot;&nbsp; ${formattedDayDate}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:4px 16px 8px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${rowsHtml}
              </table>
            </td>
          </tr>
        </table>`;
    })
    .join('');

  const itineraryBlockHtml =
    input.digest.totalCount > 0
      ? `<tr>
          <td style="padding:24px 28px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td>
                  <p style="margin:0;font-family:${sansFont};font-size:12px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#14382E;">
                    &#10052; Lịch trình chuyến đi
                  </p>
                </td>
                <td align="right" style="white-space:nowrap;">
                  <p style="margin:0;font-family:${sansFont};font-size:12px;font-weight:600;color:#9B2335;white-space:nowrap;">
                    ${input.digest.completedCount}/${input.digest.totalCount} đã sẵn sàng
                  </p>
                </td>
              </tr>
            </table>
            ${itineraryDaysHtml}
            ${
              input.digest.hiddenCount > 0
                ? `<p style="margin:12px 0 0;font-family:${sansFont};font-size:12px;color:#526C63;text-align:center;">
                    ...và còn ${input.digest.hiddenCount} hoạt động khác đang chờ hai bạn trong Wishbook.
                  </p>`
                : ''
            }
          </td>
        </tr>`
      : '';

  const ctaBlockHtml = safeAppUrl
    ? `<tr>
        <td align="center" style="padding:26px 28px 6px;">
          <a href="${escapeHtml(safeAppUrl)}" style="display:inline-block;background-color:#9B2335;color:#FFF9EE;font-family:${sansFont};font-size:14px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:12px;border:1px solid #D9B66C;">
            &#127876; Mở Our Little Christmas Wishbook
          </a>
        </td>
      </tr>`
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
            <!-- Festive Crimson & Gold Garland Accent Strip -->
            <tr>
              <td style="height:6px;background-color:#9B2335;font-size:0;line-height:0;">&nbsp;</td>
            </tr>

            <!-- Evergreen Christmas Hero Header -->
            <tr>
              <td align="center" style="background-color:#14382E;padding:30px 28px 28px;border-bottom:3px solid #D9B66C;">
                <p style="margin:0;font-family:${sansFont};font-size:14px;letter-spacing:0.35em;color:#F3DC9B;">
                  &#10052; &#10022; &#9733; &#10022; &#10052;
                </p>
                <p style="margin:12px 0 0;font-family:${sansFont};font-size:11px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;color:#F3DC9B;">
                  OUR LITTLE CHRISTMAS WISHBOOK
                </p>
                <p style="margin:14px 0 0;font-family:${sansFont};font-size:14px;color:#DCEAE4;">
                  Gửi <strong style="color:#FFF9EE;">${safeGreeting}</strong> thân thương,
                </p>
                <h1 style="margin:10px 0 0;font-family:${sansFont};font-size:26px;font-weight:700;line-height:1.32;color:#FFF9EE;letter-spacing:-0.01em;text-wrap:balance;">
                  ${safeTitle}
                </h1>

                <!-- Countdown Ribbon -->
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:18px auto 0;background-color:#9B2335;border:1px solid #F3DC9B;border-radius:10px;">
                  <tr>
                    <td style="padding:9px 18px;font-family:${sansFont};font-size:13px;font-weight:700;color:#FFF9EE;text-align:center;">
                      &#128276; ${safeTiming} &nbsp;&bull;&nbsp; ${safeDate}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Letter Opening / Description -->
            <tr>
              <td style="padding:26px 28px 0;">
                ${
                  safeDesc
                    ? `<p style="margin:0;font-family:${sansFont};font-size:15px;line-height:1.68;color:#24443B;">
                        ${safeDesc}
                      </p>`
                    : `<p style="margin:0;font-family:${sansFont};font-size:15px;line-height:1.68;color:#24443B;">
                        Vậy là chỉ còn một đêm nữa thôi là đến lịch hẹn đặc biệt của hai bạn rồi. Cùng xem lại lịch trình và chuẩn bị thật chu đáo để tận hưởng trọn vẹn từng khoảnh khắc bên nhau nhé!
                      </p>`
                }
              </td>
            </tr>

            ${aiBlockHtml}
            ${itineraryBlockHtml}
            ${ctaBlockHtml}

            <!-- Warm Holiday Sign-off -->
            <tr>
              <td align="center" style="padding:24px 28px 18px;">
                <p style="margin:0;font-family:${sansFont};font-size:13px;line-height:1.6;color:#526C63;font-style:italic;">
                  Chúc ${safeGreeting} có một hành trình thật ấm áp, trọn vẹn và đầy ắp kỷ niệm đẹp! &#10052;
                </p>
              </td>
            </tr>

            <!-- Festive Footer -->
            <tr>
              <td align="center" style="background-color:#F7EFE0;padding:16px 28px;border-top:1px solid #E7DAC2;">
                <p style="margin:0;font-family:${sansFont};font-size:12px;letter-spacing:0.25em;color:#9B2335;">
                  &#10052; &middot; &#10022; &middot; &#10052;
                </p>
                <p style="margin:8px 0 0;font-family:${sansFont};font-size:11px;line-height:1.55;color:#526C63;">
                  Thư nhắc tự động gửi trước chuyến đi 1 ngày (08:00 GMT+7) cho các Shared Dream ở trạng thái Planned.<br />
                  Hai bạn có thể bật hoặc tắt thông báo bất cứ lúc nào trong mục Settings.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textParts: string[] = [
    `❄ OUR LITTLE CHRISTMAS WISHBOOK — NHẮC LỊCH CHUYẾN ĐI ❄`,
    `Gửi ${greetingNames} thân thương,`,
    ``,
    `${title}`,
    `${timingVi} · Ngày hẹn: ${displayDate}`,
  ];
  if (input.dreamDescription.trim()) {
    textParts.push('', input.dreamDescription.trim());
  }
  if (input.aiNote?.trim()) {
    textParts.push('', '✦ Lời nhắn ấm áp mùa Giáng Sinh:', input.aiNote.trim());
  }
  if (input.digest.totalCount > 0) {
    textParts.push(
      '',
      `Lịch trình hai bạn đã lên (${input.digest.completedCount}/${input.digest.totalCount} đã sẵn sàng):`
    );
    for (const day of input.digest.days) {
      textParts.push(`Ngày ${day.dayNumber} (${formatVietnameseDisplayDate(day.date)}):`);
      for (const act of day.items) {
        const timeStr = act.startTime
          ? `${act.startTime}${act.endTime ? `-${act.endTime}` : ''}`
          : 'Linh hoạt';
        const locStr = act.locationName ? ` @ ${act.locationName}` : '';
        textParts.push(`  - ${timeStr}: ${act.title}${locStr}`);
      }
    }
    if (input.digest.hiddenCount > 0) {
      textParts.push(`  ...và còn ${input.digest.hiddenCount} hoạt động khác trong ứng dụng.`);
    }
  }
  textParts.push('', `Chúc ${greetingNames} có một hành trình thật ấm áp và trọn vẹn!`);
  if (safeAppUrl) {
    textParts.push('', `Mở Our Little Christmas Wishbook: ${safeAppUrl}`);
  }

  return { subject, html, text: textParts.join('\n') };
}
