import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  aggregateSharedDreamExpenses,
  computeDreamTotalCost,
  filterDreamExpenses,
  formatSettlementLabel,
  normalizeDreamExpenses,
  summarizeDreamExpenses,
  validateDreamExpenseInput,
} from './dreamExpenses';
import { formatVnd } from './wishbook';

test('normalizeDreamExpenses safely parses valid rows and discards malformed entries', () => {
  assert.deepEqual(normalizeDreamExpenses(null), []);
  assert.deepEqual(normalizeDreamExpenses('bad'), []);

  const parsed = normalizeDreamExpenses([
    {
      id: 'exp_1',
      title: '  Hotel deposit  ',
      amount: 1200000.4,
      paidBy: 'Him',
      forWhom: 'Both',
      date: '2026-12-20',
      note: ' Da Lat pine cabin ',
      createdAtMs: 1000,
    },
    { id: '', title: 'Missing id', amount: 5000 },
    { id: 'exp_2', title: 'Flowers', amount: -200, paidBy: 'Her', forWhom: 'Invalid' },
  ]);

  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, 'Hotel deposit');
  assert.equal(parsed[0].amount, 1200000);
  assert.equal(parsed[0].note, 'Da Lat pine cabin');
  assert.equal(parsed[1].amount, 0);
  assert.equal(parsed[1].paidBy, 'Her');
  assert.equal(parsed[1].forWhom, 'Both');
});

test('computeDreamTotalCost sums itemized expenses and falls back to legacy cost only when empty', () => {
  assert.equal(computeDreamTotalCost({ cost: 2500000, expenses: [] }), 2500000);
  assert.equal(
    computeDreamTotalCost({
      cost: 2500000,
      expenses: [{ amount: 700000 }, { amount: 800000 }],
    }),
    1500000
  );
  assert.equal(computeDreamTotalCost({ cost: 0 }), 0);
});

test('summarizeDreamExpenses accurately splits Him/Her/Both and calculates net balance', () => {
  const summary = summarizeDreamExpenses([
    // Shared dinner paid by Him (500k each) -> Her owes Him 500k
    { amount: 1000000, paidBy: 'Him', forWhom: 'Both' },
    // Gift purely for Her paid by Him -> Her owes Him +600k (total +1.100k)
    { amount: 600000, paidBy: 'Him', forWhom: 'Her' },
    // Jacket purely for Him paid by Her -> Him owes Her 400k (net +700k)
    { amount: 400000, paidBy: 'Her', forWhom: 'Him' },
    // Personal coffee paid by Her for herself -> net delta 0
    { amount: 100000, paidBy: 'Her', forWhom: 'Her' },
  ]);

  assert.equal(summary.total, 2100000);
  assert.equal(summary.itemCount, 4);
  assert.equal(summary.paidByHim, 1600000);
  assert.equal(summary.paidByHer, 500000);
  assert.equal(summary.forHim, 400000);
  assert.equal(summary.forHer, 700000);
  assert.equal(summary.forBoth, 1000000);
  assert.equal(summary.himShare, 900000);
  assert.equal(summary.herShare, 1200000);
  assert.equal(summary.himNetBalance, 700000);
  assert.equal(summary.himPaidRatio + summary.herPaidRatio, 100);

  assert.equal(
    formatSettlementLabel(summary.himNetBalance, 'Minh', 'Linh', formatVnd),
    'Linh owes Minh 700.000 ₫'
  );
  assert.equal(
    formatSettlementLabel(-250000, 'Minh', 'Linh', formatVnd),
    'Minh owes Linh 250.000 ₫'
  );
  assert.equal(
    formatSettlementLabel(0, 'Minh', 'Linh', formatVnd),
    'All settled — both even'
  );
});

test('aggregateSharedDreamExpenses includes Planned & Completed only and handles filtering', () => {
  const dreams = [
    {
      id: 'd-wish',
      title: 'Hokkaido Trip',
      status: 'Wishlist' as const,
      cost: 9000000,
      expenses: [
        {
          id: 'w1',
          title: 'Flight',
          amount: 9000000,
          paidBy: 'Him' as const,
          forWhom: 'Both' as const,
          date: '2027-01-01',
          note: '',
          createdAtMs: 1,
        },
      ],
    },
    {
      id: 'd-plan',
      title: 'Da Lat Cabin',
      status: 'Planned' as const,
      cost: 0,
      expenses: [
        {
          id: 'p1',
          title: 'Homestay',
          amount: 1500000,
          paidBy: 'Him' as const,
          forWhom: 'Both' as const,
          date: '2026-12-20',
          note: 'Deposit',
          createdAtMs: 10,
        },
        {
          id: 'p2',
          title: 'Warm Scarf for Her',
          amount: 500000,
          paidBy: 'Him' as const,
          forWhom: 'Her' as const,
          date: '2026-12-21',
          note: '',
          createdAtMs: 20,
        },
      ],
    },
    {
      id: 'd-done',
      title: 'Pottery Date',
      status: 'Completed' as const,
      cost: 800000,
      expenses: [],
    },
  ];

  const agg = aggregateSharedDreamExpenses(dreams);
  assert.equal(agg.entries.length, 2);
  assert.equal(agg.plannedTotal, 2000000);
  assert.equal(agg.completedTotal, 800000);
  assert.equal(agg.grandTotal, 2800000);
  assert.equal(agg.legacyUnitemizedTotal, 800000);
  assert.equal(agg.entries[0].id, 'p2'); // newest date first

  const herOnly = filterDreamExpenses(agg.entries, { forWhom: 'Her' });
  assert.equal(herOnly.length, 1);
  assert.equal(herOnly[0].title, 'Warm Scarf for Her');

  const searched = filterDreamExpenses(agg.entries, { search: 'deposit' });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].id, 'p1');
});

test('validateDreamExpenseInput rejects bad inputs and accepts formatted VND; rules allow expenses list', () => {
  assert.deepEqual(
    validateDreamExpenseInput({
      title: 'Train tickets',
      amount: '1.250.000',
      paidBy: 'Her',
      forWhom: 'Both',
      date: '2026-12-24',
      note: 'Round trip',
    }),
    {}
  );

  const bad = validateDreamExpenseInput({
    title: '',
    amount: '-500',
    paidBy: 'Him',
    forWhom: 'Both',
    date: '24/12/2026',
    note: 'x'.repeat(250),
  });
  assert.ok(bad.title);
  assert.ok(bad.amount);
  assert.ok(bad.date);
  assert.ok(bad.note);

  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.match(rules, /function isValidSharedDream[\s\S]*'expenses'/);
  assert.match(rules, /data\.expenses is list && data\.expenses\.size\(\) <= 100/);
  assert.match(rules, /match \/sharedDreams\/\{dreamId\}[\s\S]*'expenses'/);
});
