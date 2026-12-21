import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPasswordResetError,
  computeCooldownRemaining,
  RESET_RESEND_COOLDOWN_SECONDS,
  validateResetEmail,
} from './passwordReset';

test('validateResetEmail accepts valid emails and rejects empty or malformed input', () => {
  assert.equal(validateResetEmail('dn7898471@gmail.com'), null);
  assert.equal(validateResetEmail('  partner+xmas@example.co.uk  '), null);
  assert.equal(validateResetEmail(''), 'Please enter your email address.');
  assert.equal(validateResetEmail('   '), 'Please enter your email address.');
  assert.equal(validateResetEmail('not-an-email'), 'Please enter a valid email address.');
  assert.equal(validateResetEmail('missing@domain'), 'Please enter a valid email address.');
});

test('classifyPasswordResetError prevents email enumeration and handles Firebase Auth errors cleanly', () => {
  const userNotFound = classifyPasswordResetError({ code: 'auth/user-not-found' });
  assert.equal(userNotFound.treatAsNeutralSuccess, true);

  const userNotFoundMsg = classifyPasswordResetError(new Error('Firebase: Error (auth/user-not-found).'));
  assert.equal(userNotFoundMsg.treatAsNeutralSuccess, true);

  const invalidEmail = classifyPasswordResetError({ code: 'auth/invalid-email' });
  assert.equal(invalidEmail.treatAsNeutralSuccess, false);
  assert.match(invalidEmail.message, /valid email/i);

  const tooMany = classifyPasswordResetError({ code: 'auth/too-many-requests' });
  assert.equal(tooMany.treatAsNeutralSuccess, false);
  assert.match(tooMany.message, /too many/i);

  const network = classifyPasswordResetError({ code: 'auth/network-request-failed' });
  assert.equal(network.treatAsNeutralSuccess, false);
  assert.match(network.message, /connect/i);

  const unknown = classifyPasswordResetError(new Error('Something unexpected'));
  assert.equal(unknown.treatAsNeutralSuccess, false);
  assert.ok(unknown.message.length > 0);
});

test('computeCooldownRemaining counts down cleanly and clamps at zero', () => {
  const start = 1_700_000_000_000;
  assert.equal(computeCooldownRemaining(null, start), 0);
  assert.equal(computeCooldownRemaining(start, start), RESET_RESEND_COOLDOWN_SECONDS);
  assert.equal(computeCooldownRemaining(start, start + 15_500), RESET_RESEND_COOLDOWN_SECONDS - 15);
  assert.equal(computeCooldownRemaining(start, start + 60_000), 0);
  assert.equal(computeCooldownRemaining(start, start + 120_000), 0);
});
