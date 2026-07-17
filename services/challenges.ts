import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";
import type { QuizQuestion, SavedBatch } from "./spacedRepetition";

export type ChallengeStatus = "pending" | "completed";

export interface Challenge {
  id: string;
  fromUid: string;
  fromUsername: string;
  fromDisplayName: string;
  fromPhotoURL: string | null;
  toUid: string;
  toUsername: string;
  toDisplayName: string;
  toPhotoURL: string | null;
  questions: QuizQuestion[];
  sourceVideoId: string | null;
  status: ChallengeStatus;
  score: number | null;
  sentAt: Timestamp;
  completedAt: Timestamp | null;
}

function challengesRef(uid: string) {
  return collection(db, "users", uid, "challenges");
}

// snapshots questions at send time so editing/removing the saved batch later doesn't change it
export async function sendChallenge(fromUid: string, toUid: string, batch: SavedBatch): Promise<void> {
  const existingPending = await getDocs(
    query(challengesRef(fromUid), where("toUid", "==", toUid), where("status", "==", "pending")),
  );
  if (!existingPending.empty) {
    throw new Error("You already have a pending challenge with this friend - wait for them to answer it first.");
  }

  const [fromSnap, toSnap] = await Promise.all([
    getDoc(doc(db, "users", fromUid)),
    getDoc(doc(db, "users", toUid)),
  ]);
  const fromData = fromSnap.data();
  const toData = toSnap.data();

  const challengeId = doc(challengesRef(fromUid)).id;
  const payload = {
    fromUid,
    fromUsername: fromData?.username ?? "",
    fromDisplayName: fromData?.displayName ?? "",
    fromPhotoURL: fromData?.photoURL ?? null,
    toUid,
    toUsername: toData?.username ?? "",
    toDisplayName: toData?.displayName ?? "",
    toPhotoURL: toData?.photoURL ?? null,
    questions: batch.questions,
    sourceVideoId: batch.sourceVideoId,
    status: "pending" as const,
    score: null,
    sentAt: serverTimestamp(),
    completedAt: null,
  };

  const wbatch = writeBatch(db);
  wbatch.set(doc(db, "users", fromUid, "challenges", challengeId), payload);
  wbatch.set(doc(db, "users", toUid, "challenges", challengeId), payload);
  await wbatch.commit();
}

export async function getChallenge(uid: string, challengeId: string): Promise<Challenge | null> {
  const snap = await getDoc(doc(db, "users", uid, "challenges", challengeId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Challenge;
}

export async function getPendingChallenges(uid: string): Promise<Challenge[]> {
  const q = query(
    challengesRef(uid),
    where("toUid", "==", uid),
    where("status", "==", "pending"),
    orderBy("sentAt", "desc"),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Challenge);
}

export async function getSentChallenges(uid: string): Promise<Challenge[]> {
  const q = query(challengesRef(uid), where("fromUid", "==", uid), orderBy("sentAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Challenge);
}

export async function completeChallenge(
  uid: string,
  challengeId: string,
  otherUid: string,
  score: number,
): Promise<void> {
  const now = Timestamp.now();
  const wbatch = writeBatch(db);
  wbatch.update(doc(db, "users", uid, "challenges", challengeId), { status: "completed", score, completedAt: now });
  wbatch.update(doc(db, "users", otherUid, "challenges", challengeId), { status: "completed", score, completedAt: now });
  await wbatch.commit();
}
