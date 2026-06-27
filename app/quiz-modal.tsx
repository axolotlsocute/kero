import { router } from "expo-router";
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
import { getUserLocalDate } from "../services/date-utils";
import { evaluateStreak } from "../services/streak";
import { getMilestoneTrigger, type MilestoneTrigger } from "../services/modals";
import { dismissMilestone, type UserDoc } from "../services/firestore";
import MilestoneCelebration from "../components/milestone-celebration";

const questions = [
  {
    question: "What is the approximate value of pi (π)?",
    options: ["2.14159", "3.14159", "4.14159", "3.41592"],
    answer: 1,
  },
  {
    question: "What is the name of the line that cuts a circle exactly in half?",
    options: ["Radius", "Chord", "Diameter", "Tangent"],
    answer: 2,
  },
  {
    question: "Why is pi approximately 3.14?",
    options: [
      "It is the number of radii that fit around a circle",
      "It is the number of diameters that make up the circumference of a circle",
      "It is the ratio of a circle's area to its radius",
      "It is a randomly chosen constant",
    ],
    answer: 1,
  },
];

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

    tx.update(userRef, {
      xpBalance: data.xpBalance + xpEarned,
      xpTotal: data.xpTotal + xpEarned,
      currentStreak: streakResult.currentStreak,
      longestStreak: streakResult.longestStreak,
      lastCompletionDate: streakResult.lastCompletionDate,
      streakFreezes: streakResult.streakFreezes,
      lastFreezeUsedDate: streakResult.lastFreezeUsedDate,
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
