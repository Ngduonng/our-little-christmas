import { GoogleGenAI } from '@google/genai';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, type DocumentData } from 'firebase-admin/firestore';
import nodemailer from 'nodemailer';
import {
  addDaysToYyyyMmDd,
  buildAgentReminderEmail,
  buildGeminiReminderPrompt,
  buildReminderLogId,
  DEFAULT_TIME_ZONE,
  findDueReminderMilestone,
  FIXED_REMINDER_DAYS_BEFORE,
  formatDateInTimeZone,
  isValidReminderEmail,
  parseServiceAccountJson,
  summarizeItineraryForEmail,
  type ActivityDigestItem,
} from './agentLogic.js';

interface MailPayload {
  to: string[];
  subject: string;
  html: string;
  text: string;
}

type MailProvider = 'gmail-smtp' | 'resend';

function initFirestore() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON ?? '';
  const serviceAccount = parseServiceAccountJson(raw);

  if (getApps().length === 0) {
    initializeApp({
      credential: cert(serviceAccount as Record<string, string>),
      projectId: serviceAccount.project_id,
    });
  }
  return getFirestore();
}

function createEmailSender(): {
  provider: MailProvider;
  send: (payload: MailPayload) => Promise<string | null>;
} {
  const gmailUser = (process.env.GMAIL_USER ?? '').trim();
  const gmailAppPassword = (process.env.GMAIL_APP_PASSWORD ?? '').replace(/\s+/g, '');

  if (gmailUser && gmailAppPassword) {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailAppPassword,
      },
    });
    const fromHeader = (process.env.MAIL_FROM ?? '').trim() || `Our Little Christmas <${gmailUser}>`;
    return {
      provider: 'gmail-smtp',
      send: async (payload) => {
        const info = await transporter.sendMail({
          from: fromHeader,
          to: payload.to.join(', '),
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
        });
        return info.messageId ?? null;
      },
    };
  }

  const resendApiKey = (process.env.RESEND_API_KEY ?? '').trim();
  if (resendApiKey) {
    const fromHeader =
      (process.env.RESEND_FROM_EMAIL ?? '').trim() || 'Wishbook Reminders <onboarding@resend.dev>';
    return {
      provider: 'resend',
      send: async (payload) => {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromHeader,
            to: payload.to,
            subject: payload.subject,
            html: payload.html,
            text: payload.text,
          }),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw new Error(`Resend API error (${res.status}): ${errText}`);
        }
        const json = (await res.json()) as { id?: string };
        return json.id ?? null;
      },
    };
  }

  throw new Error(
    'No email transport configured. Set GMAIL_USER + GMAIL_APP_PASSWORD (recommended, free) or RESEND_API_KEY.'
  );
}

async function generateWarmAiNote(prompt: string): Promise<string | undefined> {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) return undefined;

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are a warm, thoughtful couple-trip reminder assistant for "Our Little Christmas Wishbook". Write concise, heartfelt Vietnamese reminder notes strictly grounded in the provided itinerary and dream details.',
      store: false,
    });
    const text = interaction.output_text?.trim();
    return text || undefined;
  } catch (err) {
    console.warn(
      '[reminder-agent] Gemini personalization skipped due to error:',
      err instanceof Error ? err.message : String(err)
    );
    return undefined;
  }
}

async function main() {
  const dryRun = (process.env.DRY_RUN ?? '').trim().toLowerCase() === 'true';
  const testRecipient = (process.env.TEST_RECIPIENT_EMAIL ?? '').trim();
  const appUrl = (process.env.APP_URL ?? '').trim();
  const todayDate = formatDateInTimeZone(new Date(), DEFAULT_TIME_ZONE);

  console.log(`[reminder-agent] Starting run for ${todayDate} (dryRun=${dryRun})`);

  const mailer = dryRun ? null : createEmailSender();

  // Instant one-click test mode from GitHub Actions workflow_dispatch
  if (testRecipient) {
    if (!isValidReminderEmail(testRecipient)) {
      throw new Error(`TEST_RECIPIENT_EMAIL is invalid: "${testRecipient}"`);
    }
    const tomorrowDate = addDaysToYyyyMmDd(todayDate, 1);
    const sampleDigest = summarizeItineraryForEmail([
      {
        id: 'sample-1',
        title: 'Thưởng thức cacao nóng & chuẩn bị hành lý',
        date: tomorrowDate,
        startTime: '08:00',
        endTime: '09:00',
        category: 'Food',
        locationName: 'Our Little Christmas Wishbook',
        status: 'Done',
        sortOrder: 0,
      },
      {
        id: 'sample-2',
        title: 'Dạo phố ngắm đèn Giáng Sinh & chụp ảnh kỷ niệm',
        date: tomorrowDate,
        startTime: '18:30',
        endTime: '20:30',
        category: 'Attraction',
        locationName: 'Quảng trường Giáng Sinh',
        status: 'Planned',
        sortOrder: 1,
      },
    ]);
    const aiNote = await generateWarmAiNote(
      buildGeminiReminderPrompt({
        dreamTitle: 'Test kết nối Reminder Agent',
        dreamDescription: 'Thư thử nghiệm xác nhận kết nối gửi email nhắc lịch tự động trước chuyến đi 1 ngày.',
        targetDate: tomorrowDate,
        daysBefore: 1,
        partnerNames: ['Him', 'Her'],
        digest: sampleDigest,
      })
    );
    const email = buildAgentReminderEmail({
      dreamTitle: 'Test kết nối Reminder Agent',
      dreamDescription:
        'Chúc mừng! Agent nhắc lịch Giáng Sinh của Our Little Christmas Wishbook đã kết nối thành công. Từ nay hệ thống sẽ tự động gửi thư nhắc tới hai bạn trước mỗi chuyến đi đúng 1 ngày.',
      targetDate: tomorrowDate,
      daysBefore: 1,
      partnerNames: ['Him', 'Her'],
      digest: sampleDigest,
      aiNote,
      appUrl,
    });

    if (dryRun || !mailer) {
      console.log(`[reminder-agent][DRY_RUN] Would send test email to ${testRecipient}: ${email.subject}`);
      return;
    }

    const msgId = await mailer.send({
      to: [testRecipient],
      subject: `[Test] ${email.subject}`,
      html: email.html,
      text: email.text,
    });
    console.log(`[reminder-agent] Test email sent to ${testRecipient} via ${mailer.provider} (id=${msgId})`);
    return;
  }

  const db = initFirestore();
  const dreamsSnap = await db.collection('sharedDreams').where('status', '==', 'Planned').get();

  if (dreamsSnap.empty) {
    console.log('[reminder-agent] No Planned shared dreams found.');
    return;
  }

  const coupleCache = new Map<string, DocumentData | null>();
  const userCache = new Map<string, DocumentData | null>();

  const getCouple = async (coupleId: string) => {
    if (coupleCache.has(coupleId)) return coupleCache.get(coupleId) ?? null;
    const snap = await db.collection('couples').doc(coupleId).get();
    const data = snap.exists ? snap.data() ?? null : null;
    coupleCache.set(coupleId, data);
    return data;
  };

  const getUser = async (uid: string) => {
    if (userCache.has(uid)) return userCache.get(uid) ?? null;
    const snap = await db.collection('users').doc(uid).get();
    const data = snap.exists ? snap.data() ?? null : null;
    userCache.set(uid, data);
    return data;
  };

  let sentCount = 0;

  for (const dreamDoc of dreamsSnap.docs) {
    const dream = dreamDoc.data();
    const coupleId = typeof dream.coupleId === 'string' ? dream.coupleId : '';
    const targetDate = typeof dream.targetDate === 'string' ? dream.targetDate.trim() : '';
    if (!coupleId || !targetDate) continue;

    const couple = await getCouple(coupleId);
    if (!couple) continue;

    // Always remind strictly 1 day before the Planned dream's target date
    const daysBefore = findDueReminderMilestone({
      status: String(dream.status ?? ''),
      targetDate,
      todayDate,
      reminderDaysBefore: FIXED_REMINDER_DAYS_BEFORE,
    });
    if (daysBefore === null) continue;

    const logId = buildReminderLogId(dreamDoc.id, targetDate, daysBefore);
    const logRef = db.collection('dreamReminderLogs').doc(logId);
    const existingLog = await logRef.get();
    if (existingLog.exists) {
      console.log(`[reminder-agent] Already sent (${logId}), skipping.`);
      continue;
    }

    const memberIds: string[] = Array.isArray(couple.memberIds) ? couple.memberIds : [];
    const recipientsSet = new Set<string>();
    const partnerNames: string[] = [];

    for (const uid of memberIds) {
      const profile = await getUser(uid);
      if (!profile) continue;
      if (typeof profile.nickname === 'string' && profile.nickname.trim()) {
        partnerNames.push(profile.nickname.trim());
      } else if (typeof profile.displayName === 'string' && profile.displayName.trim()) {
        partnerNames.push(profile.displayName.trim());
      }
      if (profile.dreamRemindersEnabled === true && isValidReminderEmail(profile.reminderEmail)) {
        recipientsSet.add(profile.reminderEmail.trim().toLowerCase());
      }
    }

    const recipients = Array.from(recipientsSet);
    if (recipients.length === 0) {
      console.log(`[reminder-agent] No opted-in emails for dream ${dreamDoc.id}, skipping.`);
      continue;
    }

    // Fetch day-by-day itinerary activities so the reminder includes their actual plan
    const activitiesSnap = await db
      .collection('sharedDreams')
      .doc(dreamDoc.id)
      .collection('activities')
      .limit(100)
      .get();

    const activities: ActivityDigestItem[] = activitiesSnap.docs.map((actDoc) => {
      const a = actDoc.data();
      let locationSummary = typeof a.locationName === 'string' ? a.locationName.trim() : '';
      if (Array.isArray(a.locations) && a.locations.length > 0) {
        const validNames = a.locations
          .map((loc: unknown) => {
            if (!loc || typeof loc !== 'object') return null;
            const obj = loc as Record<string, unknown>;
            const name = typeof obj.name === 'string' ? obj.name.trim() : '';
            const address = typeof obj.address === 'string' ? obj.address.trim() : '';
            return {
              label: name || address,
              isSelected: Boolean(obj.isSelected),
            };
          })
          .filter((item): item is { label: string; isSelected: boolean } => Boolean(item && item.label));

        if (validNames.length === 1) {
          locationSummary = validNames[0].label;
        } else if (validNames.length > 1) {
          const primary = validNames.find((x) => x.isSelected) ?? validNames[0];
          locationSummary = `${primary.label} (+${validNames.length - 1} lựa chọn khác)`;
        }
      }
      return {
        id: actDoc.id,
        title: typeof a.title === 'string' ? a.title : '',
        date: typeof a.date === 'string' ? a.date : '',
        startTime: typeof a.startTime === 'string' ? a.startTime : '',
        endTime: typeof a.endTime === 'string' ? a.endTime : '',
        category: typeof a.category === 'string' ? a.category : 'Other',
        locationName: locationSummary,
        status: typeof a.status === 'string' ? a.status : 'Planned',
        sortOrder: typeof a.sortOrder === 'number' ? a.sortOrder : 0,
      };
    });

    const digest = summarizeItineraryForEmail(activities);
    const dreamTitle = typeof dream.title === 'string' ? dream.title : 'Shared Dream';
    const dreamDescription = typeof dream.description === 'string' ? dream.description : '';

    const aiNote = await generateWarmAiNote(
      buildGeminiReminderPrompt({
        dreamTitle,
        dreamDescription,
        targetDate,
        daysBefore,
        partnerNames,
        digest,
      })
    );

    const email = buildAgentReminderEmail({
      dreamTitle,
      dreamDescription,
      targetDate,
      daysBefore,
      partnerNames,
      digest,
      aiNote,
      appUrl,
    });

    if (dryRun || !mailer) {
      console.log(
        `[reminder-agent][DRY_RUN] Would send (${logId}) to [${recipients.join(', ')}] — "${email.subject}" (activities=${digest.totalCount}, aiNote=${Boolean(aiNote)})`
      );
      continue;
    }

    try {
      const messageId = await mailer.send({
        to: recipients,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });

      await logRef.set({
        dreamId: dreamDoc.id,
        coupleId,
        targetDate,
        daysBefore,
        recipients,
        provider: mailer.provider,
        providerMessageId: messageId,
        usedAiPersonalization: Boolean(aiNote),
        activityCount: digest.totalCount,
        sentAt: FieldValue.serverTimestamp(),
      });

      sentCount += 1;
      console.log(
        `[reminder-agent] Sent (${logId}) to ${recipients.length} recipient(s) via ${mailer.provider} (id=${messageId})`
      );
    } catch (err) {
      console.error(
        `[reminder-agent] Failed sending (${logId}):`,
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  console.log(`[reminder-agent] Completed run. Total emails sent: ${sentCount}`);
}

main().catch((err) => {
  console.error('[reminder-agent] Fatal error:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
