import { router, useLocalSearchParams } from "expo-router";
import { useState, useEffect, useCallback } from "react";
import { StyleSheet, Text, TouchableOpacity, View, Alert } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedReaction,
  withTiming,
  withSequence,
  cancelAnimation,
  runOnJS,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import {
  doc,
  collection,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import { auth, db } from "../services/firebase";
import { getUserLocalDate, getCurrentWeekStartSGT } from "../services/date-utils";
import { evaluateStreak } from "../services/streak";
import { applyWeeklyXpIncrement } from "../services/leaderboard";
import { getMilestoneTrigger, type MilestoneTrigger } from "../services/modals";
import { dismissMilestone, type UserDoc } from "../services/firestore";
import { saveBatch, getSavedBatches } from "../services/spacedRepetition";
import MilestoneCelebration from "../components/milestone-celebration";

// keyed by order, not the doc id - doc id is just a title someone typed in, can't match on it
const quizzes: any = {
  0: [
    { question: "What is the approximate value of pi (π)?", options: ["2.14159", "3.14159", "4.14159"], answer: 1 },
    { question: "What is the name of the line that cuts a circle exactly in half?", options: ["Radius", "Diameter", "Tangent"], answer: 1 },
    { question: "Why is pi approximately 3.14?", options: [
      "It is the number of radii that fit around a circle",
      "It is the number of diameters that make up the circumference of a circle",
      "It is a randomly chosen constant",
    ], answer: 1 },
  ],
  1: [
    { question: "What is a digon?", options: ["A polygon with two sides", "A polygon with two right angles", "A three-dimensional shape with two faces"], answer: 0 },
    { question: "Where can digons actually exist?", options: ["Only in flat (Euclidean) geometry", "In spherical geometry", "They cannot exist anywhere"], answer: 1 },
    { question: "Which of the following is correct?", options: [
      "Hexagon has 5 sides, pentagon has 6 sides, square has 4 sides",
      "Hexagon has 6 sides, pentagon has 5 sides, square has 4 sides",
      "Hexagon has 6 sides, pentagon has 4 sides, square has 5 sides",
    ], answer: 1 },
  ],
  2: [
    { question: "What is the formula for the volume of a sphere?", options: ["(4/3)πr³", "4πr²", "πr²h"], answer: 0 },
    { question: "How can the volume of a sphere be described in plain English?", options: [
      "Cross-sectional area multiplied by length",
      "Surface area multiplied by radius",
      "Circumference multiplied by diameter",
    ], answer: 0 },
    { question: "Why is the sphere's volume formula more complicated than a cuboid's?", options: [
      "Spheres are larger than cuboids",
      "The cross-sectional area is not uniform throughout",
      "Spheres use a different unit of measurement",
    ], answer: 1 },
  ],
  3: [
    { question: "What is a prime number?", options: ["A number divisible only by 1 and itself", "Any odd number greater than 1", "A number with exactly three divisors"], answer: 0 },
    { question: "What are the first three prime numbers?", options: ["1, 2, 3", "2, 3, 5", "3, 5, 7"], answer: 1 },
    { question: "Are there more prime numbers between 1–50 or 59–100?", options: ["1–50", "59–100", "The same amount in both"], answer: 0 },
  ],
  4: [
    { question: "Given a rectangle with height 10 and width 4, what is the area?", options: ["14", "40", "20"], answer: 1 },
    { question: "The rectangle becomes a cuboid with height 10, width 4, length 5. What is the volume?", options: ["200", "120", "100"], answer: 0 },
    { question: "What is the area of a circle with radius 10?", options: ["10π", "20π", "100π"], answer: 2 },
  ],
  5: [
    { question: "What does SOHCAHTOA help you remember?", options: ["The area formulas for triangles", "Which trig ratio (sin, cos, tan) to use", "The Pythagorean theorem"], answer: 1 },
    { question: "In a right triangle, what does sin(θ) equal?", options: ["Opposite / Hypotenuse", "Adjacent / Hypotenuse", "Opposite / Adjacent"], answer: 0 },
    { question: "A right triangle has an opposite side of 3 and a hypotenuse of 5. What is sin(θ)?", options: ["3/5", "5/3", "4/5"], answer: 0 },
  ],
  6: [
    { question: "What does a function do?", options: ["Draws a graph automatically", "Takes an input and gives an output", "Solves any equation"], answer: 1 },
    { question: "If f(x) = x + 19, what is f(19)?", options: ["19", "38", "29"], answer: 1 },
    { question: "If f(x) = 2x + 3, what is f(4)?", options: ["14", "9", "11"], answer: 2 },
  ],
  7: [
    { question: "Two angles on a straight line add up to…?", options: ["90°", "360°", "180°"], answer: 2 },
    { question: "What do you call an angle that is exactly 90°?", options: ["Acute angle", "Right angle", "Obtuse angle"], answer: 1 },
    { question: "If one angle in a pair of vertically opposite angles is 65°, what is the other?", options: ["115°", "65°", "90°"], answer: 1 },
  ],
  8: [
    { question: "What is a matrix?", options: ["A type of graph", "A rectangular grid of numbers arranged in rows and columns", "A formula for solving equations"], answer: 1 },
    { question: "What is the size of a matrix with 2 rows and 3 columns?", options: ["3 × 2", "2 × 3", "6 × 1"], answer: 1 },
    { question: "In the matrix [[1, 2], [3, 4]], what is the element in row 2, column 1?", options: ["2", "4", "3"], answer: 2 },
  ],
  9: [
    { question: "Simplify: 3x + 5x", options: ["15x", "8x", "8x²"], answer: 1 },
    { question: "Expand: 2(x + 4)", options: ["2x + 4", "2x + 8", "x + 8"], answer: 1 },
    { question: "What is the value of x if 4x = 20?", options: ["4", "80", "5"], answer: 2 },
  ],
  10: [
    { question: "What does PEMDAS stand for?", options: [
      "Parentheses, Exponents, Multiplication, Division, Addition, Subtraction",
      "Plus, Equals, Minus, Divide, Add, Subtract",
      "Powers, Equations, Multiply, Divide, Add, Solve",
    ], answer: 0 },
    { question: "What do you solve FIRST in: 3 + 2 × 5?", options: ["3 + 2", "2 × 5", "5 × 3"], answer: 1 },
    { question: "What is 8 + 2 × (3 + 1)?", options: ["40", "16", "14"], answer: 1 },
  ],
  11: [
    { question: "What do all the exterior angles of ANY polygon add up to?", options: ["180°", "360°", "540°"], answer: 1 },
    { question: "What is the sum of interior angles in a triangle?", options: ["90°", "360°", "180°"], answer: 2 },
    { question: "A square has 4 sides. What do its interior angles add up to?", options: ["360°", "180°", "540°"], answer: 0 },
  ],
  12: [
    { question: "What do you call an angle that is less than 90°?", options: ["Obtuse angle", "Acute angle", "Reflex angle"], answer: 1 },
    { question: "What do you call an angle that is greater than 180°?", options: ["Reflex angle", "Obtuse angle", "Right angle"], answer: 0 },
    { question: "An angle measuring 120° is best described as…?", options: ["Acute", "Obtuse", "Reflex"], answer: 1 },
  ],
  13: [
    { question: "Which topic deals with shapes, areas, and volumes?", options: ["Algebra", "Geometry", "Statistics"], answer: 1 },
    { question: "Which topic focuses on collecting and analysing data?", options: ["Trigonometry", "Statistics & Probability", "Number Theory"], answer: 1 },
    { question: "Which topic uses sin, cos, and tan to find sides and angles of triangles?", options: ["Trigonometry", "Calculus", "Algebra"], answer: 0 },
  ],
  14: [
    { question: "Which operation should you perform first in 10 − 4 ÷ 2?", options: ["10 − 4", "4 ÷ 2", "It doesn't matter"], answer: 1 },
    { question: "What is 15% of 200?", options: ["20", "30", "15"], answer: 1 },
    { question: "Which of these is an even number?", options: ["57", "84", "91"], answer: 1 },
  ],
};

interface CompletionResult {
  xpEarned: number;
  previousStreak: number;
  newStreak: number;
  milestone: MilestoneTrigger | null;
}

async function handleQuizCompletion(score: number, totalQuestions: number): Promise<CompletionResult> {
  const user = auth.currentUser;
  if (!user) return { xpEarned: 0, previousStreak: 0, newStreak: 0, milestone: null };

  const xpEarned = Math.max(10, Math.round((score / totalQuestions) * 50));
  const userRef = doc(db, "users", user.uid);
  const completionRef = doc(collection(db, "users", user.uid, "completions"));

  let previousStreak = 0;
  let newStreak = 0;
  let milestone: MilestoneTrigger | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists()) return;

    const data = snap.data() as UserDoc;
    previousStreak = data.currentStreak;
    const localDate = getUserLocalDate(data.timezone);
    const streakResult = evaluateStreak(
      {
        currentStreak: data.currentStreak,
        longestStreak: data.longestStreak,
        lastCompletionDate: data.lastCompletionDate,
        streakFreezes: data.streakFreezes,
        lastFreezeUsedDate: data.lastFreezeUsedDate,
      },
      localDate,
      true,
    );

    newStreak = streakResult.currentStreak;
    milestone = getMilestoneTrigger(newStreak, data.lastSeenMilestone);

    const weeklyXpResult = applyWeeklyXpIncrement(
      { xpThisWeek: data.xpThisWeek, weekStartDate: data.weekStartDate, xpLastWeek: data.xpLastWeek },
      getCurrentWeekStartSGT(),
      xpEarned,
    );

    tx.update(userRef, {
      xpBalance: data.xpBalance + xpEarned,
      xpTotal: data.xpTotal + xpEarned,
      currentStreak: streakResult.currentStreak,
      longestStreak: streakResult.longestStreak,
      lastCompletionDate: streakResult.lastCompletionDate,
      streakFreezes: streakResult.streakFreezes,
      lastFreezeUsedDate: streakResult.lastFreezeUsedDate,
      xpThisWeek: weeklyXpResult.xpThisWeek,
      weekStartDate: weeklyXpResult.weekStartDate,
      xpLastWeek: weeklyXpResult.xpLastWeek,
    });

    tx.set(completionRef, {
      type: "quiz",
      score,
      totalQuestions,
      xpEarned,
      localDate,
      completedAt: serverTimestamp(),
    });
  });

  return { xpEarned, previousStreak, newStreak, milestone };
}

// entire quiz completion is one firestore transaction — user doc update 
// + completion record are atomic, no double-tap race

export default function QuizModal() {
  const { videoId, order } = useLocalSearchParams<{ videoId: string; order: string }>();
  const questions = quizzes[Number(order)] ?? quizzes[0];

  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CompletionResult | null>(null);
  const [showMilestone, setShowMilestone] = useState(false);
  const [streakText, setStreakText] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [batchSaved, setBatchSaved] = useState(false);
  const [hadWrongAnswer, setHadWrongAnswer] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // pre-fill bookmark state so an already-saved video shows as active
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    getSavedBatches(uid)
      .then((saved) => setBatchSaved(saved.some((b) => b.sourceVideoId === videoId)))
      .catch(() => {}); // non-critical: bookmark just won't pre-fill as active
  }, [videoId]);

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 1600);
  };

  const handleBookmark = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    if (batchSaved) {
      showToast("Already saved!");
      return;
    }
    try {
      await saveBatch(uid, questions, "manual", videoId ?? null);
      setBatchSaved(true);
      showToast("Saved for review!");
    } catch (e: any) {
      Alert.alert("Couldn't save questions", e.message ?? "Please try again.");
    }
  };

  const displayedStreak = useSharedValue(0);
  const flameScale = useSharedValue(1);

  useAnimatedReaction( //so we can update the displayed number as it animates
    () => Math.round(displayedStreak.value),
    (val, prev) => {
      if (val !== prev) runOnJS(setStreakText)(val);
    },
  );

  const startTickUp = useCallback((prev: number, next: number, ms: MilestoneTrigger | null) => {
    if (prev === next) {
      setStreakText(next);
      displayedStreak.value = next;
      if (ms) setShowMilestone(true);
      return;
    }
    setAnimating(true);
    displayedStreak.value = prev;
    displayedStreak.value = withTiming(next, { duration: 600 });
    flameScale.value = withSequence(
      withTiming(1.3, { duration: 300 }),
      withTiming(1, { duration: 300 }),
    );
    setTimeout(() => {
      setAnimating(false);
      if (ms) setShowMilestone(true);
    }, 700);
  }, [displayedStreak, flameScale]);

  useEffect(() => {
    if (finished && result) {
      startTickUp(result.previousStreak, result.newStreak, result.milestone);
    }
  }, [finished, result, startTickUp]);

  const flameAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: flameScale.value }],
  }));

  const handleSelect = (index: number) => {
    if (selected !== null) return;
    setSelected(index);
    if (index === questions[current].answer) {
      setScore(score + 1);
    } else {
      setHadWrongAnswer(true);
    }
  };

  const handleNext = async () => {
    if (current < questions.length - 1) {
      setCurrent(current + 1);
      setSelected(null);
    } else {
      setSubmitting(true);
      const uid = auth.currentUser?.uid;
      if (uid && hadWrongAnswer) {
        // whole batch gets saved if any question was missed, not just the missed one
        saveBatch(uid, questions, "wrong", videoId ?? null)
          .then(() => setBatchSaved(true))
          .catch(() => {}); // non-critical, shouldn't block seeing results
      }
      try {
        const res = await handleQuizCompletion(score, questions.length);
        setResult(res);
      } catch (e: any) {
        Alert.alert("Error saving progress", e.message);
        setResult({ xpEarned: 0, previousStreak: 0, newStreak: 0, milestone: null });
      }
      setSubmitting(false);
      setFinished(true);
    }
  };

  // skip: user taps during animation → cancel, 
  // jump to final state, show milestone immediately 
  // if applicable
  const handleDone = () => {
    if (animating) {
      cancelAnimation(displayedStreak);
      cancelAnimation(flameScale);
      displayedStreak.value = result?.newStreak ?? 0;
      flameScale.value = 1;
      setStreakText(result?.newStreak ?? 0);
      setAnimating(false);
      if (result?.milestone) {
        setShowMilestone(true);
        return;
      }
    }
    router.back();
  };

  if (finished && result) {
    return (
      <View style={styles.container}>
        {showMilestone && result.milestone && (
          <MilestoneCelebration
            visible
            milestone={result.milestone.milestone}
            currentStreak={result.milestone.currentStreak}
            displayName={auth.currentUser?.displayName ?? null}
            onDismiss={async () => {
              setShowMilestone(false);
              if (auth.currentUser) {
                await dismissMilestone(auth.currentUser.uid, result.newStreak);
              }
              router.back();
            }}
          />
        )}
        <Text style={styles.scoreTitle}>Quiz Complete!</Text>
        <Text style={styles.scoreText}>{score} / {questions.length}</Text>
        {result.xpEarned > 0 && <Text style={styles.xpText}>+{result.xpEarned} XP</Text>}

        <View style={styles.streakRow}>
          <Animated.View style={flameAnimStyle}>
            <Ionicons name="flame" size={28} color="#ff9800" />
          </Animated.View>
          <Text style={styles.streakValue}>{streakText}</Text>
          <Text style={styles.streakSuffix}>day streak</Text>
        </View>

        {!showMilestone && (
          <TouchableOpacity style={styles.doneButton} onPress={handleDone}>
            <Text style={styles.doneButtonText}>
              {animating ? "Skip" : "Back to Feed"}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  const q = questions[current];

  return (
    <View style={styles.container}>
      {toastMessage && (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toastMessage}</Text>
        </View>
      )}

      <Text style={styles.progress}>Question {current + 1} of {questions.length}</Text>

      <View style={styles.questionRow}>
        <Text style={[styles.question, styles.questionFlex]}>{q.question}</Text>
        <TouchableOpacity
          style={[styles.bookmarkButton, batchSaved && styles.bookmarkButtonActive]}
          onPress={handleBookmark}
        >
          <Text style={styles.bookmarkIcon}>🔖</Text>
        </TouchableOpacity>
      </View>

      {q.options.map((option, index) => {
        let bg = "#1a1a1a";
        if (selected !== null) {
          if (index === q.answer) bg = "#4caf50";
          else if (index === selected) bg = "#f44336";
        }
        return (
          <TouchableOpacity
            key={index}
            style={[styles.option, { backgroundColor: bg }]}
            onPress={() => handleSelect(index)}
          >
            <Text style={styles.optionText}>{option}</Text>
          </TouchableOpacity>
        );
      })}

      {selected !== null && (
        <TouchableOpacity
          style={[styles.nextButton, submitting && { opacity: 0.5 }]}
          onPress={handleNext}
          disabled={submitting}
        >
          <Text style={styles.nextButtonText}>
            {current < questions.length - 1 ? "Next →" : submitting ? "Saving..." : "See Results"}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a", padding: 24, justifyContent: "center" },
  progress: { color: "#888", fontSize: 14, textAlign: "center", marginBottom: 8 },
  question: { color: "#fff", fontSize: 20, fontWeight: "bold", textAlign: "center", marginBottom: 24 },
  questionRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  questionFlex: { flex: 1 },
  bookmarkButton: {
    width: 36, height: 36, borderRadius: 18,
    justifyContent: "center", alignItems: "center",
    borderWidth: 1, borderColor: "#333", backgroundColor: "#1a1a1a",
  },
  bookmarkButtonActive: { borderColor: "#8bc34a", backgroundColor: "#8bc34a33" },
  bookmarkIcon: { fontSize: 16 },
  toast: {
    position: "absolute", top: 12, alignSelf: "center",
    backgroundColor: "#1a1a1a", borderWidth: 1, borderColor: "#8bc34a",
    borderRadius: 20, paddingVertical: 8, paddingHorizontal: 16, zIndex: 10,
  },
  toastText: { color: "#8bc34a", fontSize: 13, fontWeight: "600" },
  option: {
    padding: 16, borderRadius: 10, marginBottom: 10,
    borderWidth: 1, borderColor: "#333",
  },
  optionText: { color: "#fff", fontSize: 16 },
  nextButton: {
    backgroundColor: "#8bc34a", padding: 16,
    borderRadius: 10, alignItems: "center", marginTop: 16,
  },
  nextButtonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  scoreTitle: { color: "#fff", fontSize: 28, fontWeight: "bold", textAlign: "center" },
  scoreText: { color: "#8bc34a", fontSize: 48, fontWeight: "bold", textAlign: "center", marginVertical: 16 },
  xpText: { color: "#ffd700", fontSize: 22, fontWeight: "bold", textAlign: "center", marginBottom: 8 },
  streakRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 8, marginTop: 16, marginBottom: 24,
  },
  streakValue: { color: "#ff9800", fontSize: 28, fontWeight: "bold" },
  streakSuffix: { color: "#888", fontSize: 16 },
  doneButton: {
    backgroundColor: "#8bc34a", padding: 16,
    borderRadius: 10, alignItems: "center", marginTop: 16,
  },
  doneButtonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
});
