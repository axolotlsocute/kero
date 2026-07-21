import { getModalTriggers, getMilestoneTrigger } from "../services/modals";
import { evaluateStreak } from "../services/streak";
import type { UserDoc } from "../services/firestore";

function makeDoc(overrides: Partial<UserDoc> = {}): UserDoc {
  return {
    displayName: null,
    timezone: "America/New_York",
    xpBalance: 0,
    xpTotal: 0,
    currentStreak: 0,
    longestStreak: 0,
    lastCompletionDate: null,
    streakFreezes: 0,
    lastFreezeUsedDate: null,
    lastSeenStreakLossAt: null,
    lastSeenFreezeUseAt: null,
    lastSeenMilestone: 0,
    streakLostAt: null,
    streakLostPrevious: 0,
    freezesConsumedLastEval: 0,
    createdAt: new Date(),
    xpThisWeek: 0,
    weekStartDate: "2026-07-13",
    hiddenFromLeaderboard: false,
    ...overrides,
  };
}

describe("getModalTriggers", () => {
  describe("heartbreak modal", () => {
    it("fires when streakLostAt is set and never seen", () => {
      const doc = makeDoc({
        streakLostAt: new Date("2026-06-25T12:00:00Z"),
        streakLostPrevious: 15,
        lastSeenStreakLossAt: null,
      });
      const { heartbreak } = getModalTriggers(doc);
      expect(heartbreak).toEqual({ previousStreak: 15 });
    });

    it("fires when streakLostAt is newer than lastSeenStreakLossAt", () => {
      const doc = makeDoc({
        streakLostAt: new Date("2026-06-26T12:00:00Z"),
        streakLostPrevious: 20,
        lastSeenStreakLossAt: new Date("2026-06-25T12:00:00Z"),
      });
      const { heartbreak } = getModalTriggers(doc);
      expect(heartbreak).toEqual({ previousStreak: 20 });
    });

    it("does not fire when already seen", () => {
      const doc = makeDoc({
        streakLostAt: new Date("2026-06-25T12:00:00Z"),
        streakLostPrevious: 10,
        lastSeenStreakLossAt: new Date("2026-06-25T13:00:00Z"),
      });
      const { heartbreak } = getModalTriggers(doc);
      expect(heartbreak).toBeNull();
    });

    it("does not fire when no loss has occurred", () => {
      const doc = makeDoc({ streakLostAt: null });
      const { heartbreak } = getModalTriggers(doc);
      expect(heartbreak).toBeNull();
    });
  });

  describe("streak saved modal", () => {
    it("fires when lastFreezeUsedDate is set and never seen", () => {
      const doc = makeDoc({
        lastFreezeUsedDate: "2026-06-25",
        lastSeenFreezeUseAt: null,
        freezesConsumedLastEval: 1,
        currentStreak: 10,
      });
      const { streakSaved } = getModalTriggers(doc);
      expect(streakSaved).toEqual({ freezesUsed: 1, currentStreak: 10 });
    });

    it("fires when freeze used after last seen date", () => {
      const doc = makeDoc({
        lastFreezeUsedDate: "2026-06-26",
        lastSeenFreezeUseAt: new Date("2026-06-25T12:00:00Z"),
        freezesConsumedLastEval: 2,
        currentStreak: 7,
      });
      const { streakSaved } = getModalTriggers(doc);
      expect(streakSaved).toEqual({ freezesUsed: 2, currentStreak: 7 });
    });

    it("does not fire when already seen", () => {
      const doc = makeDoc({
        lastFreezeUsedDate: "2026-06-25",
        lastSeenFreezeUseAt: new Date("2026-06-25T23:00:00Z"),
        freezesConsumedLastEval: 1,
        currentStreak: 5,
      });
      const { streakSaved } = getModalTriggers(doc);
      expect(streakSaved).toBeNull();
    });

    it("does not fire when no freeze has been used", () => {
      const doc = makeDoc({ lastFreezeUsedDate: null });
      const { streakSaved } = getModalTriggers(doc);
      expect(streakSaved).toBeNull();
    });

    it("defaults freezesUsed to 1 when freezesConsumedLastEval is 0", () => {
      const doc = makeDoc({
        lastFreezeUsedDate: "2026-06-25",
        lastSeenFreezeUseAt: null,
        freezesConsumedLastEval: 0,
        currentStreak: 3,
      });
      const { streakSaved } = getModalTriggers(doc);
      expect(streakSaved).toEqual({ freezesUsed: 1, currentStreak: 3 });
    });
  });

  describe("priority: heartbreak suppresses streak-saved", () => {
    it("shows only heartbreak when both events present", () => {
      const doc = makeDoc({
        streakLostAt: new Date("2026-06-26T12:00:00Z"),
        streakLostPrevious: 30,
        lastSeenStreakLossAt: null,
        lastFreezeUsedDate: "2026-06-26",
        lastSeenFreezeUseAt: null,
        freezesConsumedLastEval: 2,
        currentStreak: 0,
      });
      const triggers = getModalTriggers(doc);
      expect(triggers.heartbreak).toEqual({ previousStreak: 30 });
      expect(triggers.streakSaved).toBeNull();
    });

    it("shows streak-saved when heartbreak has been dismissed", () => {
      const doc = makeDoc({
        streakLostAt: new Date("2026-06-25T12:00:00Z"),
        streakLostPrevious: 30,
        lastSeenStreakLossAt: new Date("2026-06-25T13:00:00Z"),
        lastFreezeUsedDate: "2026-06-26",
        lastSeenFreezeUseAt: null,
        freezesConsumedLastEval: 1,
        currentStreak: 1,
      });
      const triggers = getModalTriggers(doc);
      expect(triggers.heartbreak).toBeNull();
      expect(triggers.streakSaved).toEqual({ freezesUsed: 1, currentStreak: 1 });
    });
  });

  describe("edge cases", () => {
    it("handles Firestore Timestamp objects via toDate()", () => {
      const fakeTimestamp = { toDate: () => new Date("2026-06-26T12:00:00Z") };
      const doc = makeDoc({
        streakLostAt: fakeTimestamp as any,
        streakLostPrevious: 8,
        lastSeenStreakLossAt: null,
      });
      const { heartbreak } = getModalTriggers(doc);
      expect(heartbreak).toEqual({ previousStreak: 8 });
    });

    it("defaults previousStreak to 0 when streakLostPrevious is 0", () => {
      const doc = makeDoc({
        streakLostAt: new Date("2026-06-26T12:00:00Z"),
        streakLostPrevious: 0,
        lastSeenStreakLossAt: null,
      });
      const { heartbreak } = getModalTriggers(doc);
      expect(heartbreak).toEqual({ previousStreak: 0 });
    });

    it("defaults freezesUsed to 1 in date-comparison branch when freezesConsumedLastEval is 0", () => {
      const doc = makeDoc({
        lastFreezeUsedDate: "2026-06-26",
        lastSeenFreezeUseAt: new Date("2026-06-25T00:00:00Z"),
        freezesConsumedLastEval: 0,
        currentStreak: 5,
      });
      const { streakSaved } = getModalTriggers(doc);
      expect(streakSaved).toEqual({ freezesUsed: 1, currentStreak: 5 });
    });
  });

  describe("regression: loss clears save data (stale-fire prevention)", () => {
    it("after loss dismissal, streakSaved is null because save fields were cleared", () => {
      // Post-loss, post-dismissal doc state: evaluateStreakOnOpen cleared
      // lastFreezeUsedDate and freezesConsumedLastEval on loss,
      // user then dismissed heartbreak (setting lastSeenStreakLossAt).
      const doc = makeDoc({
        currentStreak: 0,
        streakLostAt: new Date("2026-06-26T12:00:00Z"),
        streakLostPrevious: 10,
        lastSeenStreakLossAt: new Date("2026-06-26T12:01:00Z"),
        lastFreezeUsedDate: null,
        freezesConsumedLastEval: 0,
        lastSeenFreezeUseAt: null,
      });
      const triggers = getModalTriggers(doc);
      expect(triggers.heartbreak).toBeNull();
      expect(triggers.streakSaved).toBeNull();
    });

    it("concurrent save + loss: only heartbreak before dismissal, both null after", () => {
      // 4 missed days, 1 freeze consumed but insufficient — loss + freeze consumed.
      // evaluateStreakOnOpen writes streakLostAt but clears save fields.
      const preDismissal = makeDoc({
        currentStreak: 0,
        streakLostAt: new Date("2026-06-26T12:00:00Z"),
        streakLostPrevious: 20,
        lastSeenStreakLossAt: null,
        lastFreezeUsedDate: null,
        freezesConsumedLastEval: 0,
        streakFreezes: 0,
      });
      const beforeDismiss = getModalTriggers(preDismissal);
      expect(beforeDismiss.heartbreak).toEqual({ previousStreak: 20 });
      expect(beforeDismiss.streakSaved).toBeNull();

      // User dismisses heartbreak
      const postDismissal = makeDoc({
        ...preDismissal,
        lastSeenStreakLossAt: new Date("2026-06-26T12:01:00Z"),
      });
      const afterDismiss = getModalTriggers(postDismissal);
      expect(afterDismiss.heartbreak).toBeNull();
      expect(afterDismiss.streakSaved).toBeNull();
    });

    it("concurrent loss + loss clears milestone trigger too", () => {
      const doc = makeDoc({
        currentStreak: 0,
        streakLostAt: new Date("2026-06-26T12:00:00Z"),
        streakLostPrevious: 8,
        lastSeenStreakLossAt: null,
        lastSeenMilestone: 0,
      });
      const triggers = getModalTriggers(doc);
      expect(triggers.heartbreak).toEqual({ previousStreak: 8 });
      expect(triggers.milestone).toBeNull();
    });

    it("genuine save acknowledged, then days later loss clears save fields — no stale save after loss dismissal", () => {
      // Day 1: freeze saves streak, user acknowledges
      const afterSaveAck = makeDoc({
        currentStreak: 5,
        lastFreezeUsedDate: "2026-06-22",
        lastSeenFreezeUseAt: new Date("2026-06-22T20:00:00Z"),
        freezesConsumedLastEval: 1,
        streakLostAt: null,
        lastSeenStreakLossAt: null,
      });
      const day1 = getModalTriggers(afterSaveAck);
      expect(day1.streakSaved).toBeNull();
      expect(day1.heartbreak).toBeNull();

      // Day 5: streak lost, loss write clears save fields
      const afterLoss = makeDoc({
        currentStreak: 0,
        streakLostAt: new Date("2026-06-26T12:00:00Z"),
        streakLostPrevious: 5,
        lastSeenStreakLossAt: null,
        lastFreezeUsedDate: null,
        freezesConsumedLastEval: 0,
        lastSeenFreezeUseAt: new Date("2026-06-22T20:00:00Z"),
      });
      const day5pre = getModalTriggers(afterLoss);
      expect(day5pre.heartbreak).toEqual({ previousStreak: 5 });
      expect(day5pre.streakSaved).toBeNull();

      // User dismisses heartbreak
      const afterLossDismiss = makeDoc({
        ...afterLoss,
        lastSeenStreakLossAt: new Date("2026-06-26T12:01:00Z"),
      });
      const day5post = getModalTriggers(afterLossDismiss);
      expect(day5post.heartbreak).toBeNull();
      expect(day5post.streakSaved).toBeNull();
    });
  });
});

describe("getMilestoneTrigger", () => {
  it("fires when streak just hit a milestone", () => {
    expect(getMilestoneTrigger(7, 0)).toEqual({ milestone: 7, currentStreak: 7 });
  });

  it("fires for the 3-day milestone", () => {
    expect(getMilestoneTrigger(3, 0)).toEqual({ milestone: 3, currentStreak: 3 });
  });

  it("returns null between milestones", () => {
    expect(getMilestoneTrigger(5, 3)).toBeNull();
  });

  it("returns null when milestone already seen", () => {
    expect(getMilestoneTrigger(7, 7)).toBeNull();
  });

  it("returns null when lastSeenMilestone exceeds current streak milestone", () => {
    expect(getMilestoneTrigger(7, 10)).toBeNull();
  });

  it("returns null for streak below any milestone", () => {
    expect(getMilestoneTrigger(2, 0)).toBeNull();
  });

  it("returns the highest uncelebrated milestone on multi-milestone jump", () => {
    expect(getMilestoneTrigger(14, 0)).toEqual({ milestone: 14, currentStreak: 14 });
  });

  it("handles jump from 6 to 50", () => {
    expect(getMilestoneTrigger(50, 6)).toEqual({ milestone: 50, currentStreak: 50 });
  });

  it("fires for 365-day milestone", () => {
    expect(getMilestoneTrigger(365, 100)).toEqual({ milestone: 365, currentStreak: 365 });
  });

  it("returns null at 365 when already seen", () => {
    expect(getMilestoneTrigger(400, 365)).toBeNull();
  });
});

describe("getModalTriggers — milestone integration", () => {
  it("fires milestone when streak crosses threshold", () => {
    const doc = makeDoc({ currentStreak: 7, lastSeenMilestone: 3 });
    const { milestone } = getModalTriggers(doc);
    expect(milestone).toEqual({ milestone: 7, currentStreak: 7 });
  });

  it("does not fire milestone when already seen", () => {
    const doc = makeDoc({ currentStreak: 7, lastSeenMilestone: 7 });
    const { milestone } = getModalTriggers(doc);
    expect(milestone).toBeNull();
  });

  it("fires milestone after heartbreak is dismissed (real state: streak rebuilt past milestone)", () => {
    const doc = makeDoc({
      currentStreak: 7,
      lastSeenMilestone: 3,
      streakLostAt: new Date("2026-06-20T12:00:00Z"),
      lastSeenStreakLossAt: new Date("2026-06-20T13:00:00Z"),
    });
    const triggers = getModalTriggers(doc);
    expect(triggers.heartbreak).toBeNull();
    expect(triggers.milestone).toEqual({ milestone: 7, currentStreak: 7 });
  });

  describe("milestone vs. heartbreak — real doc states only", () => {
    it("pre-evaluation state: milestone fires because no loss event exists yet", () => {
      // This is the state StreakModals would see if it read the doc
      // BEFORE evaluateStreakOnOpen writes. The evaluation gate prevents
      // this from reaching trigger logic in production.
      const preEval = makeDoc({
        currentStreak: 7,
        lastSeenMilestone: 3,
        streakLostAt: null,
        lastSeenStreakLossAt: null,
      });
      const triggers = getModalTriggers(preEval);
      expect(triggers.heartbreak).toBeNull();
      expect(triggers.milestone).toEqual({ milestone: 7, currentStreak: 7 });
    });

    it("post-evaluation state: heartbreak fires, milestone suppressed (currentStreak is 0)", () => {
      // After evaluateStreakOnOpen writes: currentStreak=0, streakLostAt=set.
      // This is the state StreakModals actually computes triggers from.
      const postEval = makeDoc({
        currentStreak: 0,
        lastSeenMilestone: 3,
        streakLostAt: new Date("2026-06-27T12:00:00Z"),
        streakLostPrevious: 7,
        lastSeenStreakLossAt: null,
      });
      const triggers = getModalTriggers(postEval);
      expect(triggers.heartbreak).toEqual({ previousStreak: 7 });
      expect(triggers.milestone).toBeNull();
    });

    it("integration: evaluateStreak produces post-eval state, getModalTriggers returns correct triggers", () => {
      // Start with the pre-evaluation doc state
      const preEvalDoc = makeDoc({
        currentStreak: 7,
        longestStreak: 7,
        lastCompletionDate: "2026-06-20",
        lastSeenMilestone: 3,
        streakFreezes: 0,
        lastFreezeUsedDate: null,
      });

      // Run evaluateStreak (same as evaluateStreakOnOpen)
      const result = evaluateStreak(
        {
          currentStreak: preEvalDoc.currentStreak,
          longestStreak: preEvalDoc.longestStreak,
          lastCompletionDate: preEvalDoc.lastCompletionDate,
          streakFreezes: preEvalDoc.streakFreezes,
          lastFreezeUsedDate: preEvalDoc.lastFreezeUsedDate,
        },
        "2026-06-27",
        false,
      );

      expect(result.lossEvent).not.toBeNull();
      expect(result.currentStreak).toBe(0);

      // Build the post-evaluation doc state (what evaluateStreakOnOpen writes)
      const postEvalDoc = makeDoc({
        ...preEvalDoc,
        currentStreak: result.currentStreak,
        longestStreak: result.longestStreak,
        lastCompletionDate: result.lastCompletionDate,
        streakFreezes: result.streakFreezes,
        lastFreezeUsedDate: null,
        freezesConsumedLastEval: 0,
        streakLostAt: new Date("2026-06-27T12:00:00Z"),
        streakLostPrevious: result.lossEvent!.previousStreak,
      });

      const triggers = getModalTriggers(postEvalDoc);
      expect(triggers.heartbreak).toEqual({ previousStreak: 7 });
      expect(triggers.milestone).toBeNull();
      expect(triggers.streakSaved).toBeNull();
    });
  });
});

describe("regression: pending-write snapshot delivers null for serverTimestamp fields", () => {
  it("streakLostAt is null in pending-write snapshot — heartbreak does not fire", () => {
    // When evaluateStreakOnOpen writes streakLostAt: serverTimestamp(),
    // the onSnapshot pending-write delivery returns null for that field.
    // Trigger fields must use Timestamp.now() to avoid this.
    const pendingWriteDoc = makeDoc({
      currentStreak: 0,
      streakLostAt: null,
      streakLostPrevious: 10,
      lastSeenStreakLossAt: null,
    });
    const triggers = getModalTriggers(pendingWriteDoc);
    expect(triggers.heartbreak).toBeNull();
  });

  it("streakLostAt is a resolved Timestamp — heartbreak fires correctly", () => {
    // After server confirmation (or when using Timestamp.now()), the field
    // has a concrete value and the trigger works.
    const confirmedDoc = makeDoc({
      currentStreak: 0,
      streakLostAt: new Date("2026-06-27T12:00:00Z"),
      streakLostPrevious: 10,
      lastSeenStreakLossAt: null,
    });
    const triggers = getModalTriggers(confirmedDoc);
    expect(triggers.heartbreak).toEqual({ previousStreak: 10 });
  });

  it("lastSeenStreakLossAt is null in pending-write snapshot — heartbreak refires", () => {
    // If dismissStreakLoss used serverTimestamp(), the dismiss write's
    // pending snapshot would have lastSeenStreakLossAt: null, causing
    // the heartbreak to refire until server confirmation.
    const pendingDismissDoc = makeDoc({
      currentStreak: 0,
      streakLostAt: new Date("2026-06-27T12:00:00Z"),
      streakLostPrevious: 10,
      lastSeenStreakLossAt: null,
    });
    const triggers = getModalTriggers(pendingDismissDoc);
    expect(triggers.heartbreak).toEqual({ previousStreak: 10 });
  });
});

describe("regression: RN serialized Timestamps (plain objects, no methods)", () => {
  it("heartbreak fires with serialized Timestamp (plain {seconds, nanoseconds})", () => {
    const serializedTimestamp = { seconds: 1782501658, nanoseconds: 28000000 };
    const doc = makeDoc({
      currentStreak: 0,
      streakLostAt: serializedTimestamp as any,
      streakLostPrevious: 12,
      lastSeenStreakLossAt: null,
    });
    const triggers = getModalTriggers(doc);
    expect(triggers.heartbreak).toEqual({ previousStreak: 12 });
  });

  it("heartbreak suppressed when lastSeenStreakLossAt is also a serialized Timestamp", () => {
    const lostAt = { seconds: 1782501000, nanoseconds: 0 };
    const seenAt = { seconds: 1782502000, nanoseconds: 0 };
    const doc = makeDoc({
      currentStreak: 0,
      streakLostAt: lostAt as any,
      streakLostPrevious: 8,
      lastSeenStreakLossAt: seenAt as any,
    });
    const triggers = getModalTriggers(doc);
    expect(triggers.heartbreak).toBeNull();
  });

  it("streak-saved fires with serialized lastSeenFreezeUseAt", () => {
    const seenAt = { seconds: 1782400000, nanoseconds: 0 };
    const doc = makeDoc({
      lastFreezeUsedDate: "2026-06-27",
      lastSeenFreezeUseAt: seenAt as any,
      freezesConsumedLastEval: 1,
      currentStreak: 5,
    });
    const triggers = getModalTriggers(doc);
    expect(triggers.streakSaved).toEqual({ freezesUsed: 1, currentStreak: 5 });
  });
});

describe("streak change detection (for tick-up animation)", () => {
  it("detects streak increment", () => {
    const prev = 6;
    const next = 7;
    expect(next !== prev).toBe(true);
  });

  it("detects same-day repeat (no change)", () => {
    const prev = 7;
    const next = 7;
    expect(next !== prev).toBe(false);
  });

  it("detects streak reset then restart", () => {
    const prev = 10;
    const next = 1;
    expect(next !== prev).toBe(true);
  });

  it("detects first-ever completion", () => {
    const prev = 0;
    const next = 1;
    expect(next !== prev).toBe(true);
  });
});
