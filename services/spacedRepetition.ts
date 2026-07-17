import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";

export type SaveReason = "wrong" | "manual";

export interface QuizQuestion {
  question: string;
  options: string[];
  answer: number;
}

// one saved unit = a video's full 3-question batch, not a single question
export interface SavedBatch {
  id: string;
  questions: QuizQuestion[];
  sourceVideoId: string | null;
  savedAt: Timestamp;
  reason: SaveReason;
  repetitions: number;
  easeFactor: number;
  interval: number;
  nextReviewDate: Timestamp;
  lastReviewedAt: Timestamp | null;
}

const MIN_EASE_FACTOR = 1.3;
const INITIAL_EASE_FACTOR = 2.5;
const INITIAL_INTERVAL = 1;

function savedQuestionsRef(uid: string) {
  return collection(db, "users", uid, "savedQuestions");
}

// dedupes by sourceVideoId, new saves are due right away so they show up immediately
export async function saveBatch(
  uid: string,
  questions: QuizQuestion[],
  reason: SaveReason,
  sourceVideoId: string | null = null,
): Promise<void> {
  if (sourceVideoId) {
    const existing = query(
      savedQuestionsRef(uid),
      where("sourceVideoId", "==", sourceVideoId),
      limit(1),
    );
    const existingSnap = await getDocs(existing);
    if (!existingSnap.empty) return;
  }

  const now = Timestamp.now();
  await addDoc(savedQuestionsRef(uid), {
    questions,
    sourceVideoId,
    savedAt: now,
    reason,
    repetitions: 0,
    easeFactor: INITIAL_EASE_FACTOR,
    interval: INITIAL_INTERVAL,
    nextReviewDate: now,
    lastReviewedAt: null,
  });
}

// filters out docs saved before the batch-of-3 rework - those have no `questions` array
function isBatchShaped(b: SavedBatch): boolean {
  return Array.isArray(b.questions);
}

export async function getDueBatches(uid: string): Promise<SavedBatch[]> {
  const q = query(
    savedQuestionsRef(uid),
    where("nextReviewDate", "<=", Timestamp.now()),
    orderBy("nextReviewDate", "asc"),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SavedBatch).filter(isBatchShaped);
}

export async function getSavedBatches(uid: string): Promise<SavedBatch[]> {
  const q = query(savedQuestionsRef(uid), orderBy("savedAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SavedBatch).filter(isBatchShaped);
}

// wasCorrect = the whole batch was answered correctly (all 3), not just one question
export async function recordReview(uid: string, docId: string, wasCorrect: boolean): Promise<void> {
  const ref = doc(db, "users", uid, "savedQuestions", docId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data() as SavedBatch;

  const now = Timestamp.now();
  let repetitions = data.repetitions;
  let easeFactor = data.easeFactor;
  let interval = data.interval;

  if (wasCorrect) {
    // quality hardcoded to 4 (correct w/ some hesitation), spec doesn't ask for finer grading
    const quality = 4;
    repetitions += 1;
    easeFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
    easeFactor = Math.max(MIN_EASE_FACTOR, easeFactor);
    interval = Math.ceil(interval * easeFactor);
  } else {
    // a miss resets progress: back to the start of the interval ladder
    repetitions = 0;
    interval = INITIAL_INTERVAL;
    // easeFactor is left unchanged on a miss
  }

  const nextReviewDate = Timestamp.fromMillis(now.toMillis() + interval * 24 * 60 * 60 * 1000);

  await updateDoc(ref, {
    repetitions,
    easeFactor,
    interval,
    nextReviewDate,
    lastReviewedAt: now,
  });
}

export async function removeBatch(uid: string, docId: string): Promise<void> {
  await deleteDoc(doc(db, "users", uid, "savedQuestions", docId));
}
