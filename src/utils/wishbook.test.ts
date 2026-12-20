import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  canLeaveCoupleSpace,
  filterAndSortWishes,
  formatVnd,
  generateInviteCode,
  getChristmasCountdown,
  getNextChristmasUnlockDate,
  getUnlockCountdown,
  isLoveNoteLocked,
  isValidInviteCodeFormat,
  normalizeInviteCode,
  parseVndInput,
  summarizeSecretGifts,
  summarizeSharedDreams,
  validateDreamInput,
  validateLoveNoteInput,
  validateMemoryInput,
  validateProfileInput,
  validateSecretGiftInput,
  validateWishInput,
} from './wishbook';
import { inspectFirebaseEnv, REQUIRED_FIREBASE_ENV_KEYS } from './firebaseConfigCheck';

test('Christmas countdown handles before Dec 25, on Dec 25, and after Dec 25', () => {
  const before = getChristmasCountdown(new Date(2026, 11, 20, 12, 0, 0));
  assert.equal(before.isChristmasDay, false);
  assert.equal(before.targetYear, 2026);
  assert.equal(before.days, 4);
  assert.equal(before.hours, 12);

  const christmasDay = getChristmasCountdown(new Date(2026, 11, 25, 14, 30, 0));
  assert.equal(christmasDay.isChristmasDay, true);
  assert.equal(christmasDay.days, 0);
  assert.equal(christmasDay.hours, 0);

  const after = getChristmasCountdown(new Date(2026, 11, 26, 0, 0, 0));
  assert.equal(after.isChristmasDay, false);
  assert.equal(after.targetYear, 2027);
  assert.equal(after.days, 364);
});

test('VND formatter outputs thousand-separated currency with ₫', () => {
  assert.equal(formatVnd(0), '0 ₫');
  assert.equal(formatVnd(450000), '450.000 ₫');
  assert.equal(formatVnd(12500000), '12.500.000 ₫');
  assert.equal(formatVnd(-50), '0 ₫');
});

test('Invite code generator and normalizer enforce 10-char uppercase alphanumeric format', () => {
  const code = generateInviteCode(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
  assert.equal(code.length, 10);
  assert.equal(isValidInviteCodeFormat(code), true);

  assert.equal(normalizeInviteCode('  xmas-7k9p 2m '), 'XMAS7K9P2M');
  assert.equal(isValidInviteCodeFormat('XMAS7K9P2M'), true);
  assert.equal(isValidInviteCodeFormat('SHORT'), false);
});

test('Wish filtering and priority/newest sorting works deterministically', () => {
  const wishes = [
    {
      id: '1',
      name: 'Cashmere Scarf',
      description: 'Warm camel knit scarf',
      category: 'Fashion' as const,
      priority: 'Low' as const,
      createdAtMs: 1000,
    },
    {
      id: '2',
      name: 'Film Camera',
      description: '35mm vintage compact',
      category: 'Technology' as const,
      priority: 'High' as const,
      createdAtMs: 500,
    },
    {
      id: '3',
      name: 'Wool Coat',
      description: 'Forest green tailored coat',
      category: 'Fashion' as const,
      priority: 'High' as const,
      createdAtMs: 2000,
    },
  ];

  const byPriority = filterAndSortWishes(wishes, {
    search: '',
    category: 'All',
    sortBy: 'priority',
  });
  assert.deepEqual(
    byPriority.map((w) => w.id),
    ['3', '2', '1']
  );

  const fashionOnly = filterAndSortWishes(wishes, {
    search: 'coat',
    category: 'Fashion',
    sortBy: 'newest',
  });
  assert.deepEqual(
    fashionOnly.map((w) => w.id),
    ['3']
  );
});

test('Secret gifts summary calculates totals and filters by status', () => {
  const gifts = [
    { status: 'Planning' as const, plannedBudget: 500000 },
    { status: 'Ready' as const, plannedBudget: 1500000 },
    { status: 'Ready' as const, plannedBudget: 750000 },
  ];

  const { filtered, summary } = summarizeSecretGifts(gifts, 'Ready');
  assert.equal(filtered.length, 2);
  assert.equal(summary.totalPlannedBudget, 2750000);
  assert.equal(summary.filteredPlannedBudget, 2250000);
  assert.equal(summary.countsByStatus.Ready, 2);
  assert.equal(summary.countsByStatus.Planning, 1);
});

test('Love note time-lock enforces lock for recipient only until unlockAt', () => {
  const now = new Date(2026, 11, 20, 10, 0, 0).getTime();
  const christmas = new Date(2026, 11, 25, 0, 0, 0).getTime();

  assert.equal(isLoveNoteLocked(christmas, 'partnerB', 'partnerB', now), true);
  assert.equal(isLoveNoteLocked(christmas, 'partnerA', 'partnerB', now), false);
  assert.equal(isLoveNoteLocked(christmas, 'partnerB', 'partnerB', christmas), false);
  assert.equal(isLoveNoteLocked(null, 'partnerB', 'partnerB', now), false);

  const countdown = getUnlockCountdown(christmas, now);
  assert.equal(countdown.unlocked, false);
  assert.equal(countdown.days, 4);
  assert.equal(countdown.hours, 14);

  const nextXmas = getNextChristmasUnlockDate(new Date(2026, 11, 26, 9, 0, 0));
  assert.equal(nextXmas.getFullYear(), 2027);
  assert.equal(nextXmas.getMonth(), 11);
  assert.equal(nextXmas.getDate(), 25);
});

test('Form validators reject empty/invalid inputs and accept clean data', () => {
  assert.ok(validateProfileInput({ displayName: '', nickname: '', avatarUrl: 'ftp://bad', partnerLabel: 'Him' }).displayName);
  assert.deepEqual(
    validateProfileInput({ displayName: 'Minh Anh', nickname: 'Bông', avatarUrl: 'https://example.com/a.jpg', partnerLabel: 'Her' }),
    {}
  );

  assert.ok(validateWishInput({ name: '', description: '', imageUrl: 'not-a-url', productUrl: '', estimatedPrice: -10 }).name);
  assert.deepEqual(
    validateWishInput({ name: 'Matcha Whisk', description: 'Handcrafted', imageUrl: '', productUrl: 'https://shop.example.com', estimatedPrice: 350000 }),
    {}
  );

  assert.ok(validateSecretGiftInput({ giftName: '', imageUrl: '', productUrl: '', personalNote: '', plannedBudget: -1, expectedGiftDate: 'bad' }).giftName);
  assert.ok(validateDreamInput({ title: '', description: '', imageUrl: 'invalid', targetDate: '12/25/2026', status: 'Wishlist' }).title);
  assert.ok(validateLoveNoteInput({ title: '', content: '' }).content);
  assert.ok(validateMemoryInput({ imageUrl: '', caption: '', memoryDate: '' }).imageUrl);
  assert.deepEqual(
    validateMemoryInput({
      imageUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQ',
      caption: 'Hot cocoa by the tree',
      memoryDate: '2026-12-24',
    }),
    {}
  );
});

test('Firebase environment checker detects missing and placeholder keys cleanly', () => {
  const emptyCheck = inspectFirebaseEnv({});
  assert.equal(emptyCheck.isConfigured, false);
  assert.equal(emptyCheck.missingKeys.length, REQUIRED_FIREBASE_ENV_KEYS.length);

  const placeholderCheck = inspectFirebaseEnv({
    VITE_FIREBASE_API_KEY: 'your-firebase-api-key',
    VITE_FIREBASE_AUTH_DOMAIN: 'app.firebaseapp.com',
    VITE_FIREBASE_PROJECT_ID: 'proj-1',
    VITE_FIREBASE_STORAGE_BUCKET: 'proj-1.firebasestorage.app',
    VITE_FIREBASE_MESSAGING_SENDER_ID: '123456',
    VITE_FIREBASE_APP_ID: '1:123:web:abc',
  });
  assert.equal(placeholderCheck.isConfigured, false);
  assert.deepEqual(placeholderCheck.missingKeys, ['VITE_FIREBASE_API_KEY']);

  const validCheck = inspectFirebaseEnv({
    VITE_FIREBASE_API_KEY: 'AIzaSyTestKey123',
    VITE_FIREBASE_AUTH_DOMAIN: 'app.firebaseapp.com',
    VITE_FIREBASE_PROJECT_ID: 'proj-1',
    VITE_FIREBASE_STORAGE_BUCKET: 'proj-1.firebasestorage.app',
    VITE_FIREBASE_MESSAGING_SENDER_ID: '123456',
    VITE_FIREBASE_APP_ID: '1:123:web:abc',
  });
  assert.equal(validCheck.isConfigured, true);
  assert.equal(validCheck.config?.projectId, 'proj-1');
});

test('firestore.rules enforces default deny, no invite listing, private secretGifts, and time-locked loveNotes', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rules, /match \/invitations\/\{code\}[\s\S]*allow list: if false;/);
  assert.match(rules, /match \/secretGifts\/\{giftId\}[\s\S]*request\.auth\.uid == uid/);
  assert.match(rules, /getAfter\(\/databases\/\$\(database\)\/documents\/invitations\//);
  assert.match(rules, /request\.time < existing\(\)\.unlockAt/);
  assert.match(rules, /!existsAfter\(\/databases\/\$\(database\)\/documents\/couples\/\$\(existing\(\)\.coupleId\)\)/);
  assert.match(rules, /allow delete: if isSignedIn\(\)[\s\S]*existing\(\)\.memberIds\.size\(\) == 1[\s\S]*getAfter\(\/databases\/\$\(database\)\/documents\/users\/\$\(request\.auth\.uid\)\)\.data\.coupleId == null/);
});

test('canLeaveCoupleSpace allows leaving only for the sole member of a 1-person space', () => {
  assert.equal(canLeaveCoupleSpace(['uid-a'], 'uid-a'), true);
  assert.equal(canLeaveCoupleSpace(['uid-a'], 'uid-b'), false);
  assert.equal(canLeaveCoupleSpace(['uid-a', 'uid-b'], 'uid-a'), false);
  assert.equal(canLeaveCoupleSpace([], 'uid-a'), false);
  assert.equal(canLeaveCoupleSpace(['uid-a'], ''), false);
});

test('joinCoupleWithCode does not read coupleRef before joining (respects member-only couples allow get)', () => {
  const servicePath = path.resolve(process.cwd(), 'src/lib/firestoreService.ts');
  const source = fs.readFileSync(servicePath, 'utf8');
  const joinBlockMatch = source.match(
    /export async function joinCoupleWithCode[\s\S]*?export async function leaveSoloCoupleSpace/
  );
  assert.ok(joinBlockMatch, 'Expected joinCoupleWithCode block to exist');
  const joinBlock = joinBlockMatch[0].replace(/\/\/.*$/gm, '');
  assert.equal(joinBlock.includes('tx.get(coupleRef)'), false);
  assert.match(joinBlock, /memberIds:\s*\[\s*invite\.createdBy\s*,\s*uid\s*\]/);
});

test('parseVndInput handles plain digits, formatted VND strings, empty strings, and invalid inputs', () => {
  assert.equal(parseVndInput(''), 0);
  assert.equal(parseVndInput('   '), 0);
  assert.equal(parseVndInput('2500000'), 2500000);
  assert.equal(parseVndInput('2.500.000'), 2500000);
  assert.equal(parseVndInput('1,200,000 ₫'), 1200000);
  assert.equal(parseVndInput(850000), 850000);
  assert.equal(Number.isNaN(parseVndInput('-50000')), true);
  assert.equal(Number.isNaN(parseVndInput('abc')), true);
});

test('summarizeSharedDreams tracks Planned and Completed shared spending while excluding Wishlist', () => {
  const dreams = [
    { id: '1', status: 'Wishlist' as const, cost: 900000 },
    { id: '2', status: 'Planned' as const, cost: 2500000 },
    { id: '3', status: 'Planned' as const, cost: 0 },
    { id: '4', status: 'Planned' as const, cost: 1500000 },
    { id: '5', status: 'Completed' as const, cost: 3200000 },
  ];

  const { filtered, summary } = summarizeSharedDreams(dreams, 'Planned');
  assert.equal(filtered.length, 3);
  assert.equal(summary.totalCount, 5);
  assert.deepEqual(summary.countsByStatus, { Wishlist: 1, Planned: 3, Completed: 1 });
  assert.equal(summary.plannedSpent, 4000000);
  assert.equal(summary.completedSpent, 3200000);
  assert.equal(summary.totalTogetherSpent, 7200000);
  assert.equal(summary.plannedWithCostCount, 2);
  assert.equal(summary.completedWithCostCount, 1);
});

test('validateDreamInput validates optional VND cost and firestore.rules allows sharedDreams cost updates', () => {
  assert.deepEqual(
    validateDreamInput({
      title: 'Winter Cabin in Da Lat',
      description: '',
      imageUrl: '',
      targetDate: '2026-12-24',
      status: 'Planned',
      cost: '2.500.000',
    }),
    {}
  );
  assert.ok(
    validateDreamInput({
      title: 'Winter Cabin in Da Lat',
      description: '',
      imageUrl: '',
      targetDate: '',
      status: 'Planned',
      cost: '-1000',
    }).cost
  );
  assert.ok(
    validateDreamInput({
      title: 'Winter Cabin in Da Lat',
      description: '',
      imageUrl: '',
      targetDate: '',
      status: 'Planned',
      cost: 'not-a-price',
    }).cost
  );

  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /function isValidSharedDream[\s\S]*'cost'/);
  assert.match(rules, /match \/sharedDreams\/\{dreamId\}[\s\S]*affectedKeys\(\)\.hasOnly\([\s\S]*'cost'/);
});
