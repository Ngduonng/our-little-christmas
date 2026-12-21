import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  OperationType,
  type ActivityCategory,
  type ActivityLocation,
  type ActivityStatus,
  type Couple,
  type DreamExpense,
  type DreamStatus,
  type Invitation,
  type LoveNote,
  type LoveNoteEnvelope,
  type Memory,
  type PartnerLabel,
  type Priority,
  type SecretGift,
  type SecretGiftStatus,
  type SharedDream,
  type SharedDreamActivity,
  type UserProfile,
  type Wish,
  type WishCategory,
  type WishSnapshot,
} from '../types/models';
import { computeDreamTotalCost, normalizeDreamExpenses } from '../utils/dreamExpenses';
import {
  chunkBatchItems,
  compareActivities,
  DEFAULT_ACTIVITY_CURRENCY,
  derivePrimaryLocation,
  normalizeActivityLocations,
} from '../utils/dreamItinerary';
import {
  DEFAULT_REMINDER_DAYS_BEFORE,
  normalizeReminderDays,
} from '../utils/dreamReminders';
import { generateInviteCode, normalizeInviteCode } from '../utils/wishbook';
import { handleFirestoreError, requireFirebase } from './firebase';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function getTimestampMillis(ts: Timestamp | null | undefined): number {
  if (!ts) return Number.MAX_SAFE_INTEGER;
  return typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
}

// ---------------------------------------------------------------------------
// User Profile
// ---------------------------------------------------------------------------

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const { db } = requireFirebase();
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      // Do not advance onboarding on an unconfirmed local write if Firestore has not acknowledged it
      if (snap.metadata.fromCache && snap.metadata.hasPendingWrites) {
        return;
      }
      const d = snap.data();
      onData({
        uid: snap.id,
        displayName: d.displayName ?? '',
        nickname: d.nickname ?? '',
        avatarUrl: d.avatarUrl ?? '',
        partnerLabel: d.partnerLabel === 'Her' ? 'Her' : 'Him',
        coupleId: d.coupleId ?? null,
        reminderEmail: typeof d.reminderEmail === 'string' ? d.reminderEmail : '',
        dreamRemindersEnabled:
          typeof d.dreamRemindersEnabled === 'boolean' ? d.dreamRemindersEnabled : false,
        createdAt: d.createdAt ?? null,
        updatedAt: d.updatedAt ?? null,
      });
    },
    (err) => {
      onError(err);
    }
  );
}

export async function createUserProfile(
  uid: string,
  input: {
    displayName: string;
    nickname: string;
    avatarUrl: string;
    partnerLabel: PartnerLabel;
  }
): Promise<void> {
  const { db } = requireFirebase();
  const path = `users/${uid}`;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const writePromise = setDoc(doc(db, 'users', uid), {
      displayName: input.displayName.trim(),
      nickname: input.nickname.trim(),
      avatarUrl: input.avatarUrl.trim(),
      partnerLabel: input.partnerLabel,
      coupleId: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(
          new Error(
            'Cloud Firestore did not acknowledge the write within 10 seconds. Please check your connection and Firestore security rules.'
          )
        );
      }, 10000);
    });
    await Promise.race([writePromise, timeoutPromise]);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

export async function updateUserProfile(
  uid: string,
  input: {
    displayName: string;
    nickname: string;
    avatarUrl: string;
    partnerLabel: PartnerLabel;
  }
): Promise<void> {
  const { db } = requireFirebase();
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: input.displayName.trim(),
      nickname: input.nickname.trim(),
      avatarUrl: input.avatarUrl.trim(),
      partnerLabel: input.partnerLabel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Couple Space & Invitations (Atomic Transactions)
// ---------------------------------------------------------------------------

export function subscribeCouple(
  coupleId: string,
  onData: (couple: Couple | null) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const { db } = requireFirebase();
  return onSnapshot(
    doc(db, 'couples', coupleId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        id: snap.id,
        memberIds: Array.isArray(d.memberIds) ? d.memberIds : [],
        createdBy: d.createdBy ?? '',
        lastUsedInviteCode: d.lastUsedInviteCode ?? null,
        activeInviteCode: d.activeInviteCode ?? null,
        reminderDaysBefore: Array.isArray(d.reminderDaysBefore)
          ? normalizeReminderDays(d.reminderDaysBefore)
          : [...DEFAULT_REMINDER_DAYS_BEFORE],
        createdAt: d.createdAt ?? null,
        updatedAt: d.updatedAt ?? null,
      });
    },
    (err) => {
      onError(err);
    }
  );
}

export async function updateDreamReminderSettings(input: {
  uid: string;
  coupleId: string;
  reminderEmail: string;
  dreamRemindersEnabled: boolean;
  reminderDaysBefore: number[];
}): Promise<void> {
  const { db } = requireFirebase();
  const normalizedDays = normalizeReminderDays(input.reminderDaysBefore);
  const cleanEmail = input.reminderEmail.trim().toLowerCase();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', input.uid), {
      reminderEmail: cleanEmail,
      dreamRemindersEnabled: input.dreamRemindersEnabled,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'couples', input.coupleId), {
      reminderDaysBefore: normalizedDays,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${input.uid}`);
  }
}

export async function getInvitation(code: string): Promise<Invitation | null> {
  const { db } = requireFirebase();
  const normalized = normalizeInviteCode(code);
  const path = `invitations/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'invitations', normalized));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      code: snap.id,
      coupleId: d.coupleId,
      createdBy: d.createdBy,
      expiresAt: d.expiresAt,
      used: Boolean(d.used),
      usedBy: d.usedBy ?? null,
      usedAt: d.usedAt ?? null,
      createdAt: d.createdAt ?? null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createCoupleSpace(uid: string): Promise<{ coupleId: string; inviteCode: string }> {
  const { db } = requireFirebase();
  const coupleRef = doc(collection(db, 'couples'));
  const inviteCode = generateInviteCode();
  const inviteRef = doc(db, 'invitations', inviteCode);
  const userRef = doc(db, 'users', uid);

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('Please finish saving your profile before creating a couple space.');
      }
      if (userSnap.data().coupleId) {
        throw new Error('You already belong to a couple space.');
      }

      const existingInvite = await tx.get(inviteRef);
      if (existingInvite.exists()) {
        throw new Error('Please try again to generate a fresh invitation code.');
      }

      tx.set(coupleRef, {
        memberIds: [uid],
        createdBy: uid,
        lastUsedInviteCode: null,
        activeInviteCode: inviteCode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        coupleId: coupleRef.id,
        updatedAt: serverTimestamp(),
      });

      tx.set(inviteRef, {
        coupleId: coupleRef.id,
        createdBy: uid,
        expiresAt: Timestamp.fromMillis(Date.now() + SEVEN_DAYS_MS),
        used: false,
        usedBy: null,
        usedAt: null,
        createdAt: serverTimestamp(),
      });
    });

    return { coupleId: coupleRef.id, inviteCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `couples/${coupleRef.id}`);
  }
}

export async function regenerateInviteCode(
  coupleId: string,
  uid: string,
  previousCode: string | null
): Promise<string> {
  const { db } = requireFirebase();
  const newCode = generateInviteCode();
  const coupleRef = doc(db, 'couples', coupleId);
  const newInviteRef = doc(db, 'invitations', newCode);

  try {
    const batch = writeBatch(db);
    if (previousCode) {
      batch.delete(doc(db, 'invitations', previousCode));
    }
    batch.set(newInviteRef, {
      coupleId,
      createdBy: uid,
      expiresAt: Timestamp.fromMillis(Date.now() + SEVEN_DAYS_MS),
      used: false,
      usedBy: null,
      usedAt: null,
      createdAt: serverTimestamp(),
    });
    batch.update(coupleRef, {
      activeInviteCode: newCode,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return newCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `invitations/${newCode}`);
  }
}

export async function revokeInviteCode(
  coupleId: string,
  activeCode: string
): Promise<void> {
  const { db } = requireFirebase();
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'invitations', activeCode));
    batch.update(doc(db, 'couples', coupleId), {
      activeInviteCode: null,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `invitations/${activeCode}`);
  }
}

export async function joinCoupleWithCode(uid: string, rawCode: string): Promise<string> {
  const { db } = requireFirebase();
  const code = normalizeInviteCode(rawCode);
  if (!/^[A-Z0-9]{10}$/.test(code)) {
    throw new Error('Invitation code must be exactly 10 letters and numbers.');
  }

  const inviteRef = doc(db, 'invitations', code);
  const userRef = doc(db, 'users', uid);

  try {
    const joinedCoupleId = await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('Please set up your profile before joining a space.');
      }
      if (userSnap.data().coupleId) {
        throw new Error('You already belong to a couple space.');
      }

      const inviteSnap = await tx.get(inviteRef);
      if (!inviteSnap.exists()) {
        throw new Error('Invitation code not found. Please check with your partner.');
      }
      const invite = inviteSnap.data();
      if (invite.used) {
        throw new Error('This invitation code has already been used.');
      }
      if (invite.expiresAt && invite.expiresAt.toMillis() <= Date.now()) {
        throw new Error('This invitation code has expired. Ask your partner to generate a new one.');
      }
      if (invite.createdBy === uid) {
        throw new Error('You cannot redeem your own invitation code.');
      }

      if (typeof invite.coupleId !== 'string' || !invite.coupleId || typeof invite.createdBy !== 'string' || !invite.createdBy) {
        throw new Error('This invitation code is invalid. Ask your partner to generate a new one.');
      }

      // Do NOT call tx.get(coupleRef) here: firestore.rules restricts couples/{coupleId} `allow get`
      // strictly to existing memberIds, so the joining partner is not allowed to read the couple doc
      // prior to committing the atomic join update. The rules on couples/{coupleId} `allow update`
      // atomically verify that existing().memberIds == [invite.createdBy] (size 1) and that the
      // invite and user updates succeed together.
      const coupleRef = doc(db, 'couples', invite.coupleId);

      tx.update(inviteRef, {
        used: true,
        usedBy: uid,
        usedAt: serverTimestamp(),
      });

      tx.update(coupleRef, {
        memberIds: [invite.createdBy, uid],
        lastUsedInviteCode: code,
        activeInviteCode: null,
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        coupleId: coupleRef.id,
        updatedAt: serverTimestamp(),
      });

      return coupleRef.id;
    });

    return joinedCoupleId;
  } catch (error) {
    // Re-throw clear domain validation errors cleanly without wrapping as JSON permission error
    if (
      error instanceof Error &&
      !error.message.includes('permission') &&
      !error.message.includes('PERMISSION_DENIED') &&
      !error.message.includes('FirebaseError')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `invitations/${code}`);
  }
}

export async function leaveSoloCoupleSpace(uid: string, coupleId: string): Promise<void> {
  const { db } = requireFirebase();
  const userRef = doc(db, 'users', uid);
  const coupleRef = doc(db, 'couples', coupleId);

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found.');
      }
      if (userSnap.data().coupleId !== coupleId) {
        throw new Error('You are not currently linked to this couple space.');
      }

      const coupleSnap = await tx.get(coupleRef);
      if (!coupleSnap.exists()) {
        throw new Error('This couple space no longer exists.');
      }

      const coupleData = coupleSnap.data();
      const members: string[] = Array.isArray(coupleData.memberIds) ? coupleData.memberIds : [];
      if (members.length !== 1 || members[0] !== uid) {
        throw new Error(
          'Your partner has already joined this space, so you can no longer leave it.'
        );
      }

      const activeCode =
        typeof coupleData.activeInviteCode === 'string' && coupleData.activeInviteCode.length === 10
          ? coupleData.activeInviteCode
          : null;

      if (activeCode) {
        const inviteRef = doc(db, 'invitations', activeCode);
        const inviteSnap = await tx.get(inviteRef);
        if (inviteSnap.exists() && !inviteSnap.data().used && inviteSnap.data().createdBy === uid) {
          tx.delete(inviteRef);
        }
      }

      tx.delete(coupleRef);
      tx.update(userRef, {
        coupleId: null,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.includes('permission') &&
      !error.message.includes('PERMISSION_DENIED') &&
      !error.message.includes('FirebaseError')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `couples/${coupleId}`);
  }
}

// ---------------------------------------------------------------------------
// Wishes
// ---------------------------------------------------------------------------

export function subscribeWishes(
  coupleId: string,
  onData: (wishes: Wish[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const { db } = requireFirebase();
  const q = query(
    collection(db, 'wishes'),
    where('coupleId', '==', coupleId),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: Wish[] = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            coupleId: d.coupleId,
            ownerId: d.ownerId,
            name: d.name ?? '',
            description: d.description ?? '',
            imageUrl: d.imageUrl ?? '',
            productUrl: d.productUrl ?? '',
            estimatedPrice: typeof d.estimatedPrice === 'number' ? d.estimatedPrice : 0,
            category: (d.category as WishCategory) ?? 'Other',
            priority: (d.priority as Priority) ?? 'Medium',
            createdAt: d.createdAt ?? null,
            updatedAt: d.updatedAt ?? null,
          };
        })
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(items);
    },
    (err) => {
      onError(err);
    }
  );
}

export async function createWish(input: {
  coupleId: string;
  ownerId: string;
  name: string;
  description: string;
  imageUrl: string;
  productUrl: string;
  estimatedPrice: number;
  category: WishCategory;
  priority: Priority;
}): Promise<string> {
  const { db } = requireFirebase();
  try {
    const ref = await addDoc(collection(db, 'wishes'), {
      coupleId: input.coupleId,
      ownerId: input.ownerId,
      name: input.name.trim(),
      description: input.description.trim(),
      imageUrl: input.imageUrl.trim(),
      productUrl: input.productUrl.trim(),
      estimatedPrice: Math.max(0, Math.round(input.estimatedPrice)),
      category: input.category,
      priority: input.priority,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'wishes');
  }
}

export async function updateWish(
  wishId: string,
  input: {
    name: string;
    description: string;
    imageUrl: string;
    productUrl: string;
    estimatedPrice: number;
    category: WishCategory;
    priority: Priority;
  }
): Promise<void> {
  const { db } = requireFirebase();
  try {
    await updateDoc(doc(db, 'wishes', wishId), {
      name: input.name.trim(),
      description: input.description.trim(),
      imageUrl: input.imageUrl.trim(),
      productUrl: input.productUrl.trim(),
      estimatedPrice: Math.max(0, Math.round(input.estimatedPrice)),
      category: input.category,
      priority: input.priority,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `wishes/${wishId}`);
  }
}

export async function deleteWish(wishId: string): Promise<void> {
  const { db } = requireFirebase();
  try {
    await deleteDoc(doc(db, 'wishes', wishId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `wishes/${wishId}`);
  }
}

// ---------------------------------------------------------------------------
// Secret Gifts (Strictly private users/{uid}/secretGifts subcollection)
// ---------------------------------------------------------------------------

export function subscribeSecretGifts(
  uid: string,
  onData: (gifts: SecretGift[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const { db } = requireFirebase();
  const q = query(
    collection(db, 'users', uid, 'secretGifts'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: SecretGift[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        const snapData = d.wishSnapshot ?? {};
        return {
          id: docSnap.id,
          coupleId: d.coupleId ?? '',
          wishId: d.wishId ?? null,
          wishSnapshot: {
            name: snapData.name ?? '',
            imageUrl: snapData.imageUrl ?? '',
            estimatedPrice:
              typeof snapData.estimatedPrice === 'number' ? snapData.estimatedPrice : 0,
            productUrl: snapData.productUrl ?? '',
          },
          personalNote: d.personalNote ?? '',
          plannedBudget: typeof d.plannedBudget === 'number' ? d.plannedBudget : 0,
          status: (d.status as SecretGiftStatus) ?? 'Planning',
          expectedGiftDate: d.expectedGiftDate ?? '',
          createdAt: d.createdAt ?? null,
          updatedAt: d.updatedAt ?? null,
        };
      });
      onData(items);
    },
    (err) => {
      onError(err);
    }
  );
}

export async function createSecretGift(
  uid: string,
  input: {
    coupleId: string;
    wishId: string | null;
    wishSnapshot: WishSnapshot;
    personalNote: string;
    plannedBudget: number;
    status: SecretGiftStatus;
    expectedGiftDate: string;
  }
): Promise<string> {
  const { db } = requireFirebase();
  const path = `users/${uid}/secretGifts`;
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'secretGifts'), {
      coupleId: input.coupleId,
      wishId: input.wishId,
      wishSnapshot: {
        name: input.wishSnapshot.name.trim(),
        imageUrl: input.wishSnapshot.imageUrl.trim(),
        estimatedPrice: Math.max(0, Math.round(input.wishSnapshot.estimatedPrice)),
        productUrl: input.wishSnapshot.productUrl.trim(),
      },
      personalNote: input.personalNote.trim(),
      plannedBudget: Math.max(0, Math.round(input.plannedBudget)),
      status: input.status,
      expectedGiftDate: input.expectedGiftDate.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSecretGift(
  uid: string,
  giftId: string,
  input: {
    wishId: string | null;
    wishSnapshot: WishSnapshot;
    personalNote: string;
    plannedBudget: number;
    status: SecretGiftStatus;
    expectedGiftDate: string;
  }
): Promise<void> {
  const { db } = requireFirebase();
  const path = `users/${uid}/secretGifts/${giftId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'secretGifts', giftId), {
      wishId: input.wishId,
      wishSnapshot: {
        name: input.wishSnapshot.name.trim(),
        imageUrl: input.wishSnapshot.imageUrl.trim(),
        estimatedPrice: Math.max(0, Math.round(input.wishSnapshot.estimatedPrice)),
        productUrl: input.wishSnapshot.productUrl.trim(),
      },
      personalNote: input.personalNote.trim(),
      plannedBudget: Math.max(0, Math.round(input.plannedBudget)),
      status: input.status,
      expectedGiftDate: input.expectedGiftDate.trim(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSecretGift(uid: string, giftId: string): Promise<void> {
  const { db } = requireFirebase();
  const path = `users/${uid}/secretGifts/${giftId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'secretGifts', giftId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Shared Dreams
// ---------------------------------------------------------------------------

export function subscribeSharedDreams(
  coupleId: string,
  onData: (dreams: SharedDream[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const { db } = requireFirebase();
  const q = query(
    collection(db, 'sharedDreams'),
    where('coupleId', '==', coupleId),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: SharedDream[] = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const expenses = normalizeDreamExpenses(d.expenses);
          const rawCost =
            typeof d.cost === 'number' && Number.isFinite(d.cost) && d.cost >= 0 ? d.cost : 0;
          return {
            id: docSnap.id,
            coupleId: d.coupleId,
            createdBy: d.createdBy,
            title: d.title ?? '',
            description: d.description ?? '',
            imageUrl: d.imageUrl ?? '',
            targetDate: d.targetDate ?? '',
            priority: (d.priority as Priority) ?? 'Medium',
            status: (d.status as DreamStatus) ?? 'Wishlist',
            cost: computeDreamTotalCost({ cost: rawCost, expenses }),
            expenses,
            completedAt: d.completedAt ?? null,
            createdAt: d.createdAt ?? null,
            updatedAt: d.updatedAt ?? null,
          };
        })
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(items);
    },
    (err) => {
      onError(err);
    }
  );
}

export async function createSharedDream(input: {
  coupleId: string;
  createdBy: string;
  title: string;
  description: string;
  imageUrl: string;
  targetDate: string;
  priority: Priority;
  status: DreamStatus;
  cost?: number;
  expenses?: DreamExpense[];
}): Promise<string> {
  const { db } = requireFirebase();
  const expenses = normalizeDreamExpenses(input.expenses ?? []);
  const safeCost = computeDreamTotalCost({ cost: input.cost ?? 0, expenses });
  try {
    const payload: Record<string, unknown> = {
      coupleId: input.coupleId,
      createdBy: input.createdBy,
      title: input.title.trim(),
      description: input.description.trim(),
      imageUrl: input.imageUrl.trim(),
      targetDate: input.targetDate.trim(),
      priority: input.priority,
      status: input.status,
      completedAt: input.status === 'Completed' ? serverTimestamp() : null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeCost > 0 || input.status !== 'Wishlist') {
      payload.cost = safeCost;
    }
    if (expenses.length > 0) {
      payload.expenses = expenses;
    }
    const ref = await addDoc(collection(db, 'sharedDreams'), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'sharedDreams');
  }
}

export async function updateSharedDream(
  dreamId: string,
  previousStatus: DreamStatus,
  previousCompletedAt: Timestamp | null,
  input: {
    title: string;
    description: string;
    imageUrl: string;
    targetDate: string;
    priority: Priority;
    status: DreamStatus;
    cost?: number;
    expenses?: DreamExpense[];
  }
): Promise<void> {
  const { db } = requireFirebase();
  try {
    let completedAt: ReturnType<typeof serverTimestamp> | Timestamp | null = null;
    if (input.status === 'Completed') {
      completedAt =
        previousStatus === 'Completed' && previousCompletedAt
          ? previousCompletedAt
          : serverTimestamp();
    }

    const payload: Record<string, unknown> = {
      title: input.title.trim(),
      description: input.description.trim(),
      imageUrl: input.imageUrl.trim(),
      targetDate: input.targetDate.trim(),
      priority: input.priority,
      status: input.status,
      completedAt,
      updatedAt: serverTimestamp(),
    };

    if (input.expenses !== undefined) {
      const normalized = normalizeDreamExpenses(input.expenses);
      payload.expenses = normalized;
      payload.cost = computeDreamTotalCost({ cost: input.cost ?? 0, expenses: normalized });
    } else if (input.cost !== undefined) {
      payload.cost = Math.max(0, Math.round(input.cost));
    }

    await updateDoc(doc(db, 'sharedDreams', dreamId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sharedDreams/${dreamId}`);
  }
}

export async function updateSharedDreamCost(dreamId: string, cost: number): Promise<void> {
  const { db } = requireFirebase();
  try {
    await updateDoc(doc(db, 'sharedDreams', dreamId), {
      cost: Math.max(0, Math.round(cost)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sharedDreams/${dreamId}`);
  }
}

export async function updateSharedDreamExpenses(
  dreamId: string,
  expenses: DreamExpense[]
): Promise<void> {
  const { db } = requireFirebase();
  const normalized = normalizeDreamExpenses(expenses);
  const totalCost = computeDreamTotalCost({ cost: 0, expenses: normalized });
  try {
    await updateDoc(doc(db, 'sharedDreams', dreamId), {
      expenses: normalized,
      cost: totalCost,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sharedDreams/${dreamId}`);
  }
}

export async function deleteSharedDream(dreamId: string, coupleId?: string): Promise<void> {
  const { db } = requireFirebase();
  const dreamRef = doc(db, 'sharedDreams', dreamId);
  try {
    const activitiesCol = collection(db, 'sharedDreams', dreamId, 'activities');
    const activitiesQuery = coupleId
      ? query(activitiesCol, where('coupleId', '==', coupleId))
      : activitiesCol;
    const activitiesSnap = await getDocs(activitiesQuery);
    const activityRefs = activitiesSnap.docs.map((d) => d.ref);

    if (activityRefs.length === 0) {
      await deleteDoc(dreamRef);
      return;
    }

    const chunks = chunkBatchItems(activityRefs, 450);
    for (let i = 0; i < chunks.length; i += 1) {
      const batch = writeBatch(db);
      for (const ref of chunks[i]) {
        batch.delete(ref);
      }
      // Delete the parent dream inside the final batch so parentDreamExists(dreamId)
      // remains true for every activity deletion check in Firestore security rules.
      if (i === chunks.length - 1) {
        batch.delete(dreamRef);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sharedDreams/${dreamId}`);
  }
}

// ---------------------------------------------------------------------------
// Shared Dream Itinerary Activities (sharedDreams/{dreamId}/activities)
// ---------------------------------------------------------------------------

export function subscribeDreamActivities(
  dreamId: string,
  coupleId: string,
  onData: (activities: SharedDreamActivity[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const { db } = requireFirebase();
  const q = query(
    collection(db, 'sharedDreams', dreamId, 'activities'),
    where('coupleId', '==', coupleId),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: SharedDreamActivity[] = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const estimatedCost =
            typeof d.estimatedCost === 'number' &&
            Number.isFinite(d.estimatedCost) &&
            d.estimatedCost >= 0
              ? d.estimatedCost
              : 0;
          const sortOrder =
            typeof d.sortOrder === 'number' && Number.isFinite(d.sortOrder) && d.sortOrder >= 0
              ? d.sortOrder
              : 0;
          const locations = normalizeActivityLocations({
            locations: d.locations,
            locationName: typeof d.locationName === 'string' ? d.locationName : '',
            address: typeof d.address === 'string' ? d.address : '',
            mapsUrl: typeof d.mapsUrl === 'string' ? d.mapsUrl : '',
          });
          const primaryLoc = derivePrimaryLocation(locations);
          return {
            id: docSnap.id,
            dreamId,
            coupleId: d.coupleId ?? coupleId,
            title: d.title ?? '',
            date: d.date ?? '',
            startTime: d.startTime ?? '',
            endTime: d.endTime ?? '',
            category: (d.category as ActivityCategory) ?? 'Other',
            locationName: primaryLoc.locationName || (d.locationName ?? ''),
            address: primaryLoc.address || (d.address ?? ''),
            mapsUrl: primaryLoc.mapsUrl || (d.mapsUrl ?? ''),
            locations,
            notes: d.notes ?? '',
            estimatedCost,
            currencyCode:
              typeof d.currencyCode === 'string' && d.currencyCode.trim()
                ? d.currencyCode.trim()
                : DEFAULT_ACTIVITY_CURRENCY,
            status: (d.status as ActivityStatus) ?? 'Planned',
            sortOrder,
            createdBy: d.createdBy ?? '',
            createdAt: d.createdAt ?? null,
            updatedAt: d.updatedAt ?? null,
          };
        })
        .sort((a, b) =>
          compareActivities(
            { ...a, createdAtMs: getTimestampMillis(a.createdAt) },
            { ...b, createdAtMs: getTimestampMillis(b.createdAt) }
          )
        );
      onData(items);
    },
    (err) => {
      onError(err);
    }
  );
}

export interface DreamActivityWriteInput {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  category: ActivityCategory;
  locationName: string;
  address: string;
  mapsUrl: string;
  locations?: ActivityLocation[];
  notes: string;
  estimatedCost: number;
  currencyCode?: string;
  status: ActivityStatus;
  sortOrder: number;
}

function resolveActivityLocationWriteFields(input: DreamActivityWriteInput): {
  locationName: string;
  address: string;
  mapsUrl: string;
  locations: ActivityLocation[];
} {
  const normalizedLocations = normalizeActivityLocations({
    locations: input.locations,
    locationName: input.locationName,
    address: input.address,
    mapsUrl: input.mapsUrl,
  });
  const primary = derivePrimaryLocation(normalizedLocations);
  return {
    locationName: primary.locationName,
    address: primary.address,
    mapsUrl: primary.mapsUrl,
    locations: normalizedLocations,
  };
}

export async function createDreamActivity(
  dreamId: string,
  coupleId: string,
  createdBy: string,
  input: DreamActivityWriteInput
): Promise<string> {
  const { db } = requireFirebase();
  const path = `sharedDreams/${dreamId}/activities`;
  const locFields = resolveActivityLocationWriteFields(input);
  try {
    const ref = await addDoc(collection(db, 'sharedDreams', dreamId, 'activities'), {
      coupleId,
      createdBy,
      title: input.title.trim(),
      date: input.date.trim(),
      startTime: input.startTime.trim(),
      endTime: input.endTime.trim(),
      category: input.category,
      locationName: locFields.locationName,
      address: locFields.address,
      mapsUrl: locFields.mapsUrl,
      locations: locFields.locations,
      notes: input.notes.trim(),
      estimatedCost:
        Number.isFinite(input.estimatedCost) && input.estimatedCost >= 0
          ? Math.round(input.estimatedCost)
          : 0,
      currencyCode: input.currencyCode?.trim() || DEFAULT_ACTIVITY_CURRENCY,
      status: input.status,
      sortOrder:
        Number.isFinite(input.sortOrder) && input.sortOrder >= 0 ? Math.round(input.sortOrder) : 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDreamActivity(
  dreamId: string,
  activityId: string,
  input: DreamActivityWriteInput
): Promise<void> {
  const { db } = requireFirebase();
  const path = `sharedDreams/${dreamId}/activities/${activityId}`;
  const locFields = resolveActivityLocationWriteFields(input);
  try {
    await updateDoc(doc(db, 'sharedDreams', dreamId, 'activities', activityId), {
      title: input.title.trim(),
      date: input.date.trim(),
      startTime: input.startTime.trim(),
      endTime: input.endTime.trim(),
      category: input.category,
      locationName: locFields.locationName,
      address: locFields.address,
      mapsUrl: locFields.mapsUrl,
      locations: locFields.locations,
      notes: input.notes.trim(),
      estimatedCost:
        Number.isFinite(input.estimatedCost) && input.estimatedCost >= 0
          ? Math.round(input.estimatedCost)
          : 0,
      currencyCode: input.currencyCode?.trim() || DEFAULT_ACTIVITY_CURRENCY,
      status: input.status,
      sortOrder:
        Number.isFinite(input.sortOrder) && input.sortOrder >= 0 ? Math.round(input.sortOrder) : 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDreamActivityLocations(
  dreamId: string,
  activityId: string,
  locations: ActivityLocation[]
): Promise<void> {
  const { db } = requireFirebase();
  const path = `sharedDreams/${dreamId}/activities/${activityId}`;
  const normalized = normalizeActivityLocations({ locations });
  const primary = derivePrimaryLocation(normalized);
  try {
    await updateDoc(doc(db, 'sharedDreams', dreamId, 'activities', activityId), {
      locationName: primary.locationName,
      address: primary.address,
      mapsUrl: primary.mapsUrl,
      locations: normalized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDreamActivityStatus(
  dreamId: string,
  activityId: string,
  status: ActivityStatus
): Promise<void> {
  const { db } = requireFirebase();
  const path = `sharedDreams/${dreamId}/activities/${activityId}`;
  try {
    await updateDoc(doc(db, 'sharedDreams', dreamId, 'activities', activityId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reorderDreamActivities(
  dreamId: string,
  updates: ReadonlyArray<{ id: string; sortOrder: number }>
): Promise<void> {
  if (updates.length === 0) return;
  const { db } = requireFirebase();
  const path = `sharedDreams/${dreamId}/activities`;
  try {
    const chunks = chunkBatchItems(updates, 450);
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.update(doc(db, 'sharedDreams', dreamId, 'activities', item.id), {
          sortOrder: Math.max(0, Math.round(item.sortOrder)),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDreamActivity(dreamId: string, activityId: string): Promise<void> {
  const { db } = requireFirebase();
  const path = `sharedDreams/${dreamId}/activities/${activityId}`;
  try {
    await deleteDoc(doc(db, 'sharedDreams', dreamId, 'activities', activityId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Love Notes (Atomic note + envelope with database-enforced time-lock)
// ---------------------------------------------------------------------------

export function subscribeLoveNoteEnvelopes(
  coupleId: string,
  onData: (envelopes: LoveNoteEnvelope[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const { db } = requireFirebase();
  const q = query(
    collection(db, 'loveNoteEnvelopes'),
    where('coupleId', '==', coupleId),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: LoveNoteEnvelope[] = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            coupleId: d.coupleId,
            senderId: d.senderId,
            recipientId: d.recipientId,
            title: d.title ?? '',
            unlockAt: d.unlockAt ?? null,
            isRead: Boolean(d.isRead),
            readAt: d.readAt ?? null,
            createdAt: d.createdAt ?? null,
            updatedAt: d.updatedAt ?? null,
          };
        })
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(items);
    },
    (err) => {
      onError(err);
    }
  );
}

export async function createLoveNote(input: {
  coupleId: string;
  senderId: string;
  recipientId: string;
  title: string;
  content: string;
  unlockAt: Date | null;
}): Promise<string> {
  const { db } = requireFirebase();
  const noteRef = doc(collection(db, 'loveNotes'));
  const envelopeRef = doc(db, 'loveNoteEnvelopes', noteRef.id);
  const unlockTimestamp = input.unlockAt ? Timestamp.fromDate(input.unlockAt) : null;

  try {
    const batch = writeBatch(db);
    batch.set(noteRef, {
      coupleId: input.coupleId,
      senderId: input.senderId,
      recipientId: input.recipientId,
      title: input.title.trim(),
      content: input.content.trim(),
      unlockAt: unlockTimestamp,
      isRead: false,
      readAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(envelopeRef, {
      coupleId: input.coupleId,
      senderId: input.senderId,
      recipientId: input.recipientId,
      title: input.title.trim(),
      unlockAt: unlockTimestamp,
      isRead: false,
      readAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return noteRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `loveNotes/${noteRef.id}`);
  }
}

export async function fetchLoveNoteContent(noteId: string): Promise<LoveNote | null> {
  const { db } = requireFirebase();
  const path = `loveNotes/${noteId}`;
  try {
    const snap = await getDoc(doc(db, 'loveNotes', noteId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: snap.id,
      coupleId: d.coupleId,
      senderId: d.senderId,
      recipientId: d.recipientId,
      title: d.title ?? '',
      content: d.content ?? '',
      unlockAt: d.unlockAt ?? null,
      isRead: Boolean(d.isRead),
      readAt: d.readAt ?? null,
      createdAt: d.createdAt ?? null,
      updatedAt: d.updatedAt ?? null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function markLoveNoteAsRead(noteId: string): Promise<void> {
  const { db } = requireFirebase();
  const path = `loveNotes/${noteId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'loveNotes', noteId), {
      isRead: true,
      readAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'loveNoteEnvelopes', noteId), {
      isRead: true,
      readAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLoveNote(noteId: string): Promise<void> {
  const { db } = requireFirebase();
  const path = `loveNotes/${noteId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'loveNotes', noteId));
    batch.delete(doc(db, 'loveNoteEnvelopes', noteId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Memories
// ---------------------------------------------------------------------------

export function subscribeMemories(
  coupleId: string,
  onData: (memories: Memory[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const { db } = requireFirebase();
  const q = query(
    collection(db, 'memories'),
    where('coupleId', '==', coupleId),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: Memory[] = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            coupleId: d.coupleId,
            createdBy: d.createdBy,
            imageUrl: d.imageUrl ?? '',
            caption: d.caption ?? '',
            memoryDate: d.memoryDate ?? '',
            createdAt: d.createdAt ?? null,
            updatedAt: d.updatedAt ?? null,
          };
        })
        .sort((a, b) => {
          const dateCmp = (b.memoryDate || '').localeCompare(a.memoryDate || '');
          if (dateCmp !== 0) return dateCmp;
          return getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt);
        });
      onData(items);
    },
    (err) => {
      onError(err);
    }
  );
}

export async function createMemory(input: {
  coupleId: string;
  createdBy: string;
  imageUrl: string;
  caption: string;
  memoryDate: string;
}): Promise<string> {
  const { db } = requireFirebase();
  try {
    const ref = await addDoc(collection(db, 'memories'), {
      coupleId: input.coupleId,
      createdBy: input.createdBy,
      imageUrl: input.imageUrl.trim(),
      caption: input.caption.trim(),
      memoryDate: input.memoryDate.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'memories');
  }
}

export async function updateMemory(
  memoryId: string,
  input: {
    imageUrl: string;
    caption: string;
    memoryDate: string;
  }
): Promise<void> {
  const { db } = requireFirebase();
  try {
    await updateDoc(doc(db, 'memories', memoryId), {
      imageUrl: input.imageUrl.trim(),
      caption: input.caption.trim(),
      memoryDate: input.memoryDate.trim(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `memories/${memoryId}`);
  }
}

export async function deleteMemory(memoryId: string): Promise<void> {
  const { db } = requireFirebase();
  try {
    await deleteDoc(doc(db, 'memories', memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `memories/${memoryId}`);
  }
}
