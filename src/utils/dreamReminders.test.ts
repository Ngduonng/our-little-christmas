import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildDreamReminderEmail,
  buildReminderLogId,
  daysUntilTargetDate,
  escapeHtml,
  findDueReminderMilestone,
  formatDateInTimeZone,
  isValidReminderEmailOrEmpty,
  normalizeReminderDays,
  validateReminderSettingsInput,
} from './dreamReminders';

test('daysUntilTargetDate computes pure calendar difference without timezone drift', () => {
  assert.equal(daysUntilTargetDate('2026-12-24', '2026-12-24'), 0);
  assert.equal(daysUntilTargetDate('2026-12-24', '2026-12-23'), 1);
  assert.equal(daysUntilTargetDate('2026-12-24', '2026-12-17'), 7);
  assert.equal(daysUntilTargetDate('2027-01-01', '2026-12-30'), 2);
  assert.equal(daysUntilTargetDate('2026-12-20', '2026-12-24'), -4);
  assert.equal(daysUntilTargetDate('2026-02-30', '2026-02-01'), null);
  assert.equal(daysUntilTargetDate('', '2026-12-20'), null);
});

test('formatDateInTimeZone respects Asia/Ho_Chi_Minh UTC+7 rollover', () => {
  // 2026-12-23 18:00 UTC is 2026-12-24 01:00 in Ho Chi Minh City
  const utcEvening = new Date('2026-12-23T18:00:00Z');
  assert.equal(formatDateInTimeZone(utcEvening, 'Asia/Ho_Chi_Minh'), '2026-12-24');
  assert.equal(formatDateInTimeZone(utcEvening, 'UTC'), '2026-12-23');
});

test('findDueReminderMilestone matches only Planned dreams on configured unsent days', () => {
  assert.equal(
    findDueReminderMilestone({
      status: 'Planned',
      targetDate: '2026-12-24',
      todayDate: '2026-12-21',
      reminderDaysBefore: [7, 3, 1],
    }),
    3
  );

  // Already sent for 3d milestone -> skip
  assert.equal(
    findDueReminderMilestone({
      status: 'Planned',
      targetDate: '2026-12-24',
      todayDate: '2026-12-21',
      reminderDaysBefore: [7, 3, 1],
      alreadySentDays: [3],
    }),
    null
  );

  // Wishlist or Completed never trigger
  assert.equal(
    findDueReminderMilestone({
      status: 'Wishlist',
      targetDate: '2026-12-24',
      todayDate: '2026-12-21',
      reminderDaysBefore: [7, 3, 1],
    }),
    null
  );
  assert.equal(
    findDueReminderMilestone({
      status: 'Completed',
      targetDate: '2026-12-24',
      todayDate: '2026-12-24',
      reminderDaysBefore: [7, 3, 1, 0],
    }),
    null
  );

  // Past target dates never trigger
  assert.equal(
    findDueReminderMilestone({
      status: 'Planned',
      targetDate: '2026-12-10',
      todayDate: '2026-12-20',
      reminderDaysBefore: [7, 3, 1, 0],
    }),
    null
  );
});

test('buildReminderLogId produces deterministic safe IDs per dream, targetDate, and milestone', () => {
  assert.equal(buildReminderLogId('dream_123', '2026-12-24', 3), 'dream_123_2026-12-24_3d');
  assert.notEqual(
    buildReminderLogId('dream_123', '2026-12-24', 3),
    buildReminderLogId('dream_123', '2026-12-25', 3)
  );
});

test('normalizeReminderDays deduplicates, bounds, and sorts descending', () => {
  assert.deepEqual(normalizeReminderDays([1, 7, 3, 3, -2, 99, 'bad', 0]), [7, 3, 1, 0]);
  assert.deepEqual(normalizeReminderDays(undefined), [7, 3, 1]);
  assert.deepEqual(normalizeReminderDays([]), []);
});

test('validateReminderSettingsInput and email validator guard against bad input', () => {
  assert.equal(isValidReminderEmailOrEmpty(''), true);
  assert.equal(isValidReminderEmailOrEmpty('love@example.com'), true);
  assert.equal(isValidReminderEmailOrEmpty('not-an-email'), false);

  assert.deepEqual(
    validateReminderSettingsInput({
      reminderEmail: 'dn7898471@gmail.com',
      dreamRemindersEnabled: true,
      reminderDaysBefore: [7, 3, 1],
    }),
    {}
  );

  const missingEmail = validateReminderSettingsInput({
    reminderEmail: '',
    dreamRemindersEnabled: true,
    reminderDaysBefore: [7],
  });
  assert.ok(missingEmail.reminderEmail);

  const missingDays = validateReminderSettingsInput({
    reminderEmail: 'a@b.com',
    dreamRemindersEnabled: true,
    reminderDaysBefore: [],
  });
  assert.ok(missingDays.reminderDaysBefore);

  assert.deepEqual(
    validateReminderSettingsInput({
      reminderEmail: '',
      dreamRemindersEnabled: false,
      reminderDaysBefore: [],
    }),
    {}
  );
});

test('buildDreamReminderEmail escapes HTML entities safely in title and description', () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  const email = buildDreamReminderEmail({
    dreamTitle: 'Da Lat <Winter>',
    dreamDescription: 'Hot cocoa & "Polaroids"',
    targetDate: '2026-12-24',
    daysBefore: 3,
    appUrl: 'https://example.com',
  });
  assert.equal(email.subject, 'Reminder (in 3 days): Da Lat <Winter>');
  assert.equal(email.html.includes('<Winter>'), false);
  assert.equal(email.html.includes('&lt;Winter&gt;'), true);
  assert.equal(email.html.includes('https://example.com'), true);
});

test('firestore.rules allows optional reminder fields on users and couples without weakening security', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /'reminderEmail'/);
  assert.match(rules, /'dreamRemindersEnabled'/);
  assert.match(rules, /'reminderDaysBefore'/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});
