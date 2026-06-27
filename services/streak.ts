import { daysBetween, addDaysToDate } from "./date-utils";

export interface StreakInput {
  currentStreak: number;
  longestStreak: number;
  lastCompletionDate: string | null;
  streakFreezes: number;
  lastFreezeUsedDate: string | null;
}

export interface LossEvent {
  previousStreak: number;
  occurredAt: string;
}

export interface StreakResult {
  currentStreak: number;
  longestStreak: number;
  lastCompletionDate: string | null;
  streakFreezes: number;
  lastFreezeUsedDate: string | null;
  freezesConsumed: number;
  lossEvent: LossEvent | null;
  streakIncremented: boolean;
  changed: boolean;
}

// completingToday only gates the streak increment — it does NOT change 
// which branches run. same function for quiz completion and app-open eval
export function evaluateStreak(
  state: StreakInput,
  today: string,
  completingToday: boolean, 
): StreakResult {
  let {
    currentStreak,
    longestStreak, 
    lastCompletionDate,
    streakFreezes,
    lastFreezeUsedDate,
  } = state;
  let freezesConsumed = 0;
  let lossEvent: LossEvent | null = null;
  let streakIncremented = false;

  if (lastCompletionDate === null) {
    if (completingToday) {
      currentStreak = 1;
      longestStreak = Math.max(longestStreak, 1);
      lastCompletionDate = today; 
      streakIncremented = true;
    }
  } else if (lastCompletionDate === today) {
    // Same-day repeat — no streak change
  } else {
    const gap = daysBetween(lastCompletionDate, today); 

    if (gap < 0) {
      // clock went backwards (timezone shift) — treat as same-day, no change
    } else if (gap === 1) {
      if (completingToday) {
        currentStreak += 1;
        longestStreak = Math.max(longestStreak, currentStreak);
        lastCompletionDate = today;
        streakIncremented = true;
      }
    } else {
      // gap >= 2 → at least 1 missed day
      const missedDays = gap - 1;
      const freezesToUse = Math.min(missedDays, streakFreezes);
      freezesConsumed = freezesToUse;
      streakFreezes -= freezesToUse;

      if (freezesToUse >= missedDays) {
        // freezes fully cover the gap — advance lastCompletionDate to yesterday
        lastCompletionDate = addDaysToDate(today, -1);
        lastFreezeUsedDate = today;
        if (completingToday) {
          currentStreak += 1;
          longestStreak = Math.max(longestStreak, currentStreak);
          lastCompletionDate = today; 
          streakIncremented = true; 
        }
      } else { 
        // Insufficient freezes = streak lost
        if (currentStreak > 0) {
          lossEvent = { previousStreak: currentStreak, occurredAt: today };
        } 
        if (freezesToUse > 0) {
          lastFreezeUsedDate = today;
        }
        currentStreak = 0; 
        if (completingToday) {
          currentStreak = 1;
          longestStreak = Math.max(longestStreak, 1);
          lastCompletionDate = today;
          streakIncremented = true;
        }
      }
    }
  }

  const changed =
    currentStreak !== state.currentStreak ||
    longestStreak !== state.longestStreak ||
    lastCompletionDate !== state.lastCompletionDate ||
    streakFreezes !== state.streakFreezes ||
    lastFreezeUsedDate !== state.lastFreezeUsedDate;
    
  return {
    currentStreak,
    longestStreak, 
    lastCompletionDate,
    streakFreezes,
    lastFreezeUsedDate, 
    freezesConsumed,
    lossEvent,
    streakIncremented,
    changed, 
  };
}
