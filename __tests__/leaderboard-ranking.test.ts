// services/leaderboard.ts also contains Firestore query helpers (this PR),
// so importing the pure functions below pulls in firebase/firestore at
// module scope. Mocked here the same way __tests__/firestore.test.ts does;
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

import {
  rankForGlobalLeaderboard,
  rankForFriendsLeaderboard,
  type RawUserForRanking,
} from "../services/leaderboard";

function makeUser(overrides: Partial<RawUserForRanking> = {}): RawUserForRanking {
  return {
    uid: "user-1",
    username: "user1",
    xpThisWeek: 100,
    createdAt: Date.parse("2026-01-01T00:00:00Z"),
    hiddenFromLeaderboard: false,
    ...overrides,
  };
}

describe("rankForGlobalLeaderboard", () => {
  describe("filtering", () => {
    it("hides users with hiddenFromLeaderboard true", () => {
      const users = [makeUser({ uid: "a", hiddenFromLeaderboard: true }), makeUser({ uid: "b" })];
      const result = rankForGlobalLeaderboard(users, "a");
      expect(result.map((e) => e.uid)).toEqual(["b"]);
    });

    it("hides users with xpThisWeek 0", () => {
      const users = [makeUser({ uid: "a", xpThisWeek: 0 }), makeUser({ uid: "b", xpThisWeek: 50 })];
      const result = rankForGlobalLeaderboard(users, "a");
      expect(result.map((e) => e.uid)).toEqual(["b"]);
    });

    it("hides users with null username", () => {
      const users = [makeUser({ uid: "a", username: null }), makeUser({ uid: "b" })];
      const result = rankForGlobalLeaderboard(users, "a");
      expect(result.map((e) => e.uid)).toEqual(["b"]);
    });
  });

  describe("sorting", () => {
    it("sorts by xpThisWeek descending", () => {
      const users = [
        makeUser({ uid: "low", xpThisWeek: 10 }),
        makeUser({ uid: "high", xpThisWeek: 900 }),
        makeUser({ uid: "mid", xpThisWeek: 300 }),
      ];
      const result = rankForGlobalLeaderboard(users, "none");
      expect(result.map((e) => e.uid)).toEqual(["high", "mid", "low"]);
    });

    it("tiebreaks equal xpThisWeek by createdAt ascending (earlier joiner wins)", () => {
      const users = [
        makeUser({ uid: "later", xpThisWeek: 200, createdAt: Date.parse("2026-03-01T00:00:00Z") }),
        makeUser({ uid: "earlier", xpThisWeek: 200, createdAt: Date.parse("2026-01-01T00:00:00Z") }),
      ];
      const result = rankForGlobalLeaderboard(users, "none");
      expect(result.map((e) => e.uid)).toEqual(["earlier", "later"]);
    });
  });

  describe("isCurrentUser flag", () => {
    it("flags only the entry matching currentUserUid", () => {
      const users = [makeUser({ uid: "a" }), makeUser({ uid: "b" })];
      const result = rankForGlobalLeaderboard(users, "b");
      expect(result.find((e) => e.uid === "a")?.isCurrentUser).toBe(false);
      expect(result.find((e) => e.uid === "b")?.isCurrentUser).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("returns an empty array for empty input", () => {
      expect(rankForGlobalLeaderboard([], "a")).toEqual([]);
    });

    it("returns an empty array when every user is filtered out", () => {
      const users = [
        makeUser({ uid: "a", hiddenFromLeaderboard: true }),
        makeUser({ uid: "b", xpThisWeek: 0 }),
        makeUser({ uid: "c", username: null }),
      ];
      expect(rankForGlobalLeaderboard(users, "a")).toEqual([]);
    });

    it("keeps both users present when xpThisWeek and createdAt tie exactly", () => {
      const tiedCreatedAt = Date.parse("2026-01-01T00:00:00Z");
      const users = [
        makeUser({ uid: "a", xpThisWeek: 500, createdAt: tiedCreatedAt }),
        makeUser({ uid: "b", xpThisWeek: 500, createdAt: tiedCreatedAt }),
      ];
      const result = rankForGlobalLeaderboard(users, "none");
      expect(result).toHaveLength(2);
      expect(result.map((e) => e.uid).sort()).toEqual(["a", "b"]);
    });
  });
});

describe("rankForFriendsLeaderboard", () => {
  describe("filtering", () => {
    it("keeps zero-XP users", () => {
      const users = [makeUser({ uid: "a", xpThisWeek: 0 })];
      const result = rankForFriendsLeaderboard(users, "none");
      expect(result.map((e) => e.uid)).toEqual(["a"]);
    });

    it("keeps hidden users (visible to friends)", () => {
      const users = [makeUser({ uid: "a", hiddenFromLeaderboard: true }), makeUser({ uid: "b" })];
      const result = rankForFriendsLeaderboard(users, "none");
      expect(result.map((e) => e.uid).sort()).toEqual(["a", "b"]);
    });

    it("hides users with null username", () => {
      const users = [makeUser({ uid: "a", username: null }), makeUser({ uid: "b" })];
      const result = rankForFriendsLeaderboard(users, "none");
      expect(result.map((e) => e.uid)).toEqual(["b"]);
    });
  });

  describe("current user inclusion", () => {
    it("includes the current user with isCurrentUser true when they meet the filter criteria", () => {
      const users = [makeUser({ uid: "me", xpThisWeek: 0 }), makeUser({ uid: "friend", xpThisWeek: 40 })];
      const result = rankForFriendsLeaderboard(users, "me");
      const me = result.find((e) => e.uid === "me");
      expect(me).toBeDefined();
      expect(me?.isCurrentUser).toBe(true);
    });
  });

  describe("sorting", () => {
    it("sorts by xpThisWeek descending, tiebreak createdAt ascending", () => {
      const users = [
        makeUser({ uid: "b", xpThisWeek: 200, createdAt: Date.parse("2026-02-01T00:00:00Z") }),
        makeUser({ uid: "a", xpThisWeek: 200, createdAt: Date.parse("2026-01-01T00:00:00Z") }),
        makeUser({ uid: "c", xpThisWeek: 900, createdAt: Date.parse("2026-01-01T00:00:00Z") }),
      ];
      const result = rankForFriendsLeaderboard(users, "none");
      expect(result.map((e) => e.uid)).toEqual(["c", "a", "b"]);
    });
  });
});
