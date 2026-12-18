import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import {
  OperationType,
  type FirestoreErrorInfo,
} from '../types/models';
import { inspectFirebaseEnv } from '../utils/firebaseConfigCheck';

const rawEnv = import.meta.env as Record<string, string | boolean | undefined>;

export const firebaseEnvStatus = inspectFirebaseEnv(rawEnv);

const configuredDatabaseId =
  typeof rawEnv.VITE_FIREBASE_DATABASE_ID === 'string' &&
  rawEnv.VITE_FIREBASE_DATABASE_ID.trim().length > 0 &&
  !rawEnv.VITE_FIREBASE_DATABASE_ID.trim().startsWith('your-')
    ? rawEnv.VITE_FIREBASE_DATABASE_ID.trim()
    : undefined;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;

if (firebaseEnvStatus.isConfigured && firebaseEnvStatus.config) {
  appInstance =
    getApps().length > 0 ? getApps()[0] : initializeApp(firebaseEnvStatus.config);
  authInstance = getAuth(appInstance);
  storageInstance = getStorage(appInstance);
  try {
    dbInstance = configuredDatabaseId
      ? initializeFirestore(
          appInstance,
          { experimentalAutoDetectLongPolling: true },
          configuredDatabaseId
        )
      : initializeFirestore(appInstance, {
          experimentalAutoDetectLongPolling: true,
        });
  } catch {
    dbInstance = configuredDatabaseId
      ? getFirestore(appInstance, configuredDatabaseId)
      : getFirestore(appInstance);
  }
}

export const firebaseApp = appInstance;
export const auth = authInstance;
export const db = dbInstance;
export const firebaseStorage = storageInstance;

export function requireFirebaseStorage(): FirebaseStorage {
  if (!storageInstance) {
    throw new Error('Firebase Storage is not configured. Check VITE_FIREBASE_STORAGE_BUCKET.');
  }
  return storageInstance;
}

export function requireFirebase(): { auth: Auth; db: Firestore } {
  if (!authInstance || !dbInstance) {
    throw new Error('Firebase is not configured. Please provide VITE_FIREBASE_* environment variables.');
  }
  return { auth: authInstance, db: dbInstance };
}

export async function testFirestoreConnection(): Promise<void> {
  if (!dbInstance) return;
  try {
    await getDocFromServer(doc(dbInstance, 'test', 'connection'));
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission denied on the service') || msg.includes('access_denied')) {
      console.warn(
        'Cloud Firestore service denied access. Create a Standard "(default)" Firestore database in Firebase Console (or set VITE_FIREBASE_DATABASE_ID) and verify Cloud Firestore API is enabled.'
      );
    } else if (msg.includes('the client is offline')) {
      console.warn(
        'Cloud Firestore could not reach the server. Verify your Firestore database exists in Firebase Console and your network allows firestore.googleapis.com.'
      );
    }
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = authInstance?.currentUser;
  const rawMessage = error instanceof Error ? error.message : String(error);

  const errInfo: FirestoreErrorInfo = {
    error: rawMessage,
    operationType,
    path,
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
  };

  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getFriendlyErrorMessage(error: unknown): string {
  const fallback = 'Something went wrong while connecting to your wishbook. Please try again.';
  if (!error) return fallback;

  const raw = error instanceof Error ? error.message : String(error);

  // Check if error is our structured JSON FirestoreErrorInfo
  let inner = raw;
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (typeof parsed.error === 'string') {
      inner = parsed.error;
    }
  } catch {
    // Plain error message
  }

  const lower = inner.toLowerCase();
  if (lower.includes('auth/configuration-not-found')) {
    return 'Firebase Authentication is not initialized yet. Open Firebase Console → Authentication → Get started, and enable Email/Password.';
  }
  if (lower.includes('auth/invalid-credential') || lower.includes('auth/wrong-password') || lower.includes('auth/user-not-found')) {
    return 'Incorrect email or password. Please double-check and try again.';
  }
  if (lower.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('auth/weak-password')) {
    return 'Please choose a password with at least 6 characters.';
  }
  if (lower.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (lower.includes('auth/too-many-requests')) {
    return 'Too many attempts. Please pause a moment and try again.';
  }
  if (lower.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not enabled yet in your Firebase Console Authentication settings.';
  }
  if (lower.includes('permission denied on the service') || lower.includes('access_denied')) {
    return 'Cloud Firestore is not enabled or accessible on this Firebase project yet. Create a Standard "(default)" Firestore database in Firebase Console (and publish firestore.rules), or set VITE_FIREBASE_DATABASE_ID if using a named database.';
  }
  if (
    lower.includes('permission-denied') ||
    lower.includes('permission denied') ||
    lower.includes('missing or insufficient permissions')
  ) {
    return 'You do not have permission for this action. Please make sure your Firestore security rules from firestore.rules are published.';
  }
  if (lower.includes('failed-precondition') && lower.includes('index')) {
    return 'A Firestore composite index is required for this view. Deploy firestore.indexes.json to your Firebase project.';
  }
  if (lower.includes('unavailable') || lower.includes('network') || lower.includes('offline')) {
    return 'Unable to reach Cloud Firestore. Please check that your Firestore database is created in Firebase Console and try again.';
  }

  return inner.length > 0 && inner.length < 220 ? inner : fallback;
}
