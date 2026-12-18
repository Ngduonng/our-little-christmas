import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirebaseSetupScreen } from './components/FirebaseSetupScreen';
import { HomeView } from './components/HomeView';
import { LoveNotesView } from './components/LoveNotesView';
import { MemoriesView } from './components/MemoriesView';
import { OnboardingScreen } from './components/OnboardingScreen';
import { SecretGiftsView } from './components/SecretGiftsView';
import { SettingsView } from './components/SettingsView';
import { SharedDreamsView } from './components/SharedDreamsView';
import { IdleFrostOverlay } from './components/IdleFrostOverlay';
import { SeasonalEffectsProvider } from './components/SeasonalEffectsProvider';
import { SnowfallLayer } from './components/SnowfallLayer';
import { ToastProvider, useToast } from './components/ToastProvider';
import { WishlistView } from './components/WishlistView';
import {
  auth,
  firebaseEnvStatus,
  getFriendlyErrorMessage,
  testFirestoreConnection,
} from './lib/firebase';
import {
  leaveSoloCoupleSpace,
  subscribeCouple,
  subscribeLoveNoteEnvelopes,
  subscribeMemories,
  subscribeSecretGifts,
  subscribeSharedDreams,
  subscribeUserProfile,
  subscribeWishes,
} from './lib/firestoreService';
import type {
  AppTab,
  Couple,
  LoveNoteEnvelope,
  Memory,
  SecretGift,
  SharedDream,
  UserProfile,
  Wish,
} from './types/models';

const WishbookApp: React.FC = () => {
  const { showToast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  // Auth state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  // User & Couple state
  const [profileLoading, setProfileLoading] = useState(true);
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile | null>(null);
  const [coupleLoading, setCoupleLoading] = useState(false);
  const [couple, setCouple] = useState<Couple | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<UserProfile | null>(null);

  // Domain real-time collections
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [wishesLoading, setWishesLoading] = useState(false);
  const [secretGifts, setSecretGifts] = useState<SecretGift[]>([]);
  const [secretGiftsLoading, setSecretGiftsLoading] = useState(false);
  const [dreams, setDreams] = useState<SharedDream[]>([]);
  const [dreamsLoading, setDreamsLoading] = useState(false);
  const [loveNoteEnvelopes, setLoveNoteEnvelopes] = useState<LoveNoteEnvelope[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [memoriesLoading, setMemoriesLoading] = useState(false);

  // Active tab
  const [activeTab, setActiveTab] = useState<AppTab>('home');

  // Guard for cleanly detaching couple-scoped listeners before leaving a solo space
  const [leavingCouple, setLeavingCouple] = useState(false);
  const leavingCoupleRef = useRef(false);
  const coupleUnsubsRef = useRef<Set<() => void>>(new Set());

  const registerCoupleUnsub = useCallback((unsub: () => void) => {
    coupleUnsubsRef.current.add(unsub);
    return () => {
      coupleUnsubsRef.current.delete(unsub);
      unsub();
    };
  }, []);

  const detachAllCoupleListeners = useCallback(() => {
    const active = Array.from(coupleUnsubsRef.current);
    coupleUnsubsRef.current.clear();
    for (const unsub of active) {
      unsub();
    }
  }, []);

  // Startup connection validation & Auth listener
  useEffect(() => {
    if (!auth) return;
    testFirestoreConnection();

    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setCurrentUserProfile(null);
        setCouple(null);
        setPartnerProfile(null);
        setWishes([]);
        setSecretGifts([]);
        setDreams([]);
        setLoveNoteEnvelopes([]);
        setMemories([]);
        setProfileLoading(false);
        setActiveTab('home');
      }
    });
    return unsub;
  }, []);

  // Subscribe to current user's profile
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    setProfileLoading(true);
    const unsub = subscribeUserProfile(
      firebaseUser.uid,
      (profile) => {
        setCurrentUserProfile(profile);
        setProfileLoading(false);
      },
      (err) => {
        setProfileLoading(false);
        showToast(getFriendlyErrorMessage(err), 'error');
      }
    );
    return unsub;
  }, [authReady, firebaseUser, showToast]);

  // Subscribe to couple document
  const coupleId = currentUserProfile?.coupleId ?? null;

  // Reset leaving state & tab once user profile reflects coupleId === null
  useEffect(() => {
    if (!coupleId && leavingCoupleRef.current) {
      leavingCoupleRef.current = false;
      setLeavingCouple(false);
      setActiveTab('home');
    }
  }, [coupleId]);

  useEffect(() => {
    if (!authReady || !firebaseUser || !coupleId) {
      setCouple(null);
      setCoupleLoading(false);
      return;
    }
    if (leavingCouple) {
      return;
    }
    setCoupleLoading(true);
    const cleanup = registerCoupleUnsub(
      subscribeCouple(
        coupleId,
        (docData) => {
          setCouple(docData);
          setCoupleLoading(false);
        },
        (err) => {
          setCoupleLoading(false);
          if (leavingCoupleRef.current) return;
          showToast(getFriendlyErrorMessage(err), 'error');
        }
      )
    );
    return cleanup;
  }, [authReady, firebaseUser, coupleId, leavingCouple, registerCoupleUnsub, showToast]);

  // Subscribe to partner's profile (direct doc read via memberIds, no users list query)
  const partnerUid = useMemo(() => {
    if (!couple || !firebaseUser) return null;
    return couple.memberIds.find((id) => id !== firebaseUser.uid) ?? null;
  }, [couple, firebaseUser]);

  useEffect(() => {
    if (!partnerUid) {
      setPartnerProfile(null);
      return;
    }
    if (leavingCouple) {
      return;
    }
    const cleanup = registerCoupleUnsub(
      subscribeUserProfile(
        partnerUid,
        (profile) => setPartnerProfile(profile),
        (err) => {
          if (leavingCoupleRef.current) return;
          showToast(getFriendlyErrorMessage(err), 'error');
        }
      )
    );
    return cleanup;
  }, [partnerUid, leavingCouple, registerCoupleUnsub, showToast]);

  // Subscribe to all couple collections + private secretGifts
  useEffect(() => {
    if (!authReady || !firebaseUser || !coupleId) {
      setWishes([]);
      setSecretGifts([]);
      setDreams([]);
      setLoveNoteEnvelopes([]);
      setMemories([]);
      setWishesLoading(false);
      setSecretGiftsLoading(false);
      setDreamsLoading(false);
      setNotesLoading(false);
      setMemoriesLoading(false);
      return;
    }
    if (leavingCouple) {
      return;
    }

    setWishesLoading(true);
    setSecretGiftsLoading(true);
    setDreamsLoading(true);
    setNotesLoading(true);
    setMemoriesLoading(true);

    const handleErr = (err: unknown) => {
      if (leavingCoupleRef.current) return;
      showToast(getFriendlyErrorMessage(err), 'error');
    };

    const unsubWishes = registerCoupleUnsub(
      subscribeWishes(
        coupleId,
        (items) => {
          setWishes(items);
          setWishesLoading(false);
        },
        (err) => {
          setWishesLoading(false);
          handleErr(err);
        }
      )
    );

    const unsubSecrets = registerCoupleUnsub(
      subscribeSecretGifts(
        firebaseUser.uid,
        (items) => {
          setSecretGifts(items);
          setSecretGiftsLoading(false);
        },
        (err) => {
          setSecretGiftsLoading(false);
          handleErr(err);
        }
      )
    );

    const unsubDreams = registerCoupleUnsub(
      subscribeSharedDreams(
        coupleId,
        (items) => {
          setDreams(items);
          setDreamsLoading(false);
        },
        (err) => {
          setDreamsLoading(false);
          handleErr(err);
        }
      )
    );

    const unsubNotes = registerCoupleUnsub(
      subscribeLoveNoteEnvelopes(
        coupleId,
        (items) => {
          setLoveNoteEnvelopes(items);
          setNotesLoading(false);
        },
        (err) => {
          setNotesLoading(false);
          handleErr(err);
        }
      )
    );

    const unsubMemories = registerCoupleUnsub(
      subscribeMemories(
        coupleId,
        (items) => {
          setMemories(items);
          setMemoriesLoading(false);
        },
        (err) => {
          setMemoriesLoading(false);
          handleErr(err);
        }
      )
    );

    return () => {
      unsubWishes();
      unsubSecrets();
      unsubDreams();
      unsubNotes();
      unsubMemories();
    };
  }, [authReady, firebaseUser, coupleId, leavingCouple, registerCoupleUnsub, showToast]);

  const handleLeaveSoloSpace = useCallback(async () => {
    if (!firebaseUser || !couple) return;
    leavingCoupleRef.current = true;
    setLeavingCouple(true);
    detachAllCoupleListeners();

    try {
      await leaveSoloCoupleSpace(firebaseUser.uid, couple.id);
    } catch (err) {
      leavingCoupleRef.current = false;
      setLeavingCouple(false);
      throw err;
    }
  }, [firebaseUser, couple, detachAllCoupleListeners]);

  const handleLogout = async () => {
    if (!auth) return;
    try {
      await signOut(auth);
      showToast('You have signed out safely.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  // Resolve Him / Her partner profiles & wish subsets
  const himProfile = useMemo(() => {
    if (currentUserProfile?.partnerLabel === 'Him') return currentUserProfile;
    if (partnerProfile?.partnerLabel === 'Him') return partnerProfile;
    return null;
  }, [currentUserProfile, partnerProfile]);

  const herProfile = useMemo(() => {
    if (currentUserProfile?.partnerLabel === 'Her') return currentUserProfile;
    if (partnerProfile?.partnerLabel === 'Her') return partnerProfile;
    return null;
  }, [currentUserProfile, partnerProfile]);

  const hisWishes = useMemo(
    () => (himProfile ? wishes.filter((w) => w.ownerId === himProfile.uid) : []),
    [wishes, himProfile]
  );

  const herWishes = useMemo(
    () => (herProfile ? wishes.filter((w) => w.ownerId === herProfile.uid) : []),
    [wishes, herProfile]
  );

  const unreadNotesCount = useMemo(() => {
    if (!firebaseUser) return 0;
    return loveNoteEnvelopes.filter(
      (n) => n.recipientId === firebaseUser.uid && !n.isRead
    ).length;
  }, [loveNoteEnvelopes, firebaseUser]);

  const completedDreamsCount = useMemo(
    () => dreams.filter((d) => d.status === 'Completed').length,
    [dreams]
  );

  // Loading gate
  if (!authReady || (firebaseUser && (profileLoading || (coupleId && coupleLoading)))) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8F0DF] px-4 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#8B2838]" />
        <p className="font-serif-editorial mt-4 text-2xl font-medium text-[#173D32]">
          Opening your Christmas wishbook...
        </p>
      </div>
    );
  }

  // Unauthenticated
  if (!firebaseUser) {
    return <AuthScreen />;
  }

  // Authenticated, needs Profile or Couple Space
  if (!currentUserProfile || !coupleId || !couple) {
    return (
      <OnboardingScreen
        uid={firebaseUser.uid}
        userEmail={firebaseUser.email}
        profile={currentUserProfile}
      />
    );
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      currentUserProfile={currentUserProfile}
      unreadNotesCount={unreadNotesCount}
      onLogout={handleLogout}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeTab}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          {activeTab === 'home' ? (
            <HomeView
              currentUserProfile={currentUserProfile}
              partnerProfile={partnerProfile}
              couple={couple}
              hisWishesCount={hisWishes.length}
              herWishesCount={herWishes.length}
              dreamsCount={dreams.length}
              completedDreamsCount={completedDreamsCount}
              secretGiftsCount={secretGifts.length}
              unreadNotesCount={unreadNotesCount}
              memoriesCount={memories.length}
              onNavigate={setActiveTab}
            />
          ) : activeTab === 'his-wishes' ? (
            <WishlistView
              targetLabel="Him"
              ownerProfile={himProfile}
              currentUserProfile={currentUserProfile}
              coupleId={couple.id}
              wishes={hisWishes}
              loading={wishesLoading}
            />
          ) : activeTab === 'her-wishes' ? (
            <WishlistView
              targetLabel="Her"
              ownerProfile={herProfile}
              currentUserProfile={currentUserProfile}
              coupleId={couple.id}
              wishes={herWishes}
              loading={wishesLoading}
            />
          ) : activeTab === 'secret-gifts' ? (
            <SecretGiftsView
              uid={currentUserProfile.uid}
              coupleId={couple.id}
              gifts={secretGifts}
              loading={secretGiftsLoading}
            />
          ) : activeTab === 'dreams' ? (
            <SharedDreamsView
              coupleId={couple.id}
              currentUserProfile={currentUserProfile}
              partnerProfile={partnerProfile}
              dreams={dreams}
              loading={dreamsLoading}
            />
          ) : activeTab === 'love-notes' ? (
            <LoveNotesView
              coupleId={couple.id}
              currentUserProfile={currentUserProfile}
              partnerProfile={partnerProfile}
              envelopes={loveNoteEnvelopes}
              loading={notesLoading}
            />
          ) : activeTab === 'memories' ? (
            <MemoriesView
              coupleId={couple.id}
              currentUserProfile={currentUserProfile}
              partnerProfile={partnerProfile}
              memories={memories}
              loading={memoriesLoading}
            />
          ) : (
            <SettingsView
              userEmail={firebaseUser.email}
              currentUserProfile={currentUserProfile}
              partnerProfile={partnerProfile}
              couple={couple}
              onLeaveSoloSpace={handleLeaveSoloSpace}
              onLogout={handleLogout}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </AppShell>
  );
};

export default function App() {
  if (!firebaseEnvStatus.isConfigured) {
    return (
      <ErrorBoundary>
        <FirebaseSetupScreen status={firebaseEnvStatus} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <ToastProvider>
        <SeasonalEffectsProvider>
          <WishbookApp />
          <SnowfallLayer />
          <IdleFrostOverlay />
        </SeasonalEffectsProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
