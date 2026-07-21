import { evaluateStreak, type StreakInput } from "../services/streak";

function makeState(overrides: Partial<StreakInput> = {}): StreakInput {
  return {
    currentStreak: 0,
    longestStreak: 0,
    lastCompletionDate: null,
    streakFreezes: 0,
    lastFreezeUsedDate: null,
    ...overrides,
  };
}

describe("evaluateStreak", () => {
  describe("brand-new user (lastCompletionDate === null)", () => {
    it("sets streak to 1 on first completion", () => {
      const result = evaluateStreak(makeState(), "2025-06-10", true);
      expect(result.currentStreak).toBe(1);
      expect(result.longestStreak).toBe(1);
      expect(result.lastCompletionDate).toBe("2025-06-10");
      expect(result.streakIncremented).toBe(true);
      expect(result.changed).toBe(true);
      expect(result.lossEvent).toBeNull();
    });

    it("does nothing on app open without completion", () => {
      const result = evaluateStreak(makeState(), "2025-06-10", false);
      expect(result.currentStreak).toBe(0);
      expect(result.lastCompletionDate).toBeNull();
      expect(result.streakIncremented).toBe(false);
      expect(result.changed).toBe(false);
    });
  });

  describe("same-day repeat completion", () => {
    it("does not increment streak for a second completion on the same day", () => {
      const state = makeState({ currentStreak: 3, longestStreak: 5, lastCompletionDate: "2025-06-10" });
      const result = evaluateStreak(state, "2025-06-10", true);
      expect(result.currentStreak).toBe(3);
      expect(result.streakIncremented).toBe(false);
      expect(result.changed).toBe(false);
    });

    it("does not change anything on same-day app open", () => {
      const state = makeState({ currentStreak: 3, longestStreak: 5, lastCompletionDate: "2025-06-10" });
      const result = evaluateStreak(state, "2025-06-10", false);
      expect(result.currentStreak).toBe(3);
      expect(result.changed).toBe(false);
    });
  });

  describe("consecutive day (gap === 1)", () => {
    it("increments streak on completion the next day", () => {
      const state = makeState({ currentStreak: 5, longestStreak: 5, lastCompletionDate: "2025-06-09" });
      const result = evaluateStreak(state, "2025-06-10", true);
      expect(result.currentStreak).toBe(6);
      expect(result.longestStreak).toBe(6);
      expect(result.lastCompletionDate).toBe("2025-06-10");
      expect(result.streakIncremented).toBe(true);
      expect(result.changed).toBe(true);
    });

    it("does not increment on next-day app open without completion", () => {
      const state = makeState({ currentStreak: 5, longestStreak: 5, lastCompletionDate: "2025-06-09" });
      const result = evaluateStreak(state, "2025-06-10", false);
      expect(result.currentStreak).toBe(5);
      expect(result.streakIncremented).toBe(false);
      expect(result.changed).toBe(false);
    });
  });

  describe("missed days with freezes", () => {
    it("consumes 1 freeze for 1 missed day and preserves streak on completion", () => {
      const state = makeState({
        currentStreak: 10,
        longestStreak: 10,
        lastCompletionDate: "2025-06-08",
        streakFreezes: 2,
      });
      // Today is Jun 10 — missed Jun 9 (1 day)
      const result = evaluateStreak(state, "2025-06-10", true);
      expect(result.currentStreak).toBe(11);
      expect(result.longestStreak).toBe(11);
      expect(result.lastCompletionDate).toBe("2025-06-10");
      expect(result.streakFreezes).toBe(1);
      expect(result.freezesConsumed).toBe(1);
      expect(result.lastFreezeUsedDate).toBe("2025-06-10");
      expect(result.lossEvent).toBeNull();
      expect(result.streakIncremented).toBe(true);
    });

    it("consumes 2 freezes for 2 missed days and preserves streak on completion", () => {
      const state = makeState({
        currentStreak: 7,
        longestStreak: 7,
        lastCompletionDate: "2025-06-07",
        streakFreezes: 2,
      });
      // Today is Jun 10 — missed Jun 8 and Jun 9 (2 days)
      const result = evaluateStreak(state, "2025-06-10", true);
      expect(result.currentStreak).toBe(8);
      expect(result.streakFreezes).toBe(0);
      expect(result.freezesConsumed).toBe(2);
      expect(result.lossEvent).toBeNull();
    });

    it("consumes freezes on app open (no completion) but does not increment streak", () => {
      const state = makeState({
        currentStreak: 10,
        longestStreak: 10,
        lastCompletionDate: "2025-06-08",
        streakFreezes: 2,
      });
      // Today is Jun 10 — missed Jun 9
      const result = evaluateStreak(state, "2025-06-10", false);
      expect(result.currentStreak).toBe(10);
      expect(result.streakFreezes).toBe(1);
      expect(result.freezesConsumed).toBe(1);
      expect(result.lastCompletionDate).toBe("2025-06-09");
      expect(result.streakIncremented).toBe(false);
      expect(result.changed).toBe(true);
    });

    it("is idempotent: re-evaluating after freeze consumption changes nothing", () => {
      const state = makeState({
        currentStreak: 10,
        longestStreak: 10,
        lastCompletionDate: "2025-06-08",
        streakFreezes: 2,
      });
      const first = evaluateStreak(state, "2025-06-10", false);
      expect(first.changed).toBe(true);

      const second = evaluateStreak(first, "2025-06-10", false);
      expect(second.changed).toBe(false);
      expect(second.freezesConsumed).toBe(0);
    });
  });

  describe("missed days without sufficient freezes", () => {
    it("resets streak to 0 when no freezes available (app open)", () => {
      const state = makeState({
        currentStreak: 15,
        longestStreak: 15,
        lastCompletionDate: "2025-06-08",
        streakFreezes: 0,
      });
      const result = evaluateStreak(state, "2025-06-10", false);
      expect(result.currentStreak).toBe(0);
      expect(result.longestStreak).toBe(15);
      expect(result.lossEvent).toEqual({ previousStreak: 15, occurredAt: "2025-06-10" });
      expect(result.changed).toBe(true);
    });

    it("resets then starts new streak on completion when no freezes", () => {
      const state = makeState({
        currentStreak: 15,
        longestStreak: 15,
        lastCompletionDate: "2025-06-08",
        streakFreezes: 0,
      });
      const result = evaluateStreak(state, "2025-06-10", true);
      expect(result.currentStreak).toBe(1);
      expect(result.longestStreak).toBe(15);
      expect(result.lastCompletionDate).toBe("2025-06-10");
      expect(result.lossEvent).toEqual({ previousStreak: 15, occurredAt: "2025-06-10" });
      expect(result.streakIncremented).toBe(true);
    });

    it("does not emit lossEvent when streak was already 0", () => {
      const state = makeState({
        currentStreak: 0,
        longestStreak: 15,
        lastCompletionDate: "2025-06-08",
        streakFreezes: 0,
      });
      const result = evaluateStreak(state, "2025-06-10", false);
      expect(result.currentStreak).toBe(0);
      expect(result.lossEvent).toBeNull();
      expect(result.changed).toBe(false);
    });

    it("is idempotent: re-evaluating after loss changes nothing", () => {
      const state = makeState({
        currentStreak: 15,
        longestStreak: 15,
        lastCompletionDate: "2025-06-08",
        streakFreezes: 0,
      });
      const first = evaluateStreak(state, "2025-06-10", false);
      expect(first.lossEvent).not.toBeNull();

      const second = evaluateStreak(first, "2025-06-10", false);
      expect(second.changed).toBe(false);
      expect(second.lossEvent).toBeNull();
    });
  });

  describe("multi-day gap partially covered by freezes", () => {
    it("uses all freezes then resets streak", () => {
      const state = makeState({
        currentStreak: 20,
        longestStreak: 20,
        lastCompletionDate: "2025-06-05",
        streakFreezes: 2,
      });
      // Today is Jun 10 — missed Jun 6,7,8,9 (4 days), only 2 freezes
      const result = evaluateStreak(state, "2025-06-10", false);
      expect(result.currentStreak).toBe(0);
      expect(result.streakFreezes).toBe(0);
      expect(result.freezesConsumed).toBe(2);
      expect(result.lossEvent).toEqual({ previousStreak: 20, occurredAt: "2025-06-10" });
      expect(result.lastFreezeUsedDate).toBe("2025-06-10");
    });

    it("uses all freezes, resets, then starts fresh on completion", () => {
      const state = makeState({
        currentStreak: 20,
        longestStreak: 20,
        lastCompletionDate: "2025-06-05",
        streakFreezes: 1,
      });
      // Today is Jun 10 — 4 missed days, 1 freeze
      const result = evaluateStreak(state, "2025-06-10", true);
      expect(result.currentStreak).toBe(1);
      expect(result.longestStreak).toBe(20);
      expect(result.streakFreezes).toBe(0);
      expect(result.freezesConsumed).toBe(1);
      expect(result.lossEvent).toEqual({ previousStreak: 20, occurredAt: "2025-06-10" });
      expect(result.lastCompletionDate).toBe("2025-06-10");
    });
  });

  describe("multi-day gap completely covered by freezes", () => {
    it("preserves streak when all missed days covered on app open", () => {
      const state = makeState({
        currentStreak: 5,
        longestStreak: 5,
        lastCompletionDate: "2025-06-08",
        streakFreezes: 2,
      });
      // Today is Jun 10 — missed Jun 9 (1 day), 2 freezes available
      const result = evaluateStreak(state, "2025-06-10", false);
      expect(result.currentStreak).toBe(5);
      expect(result.streakFreezes).toBe(1);
      expect(result.freezesConsumed).toBe(1);
      expect(result.lastCompletionDate).toBe("2025-06-09");
      expect(result.lossEvent).toBeNull();
    });
  });

  describe("longestStreak update", () => {
    it("updates longestStreak when currentStreak exceeds it", () => {
      const state = makeState({ currentStreak: 10, longestStreak: 10, lastCompletionDate: "2025-06-09" });
      const result = evaluateStreak(state, "2025-06-10", true);
      expect(result.longestStreak).toBe(11);
    });

    it("does not reduce longestStreak when streak resets", () => {
      const state = makeState({
        currentStreak: 3,
        longestStreak: 50,
        lastCompletionDate: "2025-06-08",
        streakFreezes: 0,
      });
      const result = evaluateStreak(state, "2025-06-10", true);
      expect(result.currentStreak).toBe(1);
      expect(result.longestStreak).toBe(50);
    });

    it("preserves longestStreak on first completion when 0", () => {
      const result = evaluateStreak(makeState(), "2025-06-10", true);
      expect(result.longestStreak).toBe(1);
    });
  });

  describe("edge cases", () => {
    it("handles year boundary correctly", () => {
      const state = makeState({ currentStreak: 30, longestStreak: 30, lastCompletionDate: "2024-12-31" });
      const result = evaluateStreak(state, "2025-01-01", true);
      expect(result.currentStreak).toBe(31);
      expect(result.lastCompletionDate).toBe("2025-01-01");
    });

    it("handles month boundary correctly", () => {
      const state = makeState({ currentStreak: 5, longestStreak: 5, lastCompletionDate: "2025-01-31" });
      const result = evaluateStreak(state, "2025-02-01", true);
      expect(result.currentStreak).toBe(6);
    });

    it("handles leap year boundary", () => {
      const state = makeState({ currentStreak: 1, longestStreak: 1, lastCompletionDate: "2024-02-28" });
      const result = evaluateStreak(state, "2024-02-29", true);
      expect(result.currentStreak).toBe(2);
    });

    it("handles negative gap (clock went backwards) as no-op", () => {
      const state = makeState({ currentStreak: 5, longestStreak: 5, lastCompletionDate: "2025-06-10" });
      const result = evaluateStreak(state, "2025-06-09", true);
      expect(result.currentStreak).toBe(5);
      expect(result.changed).toBe(false);
    });

    it("handles a very long absence (30+ days)", () => {
      const state = makeState({
        currentStreak: 100,
        longestStreak: 100,
        lastCompletionDate: "2025-05-01",
        streakFreezes: 2,
      });
      const result = evaluateStreak(state, "2025-06-10", true);
      expect(result.currentStreak).toBe(1);
      expect(result.longestStreak).toBe(100);
      expect(result.streakFreezes).toBe(0);
      expect(result.freezesConsumed).toBe(2);
      expect(result.lossEvent).toEqual({ previousStreak: 100, occurredAt: "2025-06-10" });
    });

    it("on-read then on-write same day gives correct result", () => {
      const state = makeState({
        currentStreak: 5,
        longestStreak: 5,
        lastCompletionDate: "2025-06-08",
        streakFreezes: 1,
      });
      // App open on Jun 10 — 1 missed day, 1 freeze covers it
      const afterRead = evaluateStreak(state, "2025-06-10", false);
      expect(afterRead.currentStreak).toBe(5);
      expect(afterRead.streakFreezes).toBe(0);
      expect(afterRead.lastCompletionDate).toBe("2025-06-09");

      // Then complete a quiz on Jun 10
      const afterWrite = evaluateStreak(afterRead, "2025-06-10", true);
      expect(afterWrite.currentStreak).toBe(6);
      expect(afterWrite.lastCompletionDate).toBe("2025-06-10");
      expect(afterWrite.streakIncremented).toBe(true);
    });
  });
});
