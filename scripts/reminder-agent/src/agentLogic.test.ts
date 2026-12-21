import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToYyyyMmDd,
  buildAgentReminderEmail,
  buildGeminiReminderPrompt,
  buildReminderLogId,
  daysUntilTargetDate,
  findDueReminderMilestone,
  FIXED_REMINDER_DAYS_BEFORE,
  formatDateInTimeZone,
  formatVietnameseDisplayDate,
  parseServiceAccountJson,
  summarizeItineraryForEmail,
} from './agentLogic';

test('parseServiceAccountJson handles raw JSON, base64 JSON, and rejects invalid input', () => {
  const raw = JSON.stringify({
    project_id: 'our-little-christmas-f4dbf',
    client_email: 'bot@our-little-christmas-f4dbf.iam.gserviceaccount.com',
    private_key: '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----',
  });

  const fromRaw = parseServiceAccountJson(raw);
  assert.equal(fromRaw.project_id, 'our-little-christmas-f4dbf');
  assert.equal(fromRaw.private_key.includes('\n'), true);

  const b64 = Buffer.from(raw, 'utf8').toString('base64');
  const fromB64 = parseServiceAccountJson(b64);
  assert.equal(fromB64.client_email, 'bot@our-little-christmas-f4dbf.iam.gserviceaccount.com');

  assert.throws(() => parseServiceAccountJson(''));
  assert.throws(() => parseServiceAccountJson('{"project_id":"only"}'));
});

test('fixed 1-day-before milestone matching and Vietnam timezone rollover work cleanly', () => {
  assert.deepEqual(FIXED_REMINDER_DAYS_BEFORE, [1]);

  const vnDate = formatDateInTimeZone(new Date('2026-12-23T18:30:00Z'), 'Asia/Ho_Chi_Minh');
  assert.equal(vnDate, '2026-12-24');
  assert.equal(addDaysToYyyyMmDd(vnDate, 1), '2026-12-25');
  assert.equal(formatVietnameseDisplayDate('2026-12-25'), '25/12/2026');
  assert.equal(daysUntilTargetDate('2026-12-25', vnDate), 1);

  // Matches exactly 1 day before
  assert.equal(
    findDueReminderMilestone({
      status: 'Planned',
      targetDate: '2026-12-25',
      todayDate: vnDate,
    }),
    1
  );

  // Does NOT trigger 3 days or 7 days before anymore
  assert.equal(
    findDueReminderMilestone({
      status: 'Planned',
      targetDate: '2026-12-27',
      todayDate: vnDate,
    }),
    null
  );
  assert.equal(
    findDueReminderMilestone({
      status: 'Planned',
      targetDate: '2026-12-31',
      todayDate: vnDate,
    }),
    null
  );

  // Non-Planned dreams never trigger
  assert.equal(
    findDueReminderMilestone({
      status: 'Wishlist',
      targetDate: '2026-12-25',
      todayDate: vnDate,
    }),
    null
  );

  assert.equal(buildReminderLogId('dream-1', '2026-12-25', 1), 'dream-1_2026-12-25_1d');
});

test('summarizeItineraryForEmail sorts timed before untimed and caps displayed rows', () => {
  const digest = summarizeItineraryForEmail(
    [
      {
        id: '3',
        title: 'Flexible shopping',
        date: '2026-12-24',
        startTime: '',
        endTime: '',
        category: 'Shopping',
        locationName: '',
        status: 'Planned',
        sortOrder: 0,
      },
      {
        id: '2',
        title: 'Dinner',
        date: '2026-12-24',
        startTime: '19:00',
        endTime: '21:00',
        category: 'Food',
        locationName: 'Pine Bistro',
        status: 'Planned',
        sortOrder: 1,
      },
      {
        id: '1',
        title: 'Breakfast',
        date: '2026-12-24',
        startTime: '08:00',
        endTime: '09:00',
        category: 'Food',
        locationName: 'Cafe',
        status: 'Done',
        sortOrder: 0,
      },
    ],
    2
  );

  assert.equal(digest.totalCount, 3);
  assert.equal(digest.completedCount, 1);
  assert.equal(digest.shownCount, 2);
  assert.equal(digest.hiddenCount, 1);
  assert.deepEqual(
    digest.days[0].items.map((i) => i.title),
    ['Breakfast', 'Dinner']
  );
});

test('buildAgentReminderEmail renders festive Christmas HTML, escapes entities, and avoids Georgia font', () => {
  const digest = summarizeItineraryForEmail([
    {
      id: '1',
      title: 'Check-in <Cabin>',
      date: '2026-12-25',
      startTime: '14:00',
      endTime: '15:00',
      category: 'Accommodation',
      locationName: 'Đà Lạt',
      status: 'Planned',
      sortOrder: 0,
    },
  ]);

  const prompt = buildGeminiReminderPrompt({
    dreamTitle: 'Đón Giáng Sinh ở Đà Lạt',
    dreamDescription: 'Áo len ấm & cacao nóng',
    targetDate: '2026-12-25',
    daysBefore: 1,
    partnerNames: ['Minh', 'Linh'],
    digest,
  });
  assert.match(prompt, /Minh & Linh/);
  assert.match(prompt, /25\/12\/2026/);
  assert.match(prompt, /Check-in <Cabin>/);

  const email = buildAgentReminderEmail({
    dreamTitle: 'Đón Giáng Sinh <Đà Lạt>',
    dreamDescription: 'Cacao nóng & khăn len ấm',
    targetDate: '2026-12-25',
    daysBefore: 1,
    partnerNames: ['Minh', 'Linh'],
    digest,
    aiNote: 'Nhớ mang áo ấm & <khăn len> nhé!\nChúc hai bạn Giáng Sinh thật vui.',
    appUrl: 'https://example.com',
  });

  assert.match(email.subject, /Ngày mai đến hẹn rồi/);
  assert.equal(email.html.includes('Georgia'), false);
  assert.equal(email.html.includes('25/12/2026'), true);
  assert.equal(email.html.includes('<Đà Lạt>'), false);
  assert.equal(email.html.includes('&lt;Đà Lạt&gt;'), true);
  assert.equal(email.html.includes('&lt;khăn len&gt;'), true);
  assert.equal(email.html.includes('<br />'), true);
  assert.equal(email.html.includes('Check-in &lt;Cabin&gt;'), true);
  assert.equal(email.html.includes('https://example.com'), true);
  assert.equal(email.html.includes('gửi trước chuyến đi 1 ngày'), true);
});
