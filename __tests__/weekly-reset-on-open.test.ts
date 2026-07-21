// services/leaderboard.ts also contains Firestore query helpers, so
// importing the pure function below pulls in firebase/firestore at module
// scope. Mocked here the same way __tests__/firestore.test.ts does; none of
// these mocks are exercised by the pure-function tests in this file.
jest.mock("firebase/firestore", () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  documentId: jest.fn(),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  onSnapshot: jest.fn(),
  query: jest.fn(),
  updateDoc: jest.fn(),
  where: jest.fn(),
  orderBy: jest.fn(),
  limit: jest.fn(),
}));
jest.mock("../services/firebase", () => ({ db: "mock-db", auth: { currentUser: null } }));
jest.mock("../services/friends", () => ({ getFriends: jest.fn() }));

import { evaluateWeeklyResetOnOpen, type WeeklyResetOnOpenInput } from "../services/leaderboard";

function makeState(overrides: Partial<WeeklyResetOnOpenInput> = {}): WeeklyResetOnOpenInput {
  return {
    xpThisWeek: 0,
    weekStartDate: "2026-07-13",
    xpLastWeek: 0,
    ...overrides,
  };
}

describe("evaluateWeeklyResetOnOpen", () => {
  describe("current week", () => {
    it("makes no changes when weekStartDate equals currentWeekStart", () => {
      const state = makeState({ xpThisWeek: 40, weekStartDate: "2026-07-13", xpLastWeek: 200 });
      const result = evaluateWeeklyResetOnOpen(state, "2026-07-13");
      expect(result.xpThisWeek).toBe(40);
      expect(result.weekStartDate).toBe("2026-07-13");
      expect(result.xpLastWeek).toBe(200);
      expect(result.didReset).toBe(false);
      expect(result.changed).toBe(false);
    });
  });

  describe("future week (defensive edge case)", () => {
    it("makes no changes when weekStartDate is somehow ahead of currentWeekStart", () => {
      const state = makeState({ xpThisWeek: 40, weekStartDate: "2026-07-20", xpLastWeek: 200 });
      const result = evaluateWeeklyResetOnOpen(state, "2026-07-13");
      expect(result.xpThisWeek).toBe(40);
      expect(result.weekStartDate).toBe("2026-07-20");
      expect(result.xpLastWeek).toBe(200);
      expect(result.didReset).toBe(false);
      expect(result.changed).toBe(false);
    });
  });

  describe("stale one week", () => {
    it("fires the reset and captures xpLastWeek from the pre-reset xpThisWeek", () => {
      const state = makeState({ xpThisWeek: 120, weekStartDate: "2026-07-06", xpLastWeek: 999 });
      const result = evaluateWeeklyResetOnOpen(state, "2026-07-13");
      expect(result.xpThisWeek).toBe(0);
      expect(result.weekStartDate).toBe("2026-07-13");
      expect(result.xpLastWeek).toBe(120);
      expect(result.didReset).toBe(true);
      expect(result.changed).toBe(true);
    });
  });

  describe("stale multiple weeks", () => {
    it("fires the reset exactly once, capturing whatever xpThisWeek currently is", () => {
      const state = makeState({ xpThisWeek: 75, weekStartDate: "2026-05-04", xpLastWeek: 1 });
      const result = evaluateWeeklyResetOnOpen(state, "2026-07-13");
      expect(result.xpThisWeek).toBe(0);
      expect(result.weekStartDate).toBe("2026-07-13");
      expect(result.xpLastWeek).toBe(75);
      expect(result.didReset).toBe(true);
      expect(result.changed).toBe(true);
    });
  });

  describe("zero-XP stale", () => {
    it("still resets weekStartDate, captures xpLastWeek as 0, and reports changed", () => {
      const state = makeState({ xpThisWeek: 0, weekStartDate: "2026-07-06", xpLastWeek: 40 });
      const result = evaluateWeeklyResetOnOpen(state, "2026-07-13");
      expect(result.xpThisWeek).toBe(0);
      expect(result.weekStartDate).toBe("2026-07-13");
      expect(result.xpLastWeek).toBe(0);
      expect(result.didReset).toBe(true);
      expect(result.changed).toBe(true);
    });
  });

  describe("idempotency", () => {
    it("returns changed = false when run again on its own output for the same week", () => {
      const state = makeState({ xpThisWeek: 120, weekStartDate: "2026-07-06", xpLastWeek: 999 });
      const first = evaluateWeeklyResetOnOpen(state, "2026-07-13");
      expect(first.changed).toBe(true);

      const second = evaluateWeeklyResetOnOpen(first, "2026-07-13");
      expect(second.changed).toBe(false);
      expect(second.didReset).toBe(false);
      expect(second.xpThisWeek).toBe(0);
      expect(second.weekStartDate).toBe("2026-07-13");
      expect(second.xpLastWeek).toBe(120);
    });
  });
});
