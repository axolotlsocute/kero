import { useEffect } from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { onAuthStateChanged } from "firebase/auth";
import { doc, updateDoc, Timestamp } from "firebase/firestore";
import { auth, db } from "../services/firebase";
import {
  ensureUserDoc,
  getUserDoc,
  updateUserTimezone,
  updateUserDisplayName,
} from "../services/firestore";
import { getUserLocalDate } from "../services/date-utils";
import { evaluateStreak } from "../services/streak";
import { evaluateWeeklyResetOnOpenIO } from "../services/leaderboard";
import { setEvaluationComplete, resetEvaluation } from "../services/evaluation-gate";
import { router } from "expo-router";
// evaluateStreakOnOpen: lazy eval on app open. reads doc, checks 
// for missed days, writes loss/freeze events. no cron needed
async function evaluateStreakOnOpen(uid: string) {
  const userDoc = await getUserDoc(uid);
  if (!userDoc || !userDoc.lastCompletionDate) return;

  const today = getUserLocalDate(userDoc.timezone);
  const result = evaluateStreak(
    {
      currentStreak: userDoc.currentStreak,
      longestStreak: userDoc.longestStreak,
      lastCompletionDate: userDoc.lastCompletionDate,
      streakFreezes: userDoc.streakFreezes,
      lastFreezeUsedDate: userDoc.lastFreezeUsedDate,
    },
    today,
    false,
  );

  if (result.changed) {
    const updates: Record<string, any> = {
      currentStreak: result.currentStreak,
      longestStreak: result.longestStreak,
      lastCompletionDate: result.lastCompletionDate,
      streakFreezes: result.streakFreezes,
    };
    if (result.lossEvent) {
      updates.streakLostAt = Timestamp.now();
      updates.streakLostPrevious = result.lossEvent.previousStreak;
      updates.lastFreezeUsedDate = null;
      updates.freezesConsumedLastEval = 0;
    } else if (result.freezesConsumed > 0) {
      updates.lastFreezeUsedDate = result.lastFreezeUsedDate;
      updates.freezesConsumedLastEval = result.freezesConsumed;
    } // loss branch: clears save-event fields so stale 
    // freeze-save modals don't fire after a loss
    await updateDoc(doc(db, "users", uid), updates);
  }
}

export default function Index() {
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      resetEvaluation(); // resetEvaluation on EVERY auth change
      if (user) {
        await ensureUserDoc(user.uid, user.displayName ?? null);
        await updateUserTimezone(user.uid);
        await updateUserDisplayName(user.uid, user.displayName ?? null);
        try {
          await evaluateStreakOnOpen(user.uid);
          await evaluateWeeklyResetOnOpenIO(user.uid);
        } finally {
          setEvaluationComplete();
        }
        router.replace("/(tabs)/feed");
      } else {
        router.replace("/(auth)/login");
      }
    });
    return unsubscribe;
  }, []);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#8bc34a" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#0a0a0a" },
});