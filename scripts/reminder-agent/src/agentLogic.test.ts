import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAgentReminderEmail,
  buildGeminiReminderPrompt,
  buildReminderLogId,
  daysUntilTargetDate,
  findDueReminderMilestone,
  formatDateInTimeZone,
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

test('milestone matching and Vietnam timezone rollover work cleanly', () => {
  const vnDate = formatDateInTimeZone(new Date('2026-12-23T18:30:00Z'), 'Asia/Ho_Chi_Minh');
  assert.equal(vnDate, '2026-12-24');
  assert.equal(daysUntilTargetDate('2026-12-25', vnDate), 1);

  assert.equal(
    findDueReminderMilestone({
      status: 'Planned',
      targetDate: '2026-12-25',
      todayDate: vnDate,
      reminderDaysBefore: [7, 3, 1],
    }),
    1
  );

  assert.equal(
    findDueReminderMilestone({
      status: 'Wishlist',
      targetDate: '2026-12-25',
      todayDate: vnDate,
      reminderDaysBefore: [7, 3, 1],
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

test('buildAgentReminderEmail escapes HTML and includes AI note and itinerary safely', () => {
  const digest = summarizeItineraryForEmail([
    {
      id: '1',
      title: 'Check-in <Cabin>',
      date: '2026-12-24',
      startTime: '14:00',
      endTime: '15:00',
      category: 'Accommodation',
      locationName: 'Da Lat',
      status: 'Planned',
      sortOrder: 0,
    },
  ]);

  const prompt = buildGeminiReminderPrompt({
    dreamTitle: 'Da Lat Winter Trip',
    dreamDescription: 'Warm scarves & cocoa',
    targetDate: '2026-12-24',
    daysBefore: 3,
    partnerNames: ['Minh', 'Linh'],
    digest,
  });
  assert.match(prompt, /Minh & Linh/);
  assert.match(prompt, /Check-in <Cabin>/);

  const email = buildAgentReminderEmail({
    dreamTitle: 'Da Lat <Trip>',
    dreamDescription: 'Hot cocoa',
    targetDate: '2026-12-24',
    daysBefore: 3,
    partnerNames: ['Minh', 'Linh'],
    digest,
    aiNote: 'Nhớ mang áo ấm & <khăn len> nhé!\nChúc hai bạn vui vẻ.',
    appUrl: 'https://example.com',
  });

  assert.match(email.subject, /Còn 3 ngày nữa/);
  assert.equal(email.html.includes('<Trip>'), false);
  assert.equal(email.html.includes('&lt;Trip&gt;'), true);
  assert.equal(email.html.includes('&lt;khăn len&gt;'), true);
  assert.equal(email.html.includes('<br />'), true);
  assert.equal(email.html.includes('Check-in &lt;Cabin&gt;'), true);
  assert.equal(email.html.includes('https://example.com'), true);
});
