import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { APP_ASSETS } from '../constants/assets';
import {
  REQUIRED_FIREBASE_ENV_KEYS,
  type FirebaseEnvStatus,
} from '../utils/firebaseConfigCheck';
import { FairyLightsGarland } from './FairyLightsGarland';
import { ResilientImage } from './ResilientImage';
import { SnowfallOverlay } from './SnowfallOverlay';

interface FirebaseSetupScreenProps {
  status: FirebaseEnvStatus;
}

const ENV_TEMPLATE = `VITE_FIREBASE_API_KEY="your-firebase-api-key"
VITE_FIREBASE_AUTH_DOMAIN="your-project-id.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="your-project-id"
VITE_FIREBASE_STORAGE_BUCKET="your-project-id.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="your-messaging-sender-id"
VITE_FIREBASE_APP_ID="your-firebase-web-app-id"`;

export const FirebaseSetupScreen: React.FC<FirebaseSetupScreenProps> = ({ status }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(ENV_TEMPLATE);
      } else {
        const area = document.createElement('textarea');
        area.value = ENV_TEMPLATE;
        area.setAttribute('readonly', 'true');
        area.style.position = 'absolute';
        area.style.left = '-9999px';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      const area = document.createElement('textarea');
      area.value = ENV_TEMPLATE;
      area.setAttribute('readonly', 'true');
      area.style.position = 'absolute';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F8F0DF] text-[#173D32]">
      <SnowfallOverlay />
      <FairyLightsGarland className="pointer-events-none absolute inset-x-0 top-0 z-20" />

      <div className="relative z-20 mx-auto max-w-6xl px-4 pt-9 pb-6 sm:px-6 lg:px-8 lg:pt-10 lg:pb-6">
        <header className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#173D32]/12 pb-3">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#8B2838]">
              Firebase Setup Required
            </p>
            <h1 className="font-serif-editorial mt-0.5 text-3xl font-semibold tracking-tight text-[#173D32] sm:text-4xl">
              Our Little Christmas Wishbook
            </h1>
          </div>
          <p className="font-serif-editorial text-lg italic text-[#49635A]">
            Two hearts, one little book of wishes.
          </p>
        </header>

        <main className="mt-5 grid items-stretch gap-6 lg:grid-cols-12">
          <section className="paper-card flex flex-col justify-between rounded-2xl p-5 sm:p-6 lg:col-span-7">
            <div>
              <div className="flex items-center gap-2.5 text-[#8B2838]">
                <KeyRound className="h-4 w-4 shrink-0" />
                <span className="text-xs font-semibold sm:text-sm">
                  Connect Your Private Cloud Firestore &amp; Authentication
                </span>
              </div>

              <h2 className="font-serif-editorial text-balance mt-2 text-3xl font-semibold leading-tight text-[#173D32] sm:text-[2.15rem]">
                Add your Firebase Web SDK keys to open the wishbook
              </h2>

              <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#49635A]">
                Every wishlist, secret gift plan, shared dream, time-locked love letter, and
                Polaroid memory persists directly to your private Cloud Firestore database — never
                mock data or temporary browser storage.
              </p>

              <div className="mt-5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <h3 className="text-xs font-semibold text-[#173D32] sm:text-sm">
                    Required Environment Variables ({status.presentKeys.length}/
                    {REQUIRED_FIREBASE_ENV_KEYS.length} configured)
                  </h3>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-4 py-2.5 text-xs font-medium text-[#F8F0DF] transition-colors hover:bg-[#102B23] whitespace-nowrap shrink-0"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#D5B56E]" />
                        Copied .env Template
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy .env Template
                      </>
                    )}
                  </button>
                </div>

                <ul
                  aria-label="Required Firebase environment variables"
                  className="mt-3 divide-y divide-[#173D32]/10 rounded-xl border border-[#173D32]/12 bg-white/85"
                >
                  {REQUIRED_FIREBASE_ENV_KEYS.map((key) => {
                    const isPresent = status.presentKeys.includes(key);
                    return (
                      <li
                        key={key}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4"
                      >
                        <code className="min-w-0 truncate font-mono text-[11px] text-[#173D32] sm:text-xs">
                          {key}
                        </code>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap shrink-0 sm:text-xs ${
                            isPresent ? 'text-[#173D32]' : 'text-[#8B2838]'
                          }`}
                        >
                          {isPresent ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Configured
                            </>
                          ) : (
                            <>
                              <XCircle className="h-3.5 w-3.5" />
                              Missing
                            </>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            <div className="mt-5 border-t border-[#173D32]/10 pt-4">
              <h3 className="font-serif-editorial text-xl font-semibold text-[#173D32]">
                Quick Firebase Setup Checklist
              </h3>
              <ol className="mt-2 space-y-2 text-xs leading-relaxed text-[#49635A] sm:text-sm">
                <li className="flex items-start gap-2.5">
                  <span className="font-serif-editorial mt-0.5 font-bold text-[#8B2838]">01.</span>
                  <span>
                    Create a Firebase project, register a Web App, and paste its six{' '}
                    <code className="rounded bg-[#173D32]/8 px-1.5 py-0.5 font-mono text-[11px] text-[#173D32]">
                      VITE_FIREBASE_*
                    </code>{' '}
                    values into your environment (see <code className="font-mono text-[11px]">.env.example</code>).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-serif-editorial mt-0.5 font-bold text-[#8B2838]">02.</span>
                  <span>
                    In Firebase Console, enable <strong>Authentication → Email/Password</strong> and
                    create a <strong>Cloud Firestore</strong> database.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-serif-editorial mt-0.5 font-bold text-[#8B2838]">03.</span>
                  <span>
                    Deploy the included <code className="font-mono text-[11px]">firestore.rules</code>{' '}
                    and <code className="font-mono text-[11px]">firestore.indexes.json</code> files from
                    the project root, then reload this page.
                  </span>
                </li>
              </ol>
            </div>
          </section>

          <aside className="flex flex-col lg:col-span-5">
            <div className="fairy-glow relative flex-1 overflow-hidden rounded-2xl bg-[#173D32]">
              <ResilientImage
                src={APP_ASSETS.authWinterCottage}
                alt="Cozy winter cottage windowsill with linen journal and two mugs of cocoa"
                fallbackKind="letter"
                fallbackTitle="Our Little Christmas Wishbook"
                className="h-full min-h-[280px] max-h-[650px] w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#102B23]/94 via-[#102B23]/65 to-transparent p-6 text-[#F8F0DF]">
                <p className="font-serif-editorial text-2xl font-medium leading-snug">
                  Private by design — down to the database layer.
                </p>
                <div className="mt-3 flex flex-col gap-2 text-xs text-[#F8F0DF]/90">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#D5B56E]" />
                    <span>Strict 2-partner couple spaces with atomic one-time invites</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 shrink-0 text-[#D5B56E]" />
                    <span>Secret gifts &amp; Christmas time-locked letters enforced in Firestore rules</span>
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </main>
      </div>
    </div>
  );
};
