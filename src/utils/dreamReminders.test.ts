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
  FIXED_REMINDER_DAYS_BEFORE,
  formatDateInTimeZone,
  formatVietnameseDisplayDate,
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
  const utcEvening = new Date('2026-12-23T18:00:00Z');
  assert.equal(formatDateInTimeZone(utcEvening, 'Asia/Ho_Chi_Minh'), '2026-12-24');
  assert.equal(formatDateInTimeZone(utcEvening, 'UTC'), '2026-12-23');
  assert.equal(formatVietnameseDisplayDate('2026-12-24'), '24/12/2026');
});

test('findDueReminderMilestone triggers strictly 1 day before for unsent Planned dreams', () => {
  assert.deepEqual(FIXED_REMINDER_DAYS_BEFORE, [1]);

  // 1 day before -> triggers
  assert.equal(
    findDueReminderMilestone({
      status: 'Planned',
      targetDate: '2026-12-24',
      todayDate: '2026-12-23',
    }),
    1
  );

  // 3 days or 7 days before -> does NOT trigger
  assert.equal(
    findDueReminderMilestone({
      status: 'Planned',
      targetDate: '2026-12-24',
      todayDate: '2026-12-21',
    }),
    null
  );
  assert.equal(
    findDueReminderMilestone({
      status: 'Planned',
      targetDate: '2026-12-24',
      todayDate: '2026-12-17',
    }),
    null
  );

  // Already sent for 1d milestone -> skip
  assert.equal(
    findDueReminderMilestone({
      status: 'Planned',
      targetDate: '2026-12-24',
      todayDate: '2026-12-23',
      alreadySentDays: [1],
    }),
    null
  );

  // Wishlist or Completed never trigger
  assert.equal(
    findDueReminderMilestone({
      status: 'Wishlist',
      targetDate: '2026-12-24',
      todayDate: '2026-12-23',
    }),
    null
  );
  assert.equal(
    findDueReminderMilestone({
      status: 'Completed',
      targetDate: '2026-12-24',
      todayDate: '2026-12-23',
    }),
    null
  );

  // Past target dates never trigger
  assert.equal(
    findDueReminderMilestone({
      status: 'Planned',
      targetDate: '2026-12-10',
      todayDate: '2026-12-20',
    }),
    null
  );
});

test('buildReminderLogId produces deterministic safe IDs per dream, targetDate, and milestone', () => {
  assert.equal(buildReminderLogId('dream_123', '2026-12-24', 1), 'dream_123_2026-12-24_1d');
  assert.notEqual(
    buildReminderLogId('dream_123', '2026-12-24', 1),
    buildReminderLogId('dream_123', '2026-12-25', 1)
  );
});

test('normalizeReminderDays defaults to [1] and sanitizes arrays', () => {
  assert.deepEqual(normalizeReminderDays([1, 7, 3, 3, -2, 99, 'bad', 0]), [7, 3, 1, 0]);
  assert.deepEqual(normalizeReminderDays(undefined), [1]);
  assert.deepEqual(normalizeReminderDays([]), []);
});

test('validateReminderSettingsInput validates email without requiring day selection', () => {
  assert.equal(isValidReminderEmailOrEmpty(''), true);
  assert.equal(isValidReminderEmailOrEmpty('love@example.com'), true);
  assert.equal(isValidReminderEmailOrEmpty('not-an-email'), false);

  assert.deepEqual(
    validateReminderSettingsInput({
      reminderEmail: 'dn7898471@gmail.com',
      dreamRemindersEnabled: true,
    }),
    {}
  );

  const missingEmail = validateReminderSettingsInput({
    reminderEmail: '',
    dreamRemindersEnabled: true,
  });
  assert.ok(missingEmail.reminderEmail);

  assert.deepEqual(
    validateReminderSettingsInput({
      reminderEmail: '',
      dreamRemindersEnabled: false,
    }),
    {}
  );
});

test('buildDreamReminderEmail uses festive Christmas styling and escapes HTML safely', () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  const email = buildDreamReminderEmail({
    dreamTitle: 'Đà Lạt <Winter>',
    dreamDescription: 'Hot cocoa & "Polaroids"',
    targetDate: '2026-12-24',
    daysBefore: 1,
    appUrl: 'https://example.com',
  });
  assert.match(email.subject, /Ngày mai đến hẹn rồi/);
  assert.equal(email.html.includes('Georgia'), false);
  assert.equal(email.html.includes('24/12/2026'), true);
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
