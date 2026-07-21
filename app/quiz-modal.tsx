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
import MilestoneCelebration from "../components/milestone-celebration";

const quizzes: any = {
  local_1: [
    { question: "What is the approximate value of pi (π)?", options: ["2.14159", "3.14159", "4.14159"], answer: 1 },
    { question: "What is the name of the line that cuts a circle exactly in half?", options: ["Radius", "Diameter", "Tangent"], answer: 1 },
    { question: "Why is pi approximately 3.14?", options: [
      "It is the number of radii that fit around a circle",
      "It is the number of diameters that make up the circumference of a circle",
      "It is a randomly chosen constant",
    ], answer: 1 },
  ],
  local_2: [
    { question: "What is a digon?", options: ["A polygon with two sides", "A polygon with two right angles", "A three-dimensional shape with two faces"], answer: 0 },
    { question: "Where can digons actually exist?", options: ["Only in flat (Euclidean) geometry", "In spherical geometry", "They cannot exist anywhere"], answer: 1 },
    { question: "Which of the following is correct?", options: [
      "Hexagon has 5 sides, pentagon has 6 sides, square has 4 sides",
      "Hexagon has 6 sides, pentagon has 5 sides, square has 4 sides",
      "Hexagon has 6 sides, pentagon has 4 sides, square has 5 sides",
    ], answer: 1 },
  ],
  local_3: [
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
  local_4: [
    { question: "What is a prime number?", options: ["A number divisible only by 1 and itself", "Any odd number greater than 1", "A number with exactly three divisors"], answer: 0 },
    { question: "What are the first three prime numbers?", options: ["1, 2, 3", "2, 3, 5", "3, 5, 7"], answer: 1 },
    { question: "Are there more prime numbers between 1–50 or 59–100?", options: ["1–50", "59–100", "The same amount in both"], answer: 0 },
  ],
  local_5: [
    { question: "Given a rectangle with height 10 and width 4, what is the area?", options: ["14", "40", "20"], answer: 1 },
    { question: "The rectangle becomes a cuboid with height 10, width 4, length 5. What is the volume?", options: ["200", "120", "100"], answer: 0 },
    { question: "What is the area of a circle with radius 10?", options: ["10π", "20π", "100π"], answer: 2 },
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
      { xpThisWeek: data.xpThisWeek, weekStartDate: data.weekStartDate },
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
  const { videoId } = useLocalSearchParams<{ videoId: string }>();
  const questions = quizzes[videoId] ?? quizzes.local_1;

  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CompletionResult | null>(null);
  const [showMilestone, setShowMilestone] = useState(false);
  const [streakText, setStreakText] = useState(0);
  const [animating, setAnimating] = useState(false);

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
    }
  };

  const handleNext = async () => {
    if (current < questions.length - 1) {
      setCurrent(current + 1);
      setSelected(null);
    } else {
      setSubmitting(true);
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
      <Text style={styles.progress}>Question {current + 1} of {questions.length}</Text>
      <Text style={styles.question}>{q.question}</Text>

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
