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

export interface SavedQuestion {
  id: string;
  questionText: string;
  options: string[];
  correctIndex: number;
  sourceVideoId: string | null;
  savedAt: Timestamp;
  reason: SaveReason;
  repetitions: number;
  easeFactor: number;
  interval: number;
  nextReviewDate: Timestamp;
  lastReviewedAt: Timestamp | null;
}

// shape of a quiz question as used by the quiz screen
export interface QuizQuestion {
  question: string;
  options: string[];
  answer: number;
}

const MIN_EASE_FACTOR = 1.3;
const INITIAL_EASE_FACTOR = 2.5;
const INITIAL_INTERVAL = 1;

function savedQuestionsRef(uid: string) {
  return collection(db, "users", uid, "savedQuestions");
}

// saveQuestion: adds a question to the review queue, skipping duplicates by questionText.
// newly saved questions are due immediately so they surface in the next review session.
export async function saveQuestion(
  uid: string,
  question: QuizQuestion,
  reason: SaveReason,
  sourceVideoId: string | null = null,
): Promise<void> {
  const existing = query(
    savedQuestionsRef(uid),
    where("questionText", "==", question.question),
    limit(1),
  );
  const existingSnap = await getDocs(existing);
  if (!existingSnap.empty) return;

  const now = Timestamp.now();
  await addDoc(savedQuestionsRef(uid), {
    questionText: question.question,
    options: question.options,
    correctIndex: question.answer,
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

export async function getDueQuestions(uid: string): Promise<SavedQuestion[]> {
  const q = query(
    savedQuestionsRef(uid),
    where("nextReviewDate", "<=", Timestamp.now()),
    orderBy("nextReviewDate", "asc"),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SavedQuestion);
}

export async function getSavedQuestions(uid: string): Promise<SavedQuestion[]> {
  const q = query(savedQuestionsRef(uid), orderBy("savedAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SavedQuestion);
}

// recordReview: applies the SM-2 spaced repetition algorithm after a review.
export async function recordReview(uid: string, docId: string, wasCorrect: boolean): Promise<void> {
  const ref = doc(db, "users", uid, "savedQuestions", docId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data() as SavedQuestion;

  const now = Timestamp.now();
  let repetitions = data.repetitions;
  let easeFactor = data.easeFactor;
  let interval = data.interval;

  if (wasCorrect) {
    // SM-2 quality is fixed at 4 ("correct, some hesitation") for any correct answer here.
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

export async function removeQuestion(uid: string, docId: string): Promise<void> {
  await deleteDoc(doc(db, "users", uid, "savedQuestions", docId));
}
