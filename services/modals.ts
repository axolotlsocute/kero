import type { UserDoc } from "./firestore";
import { getCurrentWeekStartSGT } from "./date-utils";

export const MILESTONES = [3, 7, 14, 30, 50, 100, 365] as const;

export const MILESTONE_CONFIG: Record<number, { headline: string; glowColor: string }> = {
  3: { headline: "3 days! You're on a roll", glowColor: "#8bc34a" },
  7: { headline: "7-day streak! A full week", glowColor: "#C0C0C0" },
  14: { headline: "14 days! Two weeks strong", glowColor: "#FFD700" },
  30: { headline: "30 days! That's habit territory", glowColor: "#FFD700" },
  50: { headline: "50 DAYS! Halfway to 100", glowColor: "#E5A100" },
  100: { headline: "100 DAYS.", glowColor: "#FF6B35" },
  365: { headline: "365 DAYS — ONE FULL YEAR", glowColor: "#FF1744" },
}; //7 milestones total tell me these headlines are not fire

export interface StreakSavedTrigger {
  freezesUsed: number;
  currentStreak: number;
}

export interface HeartbreakTrigger {
  previousStreak: number;
}

export interface MilestoneTrigger {
  milestone: number;
  currentStreak: number;
}

export interface ModalTriggers {
  streakSaved: StreakSavedTrigger | null;
  heartbreak: HeartbreakTrigger | null;
  milestone: MilestoneTrigger | null;
}

/// normalizes Date, Timestamp
// Handles null for pending serverTimestamp() writes.
function toMs(val: Date | { toDate: () => Date } | { seconds: number } | null | undefined): number {
  if (!val) return 0;
  if (val instanceof Date) return val.getTime();
  if (typeof (val as any).toDate === "function") return (val as any).toDate().getTime();
  if (typeof (val as any).seconds === "number") {
    return (val as any).seconds * 1000 + Math.floor(((val as any).nanoseconds || 0) / 1e6);
  }
  return 0;
}

export function getMilestoneTrigger(currentStreak: number, lastSeenMilestone: number): MilestoneTrigger | null {
  for (let i = MILESTONES.length - 1; i >= 0; i--) {
    const m = MILESTONES[i];
    if (currentStreak >= m && m > lastSeenMilestone) {
      return { milestone: m, currentStreak };
    }
  }
  return null;
} //only biggest milestone

export function getWeeklyRecapTrigger(userDoc: UserDoc): { xpLastWeek: number } | null {
  if (userDoc.xpLastWeek > 0 && userDoc.lastWeekRecapShownAt < getCurrentWeekStartSGT()) {
    return { xpLastWeek: userDoc.xpLastWeek };
  }
  return null;
}

export function getModalTriggers(userDoc: UserDoc): ModalTriggers {
  let heartbreak: HeartbreakTrigger | null = null;
  let streakSaved: StreakSavedTrigger | null = null;
  let milestone: MilestoneTrigger | null = null;

  const lostAtMs = toMs(userDoc.streakLostAt);
  if (lostAtMs > 0) {
    const seenMs = toMs(userDoc.lastSeenStreakLossAt);
    if (lostAtMs > seenMs) {
      heartbreak = { previousStreak: userDoc.streakLostPrevious || 0 };
    }
  } // priority gate: if heartbreak is active, 
  // skip milestone and streak-saved. 
  // heartbreak is always the most important modal

  if (!heartbreak) {
    milestone = getMilestoneTrigger(userDoc.currentStreak, userDoc.lastSeenMilestone);

    const freezeDate = userDoc.lastFreezeUsedDate;
    if (freezeDate) {
      const seenMs = toMs(userDoc.lastSeenFreezeUseAt);
      if (seenMs === 0) {
        streakSaved = {
          freezesUsed: userDoc.freezesConsumedLastEval || 1,
          currentStreak: userDoc.currentStreak,
        };
      } else {
        const seenDateStr = new Date(seenMs).toISOString().slice(0, 10);
        if (freezeDate > seenDateStr) {
          streakSaved = {
            freezesUsed: userDoc.freezesConsumedLastEval || 1,
            currentStreak: userDoc.currentStreak,
          };
        }
      }
    }
  }

  return { streakSaved, heartbreak, milestone };
}
