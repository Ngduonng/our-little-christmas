const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const RESET_RESEND_COOLDOWN_SECONDS = 60;

export function validateResetEmail(rawEmail: string): string | null {
  const trimmed = rawEmail.trim();
  if (!trimmed) {
    return 'Please enter your email address.';
  }
  if (trimmed.length > 160 || !EMAIL_PATTERN.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export interface PasswordResetErrorResult {
  /**
   * When true, the UI should show the standard neutral confirmation screen
   * instead of an error message (prevents email-address enumeration).
   */
  treatAsNeutralSuccess: boolean;
  message: string;
}

/**
 * Classifies Firebase Auth `sendPasswordResetEmail` errors into safe, user-friendly outcomes.
 * `auth/user-not-found` is intentionally treated as a neutral success to avoid revealing
 * whether a specific email address is registered.
 */
export function classifyPasswordResetError(error: unknown): PasswordResetErrorResult {
  const raw =
    error && typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : error instanceof Error
        ? error.message
        : String(error ?? '');

  const lower = raw.toLowerCase();

  if (lower.includes('auth/user-not-found')) {
    return {
      treatAsNeutralSuccess: true,
      message: '',
    };
  }

  if (lower.includes('auth/invalid-email')) {
    return {
      treatAsNeutralSuccess: false,
      message: 'Please enter a valid email address.',
    };
  }

  if (lower.includes('auth/too-many-requests')) {
    return {
      treatAsNeutralSuccess: false,
      message: 'Too many reset requests. Please wait a few minutes and try again.',
    };
  }

  if (lower.includes('auth/network-request-failed') || lower.includes('network')) {
    return {
      treatAsNeutralSuccess: false,
      message: 'Unable to connect right now. Please check your internet connection and try again.',
    };
  }

  if (lower.includes('auth/configuration-not-found') || lower.includes('auth/operation-not-allowed')) {
    return {
      treatAsNeutralSuccess: false,
      message: 'Password reset is not enabled yet in Firebase Authentication settings.',
    };
  }

  return {
    treatAsNeutralSuccess: false,
    message: 'Could not send the password reset email right now. Please try again.',
  };
}

/**
 * Computes remaining whole seconds before a user can request another reset email.
 */
export function computeCooldownRemaining(
  sentAtMs: number | null,
  nowMs: number = Date.now(),
  cooldownSeconds: number = RESET_RESEND_COOLDOWN_SECONDS
): number {
  if (sentAtMs === null || !Number.isFinite(sentAtMs)) return 0;
  const elapsedSec = Math.floor((nowMs - sentAtMs) / 1000);
  if (elapsedSec < 0) return cooldownSeconds;
  return Math.max(0, cooldownSeconds - elapsedSec);
}
