import {
  doc,
  setDoc,
  getDoc,
  updateDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type Unsubscribe,
  type Firestore,
} from "firebase/firestore";
import { db } from "./firebase";
import { getDeviceTimezone, getCurrentWeekStartSGT } from "./date-utils";

export interface UserDoc {
  displayName: string | null;
  timezone: string;
  xpBalance: number;
  xpTotal: number;
  currentStreak: number;
  longestStreak: number;
  lastCompletionDate: string | null;
  streakFreezes: number;
  lastFreezeUsedDate: string | null;
  lastSeenStreakLossAt: Date | null;
  lastSeenFreezeUseAt: Date | null;
  lastSeenMilestone: number;
  streakLostAt: Date | null;
  streakLostPrevious: number;
  freezesConsumedLastEval: number;
  createdAt: Date;
  xpThisWeek: number;
  weekStartDate: string;
  hiddenFromLeaderboard: boolean;
}

//16 fields ronny check in firebase pls :)

export const FREEZE_COST_XP = 200;
export const FREEZE_MAX = 2;

function defaultUserDoc(displayName: string | null = null) {
  return {
    displayName,
    timezone: getDeviceTimezone(),
    xpBalance: 0,
    xpTotal: 0,
    currentStreak: 0,
    longestStreak: 0,
    lastCompletionDate: null,
    streakFreezes: 0,
    lastFreezeUsedDate: null,
    lastSeenStreakLossAt: null,
    lastSeenFreezeUseAt: null,
    lastSeenMilestone: 0,
    streakLostAt: null,
    streakLostPrevious: 0,
    freezesConsumedLastEval: 0,
    createdAt: serverTimestamp(),
    xpThisWeek: 0,
    weekStartDate: getCurrentWeekStartSGT(),
    hiddenFromLeaderboard: false,
  };
}

export async function ensureUserDoc(uid: string, displayName: string | null = null): Promise<void> {
  const ref = doc(db, "users", uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      tx.set(ref, defaultUserDoc(displayName));
    }
  });
}

export async function createUserDoc(uid: string, displayName: string | null = null): Promise<void> {
  const ref = doc(db, "users", uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      tx.set(ref, defaultUserDoc(displayName));
    }
  });
}

export async function getUserDoc(uid: string): Promise<UserDoc | null> {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return snap.data() as UserDoc;
}

export function subscribeToUserDoc(
  uid: string,
  onData: (data: UserDoc) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const ref = doc(db, "users", uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as UserDoc);
      }
    },
    onError,
  );
}

export async function updateUserTimezone(uid: string): Promise<void> {
  const deviceTz = getDeviceTimezone();
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  if (snap.exists() && snap.data().timezone !== deviceTz) {
    await updateDoc(ref, { timezone: deviceTz });
  }
}

export async function updateUserDisplayName(uid: string, displayName: string | null): Promise<void> {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  if (snap.exists() && snap.data().displayName !== displayName) {
    await updateDoc(ref, { displayName });
  }
}

export async function purchaseStreakFreeze(uid: string): Promise<void> {
  const ref = doc(db, "users", uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("User not found");
    const data = snap.data();
    if (data.xpBalance < FREEZE_COST_XP) throw new Error("Insufficient XP");
    if (data.streakFreezes >= FREEZE_MAX) throw new Error("Maximum freezes reached");
    tx.update(ref, {
      xpBalance: data.xpBalance - FREEZE_COST_XP,
      streakFreezes: data.streakFreezes + 1,
    });
  });
}

export async function dismissStreakLoss(uid: string): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    lastSeenStreakLossAt: Timestamp.now(),
  });
}

export async function dismissFreezeSave(uid: string): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    lastSeenFreezeUseAt: Timestamp.now(),
  });
}

export async function dismissMilestone(uid: string, currentStreak: number): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    lastSeenMilestone: currentStreak,
  });
}

export async function resetModalTimestamps(uid: string): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    lastSeenStreakLossAt: null,
    lastSeenFreezeUseAt: null,
    lastSeenMilestone: 0,
  });
}
//remove soon
