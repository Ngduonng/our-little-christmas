export const REQUIRED_FIREBASE_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

export type FirebaseEnvKey = (typeof REQUIRED_FIREBASE_ENV_KEYS)[number];

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface FirebaseEnvStatus {
  isConfigured: boolean;
  missingKeys: FirebaseEnvKey[];
  presentKeys: FirebaseEnvKey[];
  config: FirebaseWebConfig | null;
}

const PLACEHOLDER_PREFIXES = ['your-', 'MY_', 'REPLACE_'];

function isPopulatedEnvValue(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return !PLACEHOLDER_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
}

export function inspectFirebaseEnv(
  env: Record<string, string | boolean | undefined>
): FirebaseEnvStatus {
  const missingKeys: FirebaseEnvKey[] = [];
  const presentKeys: FirebaseEnvKey[] = [];

  for (const key of REQUIRED_FIREBASE_ENV_KEYS) {
    if (isPopulatedEnvValue(env[key])) {
      presentKeys.push(key);
    } else {
      missingKeys.push(key);
    }
  }

  if (missingKeys.length > 0) {
    return {
      isConfigured: false,
      missingKeys,
      presentKeys,
      config: null,
    };
  }

  return {
    isConfigured: true,
    missingKeys: [],
    presentKeys,
    config: {
      apiKey: String(env.VITE_FIREBASE_API_KEY).trim(),
      authDomain: String(env.VITE_FIREBASE_AUTH_DOMAIN).trim(),
      projectId: String(env.VITE_FIREBASE_PROJECT_ID).trim(),
      storageBucket: String(env.VITE_FIREBASE_STORAGE_BUCKET).trim(),
      messagingSenderId: String(env.VITE_FIREBASE_MESSAGING_SENDER_ID).trim(),
      appId: String(env.VITE_FIREBASE_APP_ID).trim(),
    },
  };
}
