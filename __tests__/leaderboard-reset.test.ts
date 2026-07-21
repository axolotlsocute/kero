// services/leaderboard.ts now also contains Firestore query helpers (PR 2),
// so importing anything from it — even the pure functions below — pulls in
// firebase/firestore at module scope. Mocked here the same way
// __tests__/firestore.test.ts already does, purely so the module loads;
// none of these mocks are exercised by the pure-function tests in this file.
jest.mock("firebase/firestore", () => ({
  collection: jest.fn(),
  documentId: jest.fn(),
  getDocs: jest.fn(),
  onSnapshot: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  orderBy: jest.fn(),
  limit: jest.fn(),
}));
jest.mock("../services/firebase", () => ({ db: "mock-db", auth: { currentUser: null } }));
jest.mock("../services/friends", () => ({ getFriends: jest.fn() }));

import { applyWeeklyXpIncrement, type WeeklyXpInput } from "../services/leaderboard";

function makeState(overrides: Partial<WeeklyXpInput> = {}): WeeklyXpInput {
  return {
    xpThisWeek: 0,
    weekStartDate: "2026-07-13",
    ...overrides,
  };
}

describe("applyWeeklyXpIncrement", () => {
  describe("same week", () => {
    it("accumulates xp and leaves weekStartDate unchanged", () => {
      const state = makeState({ xpThisWeek: 40, weekStartDate: "2026-07-13" });
      const result = applyWeeklyXpIncrement(state, "2026-07-13", 25);
      expect(result.xpThisWeek).toBe(65);
      expect(result.weekStartDate).toBe("2026-07-13");
      expect(result.didReset).toBe(false);
    });

    it("does not change xpThisWeek when xpEarned is 0", () => {
      const state = makeState({ xpThisWeek: 40, weekStartDate: "2026-07-13" });
      const result = applyWeeklyXpIncrement(state, "2026-07-13", 0);
      expect(result.xpThisWeek).toBe(40);
      expect(result.weekStartDate).toBe("2026-07-13");
      expect(result.didReset).toBe(false);
    });
  });

  describe("new week", () => {
    it("resets xpThisWeek to xpEarned when weekStartDate is one week older", () => {
      const state = makeState({ xpThisWeek: 100, weekStartDate: "2026-07-06" });
      const result = applyWeeklyXpIncrement(state, "2026-07-13", 30);
      expect(result.xpThisWeek).toBe(30);
      expect(result.weekStartDate).toBe("2026-07-13");
      expect(result.didReset).toBe(true);
    });

    it("resets exactly once no matter how many weeks stale", () => {
      const state = makeState({ xpThisWeek: 500, weekStartDate: "2026-05-04" });
      const result = applyWeeklyXpIncrement(state, "2026-07-13", 30);
      expect(result.xpThisWeek).toBe(30);
      expect(result.weekStartDate).toBe("2026-07-13");
      expect(result.didReset).toBe(true);
    });

    it("still resets weekStartDate and zeroes xpThisWeek when xpEarned is 0", () => {
      const state = makeState({ xpThisWeek: 100, weekStartDate: "2026-07-06" });
      const result = applyWeeklyXpIncrement(state, "2026-07-13", 0);
      expect(result.xpThisWeek).toBe(0);
      expect(result.weekStartDate).toBe("2026-07-13");
      expect(result.didReset).toBe(true);
    });
  });

  describe("week boundary edge", () => {
    it("is not a reset when weekStartDate equals currentWeekStart exactly", () => {
      const state = makeState({ xpThisWeek: 10, weekStartDate: "2026-07-13" });
      const result = applyWeeklyXpIncrement(state, "2026-07-13", 15);
      expect(result.didReset).toBe(false);
      expect(result.xpThisWeek).toBe(25);
      expect(result.weekStartDate).toBe("2026-07-13");
    });
  });

  describe("idempotency", () => {
    it("does not double-reset when fed its own prior output for the same week", () => {
      const state = makeState({ xpThisWeek: 100, weekStartDate: "2026-07-06" });
      const first = applyWeeklyXpIncrement(state, "2026-07-13", 30);
      expect(first.didReset).toBe(true);

      const second = applyWeeklyXpIncrement(first, "2026-07-13", 20);
      expect(second.didReset).toBe(false);
      expect(second.xpThisWeek).toBe(50);
      expect(second.weekStartDate).toBe("2026-07-13");
    });
  });
});
