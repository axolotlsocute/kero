import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  collection,
  documentId,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
} from "firebase/firestore";
import { db, auth } from "./firebase";
import { getFriends } from "./friends";
import type { UserDoc } from "./firestore";

export type WeeklyXpInput = {
  xpThisWeek: number;
  weekStartDate: string;
};

export type WeeklyXpResult = {
  xpThisWeek: number;
  weekStartDate: string;
  didReset: boolean;
};

export function applyWeeklyXpIncrement(
  state: WeeklyXpInput,
  currentWeekStart: string,
  xpEarned: number,
): WeeklyXpResult {
  const didReset = state.weekStartDate < currentWeekStart;
  return {
    xpThisWeek: (didReset ? 0 : state.xpThisWeek) + xpEarned,
    weekStartDate: didReset ? currentWeekStart : state.weekStartDate,
    didReset,
  };
}

export type LeaderboardEntry = {
  uid: string;
  username: string;
  xpTotal: number;
  createdAt: number; // milliseconds since epoch, for stable sorting
  isCurrentUser: boolean;
};

export type RawUserForRanking = {
  uid: string;
  username: string | null;
  xpTotal: number;
  createdAt: number;
  hiddenFromLeaderboard: boolean;
};

function sortAndMap(users: RawUserForRanking[], currentUserUid: string): LeaderboardEntry[] {
  return users
    .slice()
    .sort((a, b) => b.xpTotal - a.xpTotal || a.createdAt - b.createdAt)
    .map((u) => ({
      uid: u.uid,
      username: u.username as string, // callers only pass users already filtered for username !== null
      xpTotal: u.xpTotal,
      createdAt: u.createdAt,
      isCurrentUser: u.uid === currentUserUid,
    }));
}

export function rankForGlobalLeaderboard(
  users: RawUserForRanking[],
  currentUserUid: string,
): LeaderboardEntry[] {
  const eligible = users.filter(
    (u) => !u.hiddenFromLeaderboard && u.xpTotal !== 0 && u.username !== null,
  );
  return sortAndMap(eligible, currentUserUid);
}

export function rankForFriendsLeaderboard(
  users: RawUserForRanking[],
  currentUserUid: string,
): LeaderboardEntry[] {
  const eligible = users.filter((u) => !u.hiddenFromLeaderboard && u.username !== null);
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
    xpTotal: data.xpTotal,
    createdAt: timestampToMs(data.createdAt),
    hiddenFromLeaderboard: data.hiddenFromLeaderboard,
  };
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
    orderBy("xpTotal", "desc"),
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
