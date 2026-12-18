import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { APP_ASSETS } from '../constants/assets';
import { getFriendlyErrorMessage, requireFirebase } from '../lib/firebase';
import { ResilientImage } from './ResilientImage';
import { SnowfallOverlay } from './SnowfallOverlay';
import { useToast } from './ToastProvider';

export const AuthScreen: React.FC = () => {
  const { showToast } = useToast();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { auth } = requireFirebase();
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
        showToast('Welcome back to your Christmas wishbook.');
      } else {
        await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        showToast('Account created. Let us set up your wishbook profile.');
      }
    } catch (err) {
      const friendly = getFriendlyErrorMessage(err);
      setError(friendly);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-[#F8F0DF] px-4 py-10 sm:px-6">
      <SnowfallOverlay />

      <div className="relative z-20 grid w-full max-w-5xl items-stretch overflow-hidden rounded-3xl border border-[#173D32]/12 bg-[#FCF8EF] shadow-xl lg:grid-cols-12">
        {/* Left editorial winter illustration */}
        <div className="relative hidden overflow-hidden bg-[#173D32] lg:col-span-5 lg:block">
          <ResilientImage
            src={APP_ASSETS.authWinterCottage}
            alt="Warm winter cottage windowsill with linen wishbook and cocoa"
            fallbackKind="letter"
            fallbackTitle="Our Little Christmas Wishbook"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#102B23]/90 via-[#102B23]/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-8 text-[#F8F0DF]">
            <p className="text-xs tracking-[0.18em] text-[#D5B56E] uppercase">
              Made for two hearts ♡
            </p>
            <h2 className="font-serif-editorial mt-2 text-3xl font-semibold leading-tight">
              Two hearts, one little book of wishes.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#F8F0DF]/80">
              Share holiday wishlists, secretly prepare gifts, seal Christmas morning letters, and
              collect winter memories together.
            </p>
          </div>
        </div>

        {/* Right auth form */}
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-7">
          <div className="mx-auto w-full max-w-md">
            <p className="text-xs font-medium tracking-[0.16em] text-[#8B2838] uppercase">
              Private Couple Scrapbook
            </p>
            <h1 className="font-serif-editorial text-balance mt-1.5 text-4xl font-semibold text-[#173D32]">
              Our Little Christmas Wishbook
            </h1>
            <p className="mt-2 text-sm text-[#49635A]">
              {mode === 'login'
                ? 'Sign in to open your shared winter scrapbook.'
                : 'Create your private account to begin your couple wishbook.'}
            </p>

            {/* Mode Switcher */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-[#173D32]/8 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`min-h-[44px] rounded-lg text-sm font-medium transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-[#173D32] shadow-xs'
                    : 'text-[#49635A] hover:text-[#173D32]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`min-h-[44px] rounded-lg text-sm font-medium transition-colors ${
                  mode === 'register'
                    ? 'bg-white text-[#173D32] shadow-xs'
                    : 'text-[#49635A] hover:text-[#173D32]'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold tracking-wide text-[#173D32]"
                >
                  Email Address
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#49635A]" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white py-2.5 pr-4 pl-10 text-sm text-[#173D32] placeholder:text-[#49635A]/55 focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold tracking-wide text-[#173D32]"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#49635A]" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white py-2.5 pr-12 pl-10 text-sm text-[#173D32] placeholder:text-[#49635A]/55 focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-0.5 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#49635A] hover:text-[#173D32]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' ? (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-xs font-semibold tracking-wide text-[#173D32]"
                  >
                    Confirm Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#49635A]" />
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white py-2.5 pr-4 pl-10 text-sm text-[#173D32] placeholder:text-[#49635A]/55 focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
                    />
                  </div>
                </div>
              ) : null}

              {error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#8B2838]/25 bg-[#8B2838]/8 px-4 py-3 text-sm text-[#8B2838]"
                >
                  {error}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#173D32] px-5 py-3 text-sm font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {mode === 'login' ? 'Opening Wishbook...' : 'Creating Account...'}
                  </>
                ) : mode === 'login' ? (
                  'Open Our Wishbook'
                ) : (
                  'Create My Account'
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
