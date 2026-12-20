import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, type DocumentData } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { defineSecret, defineString } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import {
  buildDreamReminderEmail,
  buildReminderLogId,
  DEFAULT_TIME_ZONE,
  findDueReminderMilestone,
  formatDateInTimeZone,
  isValidReminderEmail,
  normalizeReminderDays,
} from './reminderLogic';

initializeApp();
const db = getFirestore();

// Set via: firebase functions:secrets:set RESEND_API_KEY
const resendApiKey = defineSecret('RESEND_API_KEY');

// Optional overrides configured in functions/.env or during deploy prompt
const resendFromEmail = defineString('RESEND_FROM_EMAIL', {
  default: 'Wishbook Reminders <onboarding@resend.dev>',
});
const wishbookAppUrl = defineString('APP_URL', {
  default: '',
});

interface ResendSendResult {
  id: string;
}

async function sendViaResend(input: {
  apiKey: string;
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
}): Promise<ResendSendResult> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: input.from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new Error(`Resend API error (${response.status}): ${errorBody}`);
  }

  return (await response.json()) as ResendSendResult;
}

/**
 * Daily scheduled job (08:00 Asia/Ho_Chi_Minh).
 * Checks all Shared Dreams with status == 'Planned' and sends a reminder email
 * to both partners when their configured milestone (e.g. 7, 3, 1, or 0 days left) matches.
 * Uses dreamReminderLogs/{dreamId}_{targetDate}_{daysBefore}d for idempotency.
 */
export const sendPlannedDreamReminders = onSchedule(
  {
    schedule: 'every day 08:00',
    timeZone: DEFAULT_TIME_ZONE,
    region: 'asia-southeast1',
    secrets: [resendApiKey],
    retryCount: 1,
  },
  async () => {
    const apiKey = resendApiKey.value();
    if (!apiKey) {
      logger.error('Missing RESEND_API_KEY secret. Skipping dream reminders.');
      return;
    }

    const from = resendFromEmail.value();
    const appUrl = wishbookAppUrl.value();
    const todayDate = formatDateInTimeZone(new Date(), DEFAULT_TIME_ZONE);

    logger.info('Checking planned shared dreams for reminders', { todayDate });

    const dreamsSnap = await db
      .collection('sharedDreams')
      .where('status', '==', 'Planned')
      .get();

    if (dreamsSnap.empty) {
      logger.info('No Planned shared dreams found.');
      return;
    }

    // Per-run caches to minimize Firestore reads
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

      const reminderDaysBefore = normalizeReminderDays(couple.reminderDaysBefore);
      if (reminderDaysBefore.length === 0) continue;

      const daysBefore = findDueReminderMilestone({
        status: String(dream.status ?? ''),
        targetDate,
        todayDate,
        reminderDaysBefore,
      });
      if (daysBefore === null) continue;

      const logId = buildReminderLogId(dreamDoc.id, targetDate, daysBefore);
      const logRef = db.collection('dreamReminderLogs').doc(logId);
      const existingLog = await logRef.get();
      if (existingLog.exists) {
        logger.info('Reminder already sent for milestone, skipping', { logId });
        continue;
      }

      const memberIds: string[] = Array.isArray(couple.memberIds) ? couple.memberIds : [];
      const recipientsSet = new Set<string>();
      for (const uid of memberIds) {
        const profile = await getUser(uid);
        if (!profile) continue;
        if (profile.dreamRemindersEnabled !== true) continue;
        if (isValidReminderEmail(profile.reminderEmail)) {
          recipientsSet.add(profile.reminderEmail.trim().toLowerCase());
        }
      }

      const recipients = Array.from(recipientsSet);
      if (recipients.length === 0) {
        logger.info('No opted-in reminder emails for couple, skipping', {
          dreamId: dreamDoc.id,
          coupleId,
        });
        continue;
      }

      const emailPayload = buildDreamReminderEmail({
        dreamTitle: typeof dream.title === 'string' ? dream.title : 'Shared Dream',
        dreamDescription: typeof dream.description === 'string' ? dream.description : '',
        targetDate,
        daysBefore,
        appUrl,
      });

      try {
        const result = await sendViaResend({
          apiKey,
          from,
          to: recipients,
          subject: emailPayload.subject,
          html: emailPayload.html,
          text: emailPayload.text,
        });

        await logRef.set({
          dreamId: dreamDoc.id,
          coupleId,
          targetDate,
          daysBefore,
          recipients,
          provider: 'resend',
          providerMessageId: result.id ?? null,
          sentAt: FieldValue.serverTimestamp(),
        });

        sentCount += 1;
        logger.info('Sent planned dream reminder email', {
          logId,
          recipientCount: recipients.length,
          messageId: result.id,
        });
      } catch (err) {
        logger.error('Failed to send planned dream reminder', {
          dreamId: dreamDoc.id,
          logId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    logger.info('Finished scheduled planned dream reminder run', { sentCount });
  }
);

/**
 * Optional authenticated test callable — sends a single sample reminder email
 * strictly to the caller's own saved reminderEmail so setup can be verified immediately.
 */
export const sendTestDreamReminder = onCall(
  {
    region: 'asia-southeast1',
    secrets: [resendApiKey],
  },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) {
      throw new HttpsError('unauthenticated', 'Please sign in first.');
    }

    const userSnap = await db.collection('users').doc(uid).get();
    if (!userSnap.exists) {
      throw new HttpsError('not-found', 'User profile not found.');
    }

    const profile = userSnap.data() ?? {};
    if (!isValidReminderEmail(profile.reminderEmail)) {
      throw new HttpsError(
        'failed-precondition',
        'Please save a valid reminder email in Settings first.'
      );
    }

    const apiKey = resendApiKey.value();
    if (!apiKey) {
      throw new HttpsError('internal', 'RESEND_API_KEY secret is not configured.');
    }

    const toEmail = profile.reminderEmail.trim().toLowerCase();
    const todayDate = formatDateInTimeZone(new Date(), DEFAULT_TIME_ZONE);
    const emailPayload = buildDreamReminderEmail({
      dreamTitle: 'Test Reminder — Our Little Christmas',
      dreamDescription:
        'Your automatic Planned Dream email reminders are working! Both partners will receive emails on the days you chose in Settings.',
      targetDate: todayDate,
      daysBefore: 3,
      appUrl: wishbookAppUrl.value(),
    });

    const result = await sendViaResend({
      apiKey,
      from: resendFromEmail.value(),
      to: [toEmail],
      subject: `[Test] ${emailPayload.subject}`,
      html: emailPayload.html,
      text: emailPayload.text,
    });

    return { ok: true, messageId: result.id ?? null, sentTo: toEmail };
  }
);
