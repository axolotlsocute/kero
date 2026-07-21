import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../services/firebase";
import {
  subscribeToUserDoc,
  dismissStreakLoss,
  dismissFreezeSave,
  dismissMilestone,
  dismissWeeklyRecap,
  type UserDoc,
} from "../services/firestore";
import {
  getEvaluationStatus,
  subscribeToEvaluationStatus,
} from "../services/evaluation-gate";
import { getModalTriggers, getWeeklyRecapTrigger } from "../services/modals";
import HeartbreakModal from "./heartbreak-modal";
import StreakSavedModal from "./streak-saved-modal";
import MilestoneCelebration from "./milestone-celebration";
import WeeklyRecapModal from "./weekly-recap-modal";

export default function StreakModals() {
  const [userDoc, setUserDoc] = useState<UserDoc | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [evaluationDone, setEvaluationDone] = useState(
    () => getEvaluationStatus() === "complete",
  );

  useEffect(() => {
    return subscribeToEvaluationStatus((status) => {
      setEvaluationDone(status === "complete");
    });
  }, []);

  useEffect(() => {
    let unsubFirestore: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      unsubFirestore?.();
      unsubFirestore = undefined;
      setDismissed(new Set());
      if (user) {
        setUid(user.uid);
        unsubFirestore = subscribeToUserDoc(user.uid, setUserDoc);
      } else {
        setUid(null);
        setUserDoc(null);
      }
    });
    return () => {
      unsubAuth();
      unsubFirestore?.();
    };
  }, []);

  if (!userDoc || !uid || !evaluationDone) return null;
// safety check: need userDoc and 
// uid and evaluation complete before computing any triggers
  const triggers = getModalTriggers(userDoc);
  const recapTrigger = getWeeklyRecapTrigger(userDoc);
// priority: heartbreak blocks milestone FIXED!!!!!!!!!!!!!!
  const showHeartbreak = triggers.heartbreak !== null && !dismissed.has("heartbreak");
  const showMilestone = triggers.milestone !== null && !dismissed.has("milestone") && !showHeartbreak;
  const showSaved = triggers.streakSaved !== null && !dismissed.has("saved") && !showHeartbreak && !showMilestone;
// weekly recap is strictly lowest priority — suppressed behind all three existing modals
  const showRecap = recapTrigger !== null && !dismissed.has("recap") && !showHeartbreak && !showMilestone && !showSaved;

  const addDismissed = (key: string) => setDismissed((prev) => new Set(prev).add(key));

  return (
    <>
      <HeartbreakModal
        visible={showHeartbreak}
        previousStreak={triggers.heartbreak?.previousStreak ?? 0}
        onDismiss={async () => {
          addDismissed("heartbreak");
          await dismissStreakLoss(uid);
        }}
      />
      <MilestoneCelebration
        visible={showMilestone}
        milestone={triggers.milestone?.milestone ?? 3}
        currentStreak={triggers.milestone?.currentStreak ?? 0}
        displayName={userDoc.displayName}
        onDismiss={async () => {
          addDismissed("milestone");
          await dismissMilestone(uid, userDoc.currentStreak);
        }}
      />
      <StreakSavedModal
        visible={showSaved}
        freezesUsed={triggers.streakSaved?.freezesUsed ?? 1}
        currentStreak={triggers.streakSaved?.currentStreak ?? 0}
        onDismiss={async () => {
          addDismissed("saved");
          await dismissFreezeSave(uid);
        }}
      />
      <WeeklyRecapModal
        visible={showRecap}
        xpLastWeek={recapTrigger?.xpLastWeek ?? 0}
        onDismiss={async () => {
          addDismissed("recap");
          await dismissWeeklyRecap(uid);
        }}
      />
    </>
  );
}
