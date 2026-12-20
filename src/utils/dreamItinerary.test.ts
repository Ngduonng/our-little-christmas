import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ACTIVITY_TEMPLATES,
  buildGoogleMapsUrl,
  chunkBatchItems,
  compareActivities,
  computeItineraryProgress,
  computeUntimedReorderUpdates,
  createInitialActivityForm,
  formatDurationLabel,
  formatLocalDateString,
  formatTimeRange,
  getNextDayDateString,
  getNextSortOrder,
  groupActivitiesByDate,
  isExplicitMapsUrl,
  isValidCalendarDate,
  isValidTimeString,
  validateActivityInput,
} from './dreamItinerary';

test('calendar date and time validators handle real local dates and 24-hour times', () => {
  assert.equal(isValidCalendarDate('2026-12-24'), true);
  assert.equal(isValidCalendarDate('2024-02-29'), true);
  assert.equal(isValidCalendarDate('2026-02-29'), false);
  assert.equal(isValidCalendarDate('2026-13-01'), false);
  assert.equal(isValidCalendarDate('24/12/2026'), false);
  assert.equal(isValidCalendarDate(''), false);

  assert.equal(isValidTimeString('00:00'), true);
  assert.equal(isValidTimeString('08:30'), true);
  assert.equal(isValidTimeString('23:59'), true);
  assert.equal(isValidTimeString('24:00'), false);
  assert.equal(isValidTimeString('8:30'), false);
  assert.equal(isValidTimeString('12:60'), false);

  assert.equal(formatLocalDateString(new Date(2026, 11, 24, 23, 55)), '2026-12-24');
  assert.equal(getNextDayDateString('2026-12-31'), '2027-01-01');
  assert.equal(getNextDayDateString('2026-12-24'), '2026-12-25');
});

test('formatTimeRange and formatDurationLabel display crisp human-readable labels', () => {
  assert.equal(formatTimeRange('08:00', '09:30'), '08:00–09:30');
  assert.equal(formatTimeRange('20:00', ''), '20:00');
  assert.equal(formatTimeRange('', '11:00'), 'Until 11:00');
  assert.equal(formatTimeRange('', ''), 'Anytime');

  assert.equal(formatDurationLabel('08:00', '09:30'), '1h 30m');
  assert.equal(formatDurationLabel('09:00', '10:00'), '1h');
  assert.equal(formatDurationLabel('14:00', '14:45'), '45m');
  assert.equal(formatDurationLabel('14:00', '13:00'), '');
  assert.equal(formatDurationLabel('', '13:00'), '');
});

test('buildGoogleMapsUrl prefers valid explicit URL and falls back to search URL without API key', () => {
  assert.equal(
    buildGoogleMapsUrl({
      mapsUrl: 'https://maps.app.goo.gl/example123',
      locationName: 'Xuan Huong Lake',
      address: 'Da Lat',
    }),
    'https://maps.app.goo.gl/example123'
  );
  assert.equal(isExplicitMapsUrl('https://maps.app.goo.gl/example123'), true);

  assert.equal(
    buildGoogleMapsUrl({
      mapsUrl: 'javascript:alert(1)',
      locationName: 'Night Market',
      address: 'Nguyen Thi Minh Khai, Da Lat',
    }),
    'https://www.google.com/maps/search/?api=1&query=Night%20Market%2C%20Nguyen%20Thi%20Minh%20Khai%2C%20Da%20Lat'
  );
  assert.equal(isExplicitMapsUrl('javascript:alert(1)'), false);

  assert.equal(buildGoogleMapsUrl({ mapsUrl: '', locationName: '', address: '' }), '');
});

test('compareActivities and groupActivitiesByDate sort timed before untimed and preserve empty days', () => {
  const items = [
    { id: 'u2', date: '2026-12-24', startTime: '', endTime: '', sortOrder: 2, status: 'Planned' as const, estimatedCost: 0 },
    { id: 't2', date: '2026-12-24', startTime: '14:00', endTime: '16:00', sortOrder: 0, status: 'Done' as const, estimatedCost: 150000 },
    { id: 'u1', date: '2026-12-24', startTime: '', endTime: '', sortOrder: 0, status: 'Skipped' as const, estimatedCost: 0 },
    { id: 't1', date: '2026-12-24', startTime: '08:00', endTime: '09:00', sortOrder: 1, status: 'Done' as const, estimatedCost: 200000 },
    { id: 'd2', date: '2026-12-26', startTime: '10:00', endTime: '', sortOrder: 0, status: 'Planned' as const, estimatedCost: 500000 },
  ];

  const sorted = items.slice().sort(compareActivities);
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['t1', 't2', 'u1', 'u2', 'd2']
  );

  const groups = groupActivitiesByDate(items, ['2026-12-25']);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].dayNumber, 1);
  assert.equal(groups[0].date, '2026-12-24');
  assert.equal(groups[0].completedCount, 2);
  assert.equal(groups[0].skippedCount, 1);
  assert.equal(groups[1].dayNumber, 2);
  assert.equal(groups[1].date, '2026-12-25');
  assert.equal(groups[1].totalCount, 0);
  assert.equal(groups[2].dayNumber, 3);
  assert.equal(groups[2].date, '2026-12-26');

  const progress = computeItineraryProgress(items);
  assert.deepEqual(progress, {
    total: 5,
    completed: 2,
    skipped: 1,
    planned: 2,
    percent: 40,
    estimatedTotalVnd: 850000,
  });
});

test('validateActivityInput rejects bad titles, dates, times, costs, and URLs while accepting valid input', () => {
  const valid = validateActivityInput({
    title: 'Christmas Eve Dinner',
    date: '2026-12-24',
    startTime: '18:30',
    endTime: '20:30',
    category: 'Food',
    status: 'Planned',
    locationName: 'Pine Bistro',
    address: '12 Tran Hung Dao, Da Lat',
    mapsUrl: 'https://maps.google.com/?q=Da+Lat',
    notes: 'Reserve window seat',
    estimatedCost: '1.200.000',
  });
  assert.deepEqual(valid, {});

  const invalid = validateActivityInput({
    title: '   ',
    date: '2026-02-30',
    startTime: '18:30',
    endTime: '18:00',
    category: 'Food',
    status: 'Planned',
    locationName: '',
    address: '',
    mapsUrl: 'javascript:alert(1)',
    notes: '',
    estimatedCost: '-50000',
  });
  assert.ok(invalid.title);
  assert.ok(invalid.date);
  assert.ok(invalid.endTime);
  assert.ok(invalid.mapsUrl);
  assert.ok(invalid.estimatedCost);

  const equalTimes = validateActivityInput({
    title: 'Coffee',
    date: '2026-12-24',
    startTime: '14:00',
    endTime: '14:00',
    category: 'Food',
    status: 'Planned',
    locationName: '',
    address: '',
    mapsUrl: '',
    notes: '',
    estimatedCost: '',
  });
  assert.ok(equalTimes.endTime);
});

test('quick templates populate sensible values without saving automatically', () => {
  assert.equal(ACTIVITY_TEMPLATES.length, 5);
  const meal = ACTIVITY_TEMPLATES.find((t) => t.id === 'meal');
  assert.ok(meal);
  const form = createInitialActivityForm('2026-12-24', meal);
  assert.equal(form.date, '2026-12-24');
  assert.equal(form.category, 'Food');
  assert.equal(form.status, 'Planned');
  assert.ok(form.title.length > 0);
});

test('sort order, untimed reordering, and batch chunking behave deterministically', () => {
  assert.equal(
    getNextSortOrder(
      [
        { date: '2026-12-24', sortOrder: 0 },
        { date: '2026-12-24', sortOrder: 3 },
        { date: '2026-12-25', sortOrder: 9 },
      ],
      '2026-12-24'
    ),
    4
  );

  const tied = [
    { id: 'a', sortOrder: 0 },
    { id: 'b', sortOrder: 0 },
    { id: 'c', sortOrder: 0 },
  ];
  assert.deepEqual(computeUntimedReorderUpdates(tied, 'b', 'up'), [
    { id: 'a', sortOrder: 1 },
    { id: 'c', sortOrder: 2 },
  ]);
  assert.deepEqual(computeUntimedReorderUpdates(tied, 'a', 'up'), []);

  const chunks = chunkBatchItems([1, 2, 3, 4, 5], 2);
  assert.deepEqual(chunks, [[1, 2], [3, 4], [5]]);
});

test('firestore.rules secures sharedDreams/{dreamId}/activities subcollection properly', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  assert.match(rules, /match \/activities\/\{activityId\}/);
  assert.match(rules, /parentDreamExists\(dreamId\)/);
  assert.match(rules, /parentDreamCoupleId\(dreamId\)/);
  assert.match(rules, /incoming\(\)\.createdBy == request\.auth\.uid/);
  assert.match(rules, /incoming\(\)\.coupleId == parentDreamCoupleId\(dreamId\)/);
  assert.match(rules, /incoming\(\)\.createdBy == existing\(\)\.createdBy/);
  assert.match(rules, /incoming\(\)\.coupleId == existing\(\)\.coupleId/);
  assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
});

test('deleteSharedDream cleans up activities subcollection in writeBatch chunks', () => {
  const servicePath = path.resolve(process.cwd(), 'src/lib/firestoreService.ts');
  const source = fs.readFileSync(servicePath, 'utf8');
  const fnMatch = source.match(
    /export async function deleteSharedDream[\s\S]*?\/\/ ---------------------------------------------------------------------------\n\/\/ Love Notes/
  );
  assert.ok(fnMatch, 'Expected deleteSharedDream block');
  assert.match(fnMatch[0], /activities/);
  assert.match(fnMatch[0], /writeBatch/);
  assert.match(fnMatch[0], /chunkBatchItems/);
});
