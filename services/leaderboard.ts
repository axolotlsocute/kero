import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  updateDoc,
  where,
  orderBy,
  limit,
} from "firebase/firestore";
import { db, auth } from "./firebase";
import { getCurrentWeekStartSGT } from "./date-utils";
import { getFriends } from "./friends";
import type { UserDoc } from "./firestore";

export type WeeklyXpInput = {
  xpThisWeek: number;
  weekStartDate: string;
  xpLastWeek: number;
};

export type WeeklyXpResult = {
  xpThisWeek: number;
  weekStartDate: string;
  xpLastWeek: number;
  didReset: boolean;
};

// Shared by applyWeeklyXpIncrement (on quiz completion, has xpEarned to add)
// and evaluateWeeklyResetOnOpen (on app open, no XP being earned) below —
// both need the same "is the stored week stale, and if so what do
// weekStartDate/xpLastWeek become" logic. Only the resulting xpThisWeek
// differs (one adds xpEarned, one just zeroes), so that part stays in each
// caller and this helper covers only the genuinely identical part.
function computeWeeklyReset(
  weekStartDate: string,
  xpThisWeek: number,
  xpLastWeek: number,
  currentWeekStart: string,
): { didReset: boolean; weekStartDate: string; xpLastWeek: number } {
  const didReset = weekStartDate < currentWeekStart;
  return {
    didReset,
    weekStartDate: didReset ? currentWeekStart : weekStartDate,
    xpLastWeek: didReset ? xpThisWeek : xpLastWeek,
  };
}

export function applyWeeklyXpIncrement(
  state: WeeklyXpInput,
  currentWeekStart: string,
  xpEarned: number,
): WeeklyXpResult {
  const reset = computeWeeklyReset(state.weekStartDate, state.xpThisWeek, state.xpLastWeek, currentWeekStart);
  return {
    xpThisWeek: (reset.didReset ? 0 : state.xpThisWeek) + xpEarned,
    weekStartDate: reset.weekStartDate,
    xpLastWeek: reset.xpLastWeek,
    didReset: reset.didReset,
  };
}

export type WeeklyResetOnOpenInput = {
  xpThisWeek: number;
  weekStartDate: string;
  xpLastWeek: number;
};

export type WeeklyResetOnOpenResult = {
  xpThisWeek: number;
  weekStartDate: string;
  xpLastWeek: number;
  didReset: boolean;
  changed: boolean;
};

// On-open counterpart to applyWeeklyXpIncrement — mirrors why streaks need
// both evaluateStreak (on-write) and an on-open check: the opportunistic
// on-write reset only fires on the user's next quiz completion, so a user
// who opens the app after Monday but hasn't done a quiz yet would otherwise
// see a stale weekStartDate/xpLastWeek. This runs the same reset detection
// with no xpEarned to add.
export function evaluateWeeklyResetOnOpen(
  state: WeeklyResetOnOpenInput,
  currentWeekStart: string,
): WeeklyResetOnOpenResult {
  const reset = computeWeeklyReset(state.weekStartDate, state.xpThisWeek, state.xpLastWeek, currentWeekStart);
  return {
    xpThisWeek: reset.didReset ? 0 : state.xpThisWeek,
    weekStartDate: reset.weekStartDate,
    xpLastWeek: reset.xpLastWeek,
    didReset: reset.didReset,
    changed: reset.didReset,
  };
}

export type LeaderboardEntry = {
  uid: string;
  username: string;
  xpThisWeek: number;
  createdAt: number; // milliseconds since epoch, for stable sorting
  isCurrentUser: boolean;
};

export type RawUserForRanking = {
  uid: string;
  username: string | null;
  xpThisWeek: number;
  createdAt: number;
  hiddenFromLeaderboard: boolean;
};

function sortAndMap(users: RawUserForRanking[], currentUserUid: string): LeaderboardEntry[] {
  return users
    .slice()
    .sort((a, b) => b.xpThisWeek - a.xpThisWeek || a.createdAt - b.createdAt)
    .map((u) => ({
      uid: u.uid,
      username: u.username as string, // callers only pass users already filtered for username !== null
      xpThisWeek: u.xpThisWeek,
      createdAt: u.createdAt,
      isCurrentUser: u.uid === currentUserUid,
    }));
}

export function rankForGlobalLeaderboard(
  users: RawUserForRanking[],
  currentUserUid: string,
): LeaderboardEntry[] {
  const eligible = users.filter(
    (u) => !u.hiddenFromLeaderboard && u.xpThisWeek !== 0 && u.username !== null,
  );
  return sortAndMap(eligible, currentUserUid);
}

export function rankForFriendsLeaderboard(
  users: RawUserForRanking[],
  currentUserUid: string,
): LeaderboardEntry[] {
  // hiddenFromLeaderboard only hides from Global — friendship is an explicit
  // mutual opt-in, so hidden users still show up here.
  const eligible = users.filter((u) => u.username !== null);
  return sortAndMap(eligible, currentUserUid);
}

// Mirrors toMs() in services/modals.ts (handles Date, Timestamp-with-toDate(),
// and the plain {seconds,nanoseconds} shape onSnapshot delivers on React Native
// after an AsyncStorage round-trip — see DevNotes.md's serialization pitfall).
// Not imported from modals.ts because toMs() isn't exported there.
function timestampToMs(
  val: Date | { toDate: () => Date } | { seconds: number; nanoseconds?: number } | null | undefined,
): number {
  if (!val) return 0;
  if (val instanceof Date) return val.getTime();
  if (typeof (val as any).toDate === "function") return (val as any).toDate().getTime();
  if (typeof (val as any).seconds === "number") {
    return (val as any).seconds * 1000 + Math.floor(((val as any).nanoseconds || 0) / 1e6);
  }
  return 0;
}

function docToRawUser(id: string, data: UserDoc): RawUserForRanking {
  return {
    uid: id,
    username: data.username,
    xpThisWeek: data.xpThisWeek,
    createdAt: timestampToMs(data.createdAt),
    hiddenFromLeaderboard: data.hiddenFromLeaderboard,
  };
}

// I/O wrapper for evaluateWeeklyResetOnOpen — called from app/index.tsx
// alongside evaluateStreakOnOpen. Throws on failure rather than swallowing,
// matching evaluateStreakOnOpen's own error behavior.
export async function evaluateWeeklyResetOnOpenIO(uid: string): Promise<void> {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;

  const data = snap.data() as UserDoc;
  const result = evaluateWeeklyResetOnOpen(
    {
      xpThisWeek: data.xpThisWeek,
      weekStartDate: data.weekStartDate,
      xpLastWeek: data.xpLastWeek,
    },
    getCurrentWeekStartSGT(),
  );

  if (result.changed) {
    await updateDoc(ref, {
      xpThisWeek: result.xpThisWeek,
      weekStartDate: result.weekStartDate,
      xpLastWeek: result.xpLastWeek,
    });
  }
}

const FIRESTORE_IN_QUERY_LIMIT = 30;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

export function subscribeToGlobalLeaderboard(
  currentUserUid: string,
  onResult: (entries: LeaderboardEntry[]) => void,
  onError: (error: Error) => void,
): () => void {
  const q = query(
    collection(db, "users"),
    where("hiddenFromLeaderboard", "==", false),
    orderBy("xpThisWeek", "desc"),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const users = snap.docs.map((d) => docToRawUser(d.id, d.data() as UserDoc));
      onResult(rankForGlobalLeaderboard(users, currentUserUid));
    },
    onError,
  );
}

export async function fetchFriendsLeaderboard(currentUserUid: string): Promise<LeaderboardEntry[]> {
  const friends = await getFriends(currentUserUid);
  const uids = Array.from(new Set([...friends.map((f) => f.uid), currentUserUid]));

  const snapshots = await Promise.all(
    chunk(uids, FIRESTORE_IN_QUERY_LIMIT).map((c) =>
      getDocs(query(collection(db, "users"), where(documentId(), "in", c))),
    ),
  );

  const users = snapshots.flatMap((snap) => snap.docs.map((d) => docToRawUser(d.id, d.data() as UserDoc)));
  return rankForFriendsLeaderboard(users, currentUserUid);
}

export function useGlobalLeaderboard(): {
  entries: LeaderboardEntry[];
  loading: boolean;
  error: Error | null;
} {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useFocusEffect(
    useCallback(() => {
      const uid = auth.currentUser?.uid;
      if (!uid) {
        setError(new Error("Not signed in"));
        setEntries([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      return subscribeToGlobalLeaderboard(
        uid,
        (result) => {
          setEntries(result);
          setLoading(false);
        },
        (err) => {
          setError(err);
          setLoading(false);
        },
      );
    }, []),
  );

  return { entries, loading, error };
}

export function useFriendsLeaderboard(): {
  entries: LeaderboardEntry[];
  loading: boolean;
  refreshing: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
} {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const hasLoadedOnce = useRef(false);

  const load = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setError(new Error("Not signed in"));
      setEntries([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (hasLoadedOnce.current) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      setEntries(await fetchFriendsLeaderboard(uid));
    } catch (e: any) {
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      hasLoadedOnce.current = true;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return { entries, loading, refreshing, error, refresh: load };
}
