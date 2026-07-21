const mockGet = jest.fn();
const mockSet = jest.fn();
const mockUpdate = jest.fn();
const mockDoc = jest.fn(() => "mock-doc-ref");

jest.mock("firebase/firestore", () => ({
  doc: (...args: any[]) => mockDoc(...args),
  getDoc: jest.fn(),
  setDoc: jest.fn(),
  updateDoc: jest.fn(),
  onSnapshot: jest.fn(),
  runTransaction: jest.fn((_db: any, fn: (tx: any) => Promise<void>) =>
    fn({ get: mockGet, set: mockSet, update: mockUpdate }),
  ),
  serverTimestamp: jest.fn(() => "mock-server-timestamp"),
}));

jest.mock("../services/firebase", () => ({
  db: "mock-db",
}));

jest.mock("../services/date-utils", () => ({
  getDeviceTimezone: () => "America/New_York",
  getCurrentWeekStartSGT: () => "2026-07-13",
}));

import { ensureUserDoc, createUserDoc, purchaseStreakFreeze } from "../services/firestore";

beforeEach(() => {
  mockGet.mockReset();
  mockSet.mockReset();
  mockUpdate.mockReset();
  mockDoc.mockClear();
});

describe("ensureUserDoc", () => {
  it("does not clobber an existing doc", async () => {
    mockGet.mockResolvedValue({
      exists: () => true,
      data: () => ({
        currentStreak: 5,
        longestStreak: 5,
        streakFreezes: 1,
        lastCompletionDate: "2026-06-24",
        xpBalance: 200,
        xpTotal: 500,
      }),
    });

    await ensureUserDoc("user-123", "TestUser");

    expect(mockGet).toHaveBeenCalledWith("mock-doc-ref");
    expect(mockSet).not.toHaveBeenCalled();
  });

  it("creates a doc when none exists", async () => {
    mockGet.mockResolvedValue({ exists: () => false });

    await ensureUserDoc("user-123", "NewUser");

    expect(mockSet).toHaveBeenCalledTimes(1);
    const written = mockSet.mock.calls[0][1];
    expect(written.displayName).toBe("NewUser");
    expect(written.currentStreak).toBe(0);
    expect(written.longestStreak).toBe(0);
    expect(written.timezone).toBe("America/New_York");
  });
});

describe("createUserDoc", () => {
  it("does not clobber an existing doc", async () => {
    mockGet.mockResolvedValue({
      exists: () => true,
      data: () => ({ currentStreak: 10 }),
    });

    await createUserDoc("user-456", "ExistingUser");

    expect(mockSet).not.toHaveBeenCalled();
  });

  it("creates a doc when none exists", async () => {
    mockGet.mockResolvedValue({ exists: () => false });

    await createUserDoc("user-456", "BrandNew");

    expect(mockSet).toHaveBeenCalledTimes(1);
    const written = mockSet.mock.calls[0][1];
    expect(written.displayName).toBe("BrandNew");
    expect(written.streakFreezes).toBe(0);
    expect(written.lastCompletionDate).toBeNull();
  });
});

describe("purchaseStreakFreeze", () => {
  it("deducts XP and increments freeze count when balance sufficient and below cap", async () => {
    mockGet.mockResolvedValue({
      exists: () => true,
      data: () => ({ xpBalance: 500, streakFreezes: 0 }),
    });

    await purchaseStreakFreeze("user-789");

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    const written = mockUpdate.mock.calls[0][1];
    expect(written.xpBalance).toBe(300);
    expect(written.streakFreezes).toBe(1);
  });

  it("works when user has exactly 200 XP", async () => {
    mockGet.mockResolvedValue({
      exists: () => true,
      data: () => ({ xpBalance: 200, streakFreezes: 1 }),
    });

    await purchaseStreakFreeze("user-789");

    const written = mockUpdate.mock.calls[0][1];
    expect(written.xpBalance).toBe(0);
    expect(written.streakFreezes).toBe(2);
  });

  it("throws when balance is insufficient", async () => {
    mockGet.mockResolvedValue({
      exists: () => true,
      data: () => ({ xpBalance: 100, streakFreezes: 0 }),
    });

    await expect(purchaseStreakFreeze("user-789")).rejects.toThrow("Insufficient XP");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("throws when already at max freezes", async () => {
    mockGet.mockResolvedValue({
      exists: () => true,
      data: () => ({ xpBalance: 500, streakFreezes: 2 }),
    });

    await expect(purchaseStreakFreeze("user-789")).rejects.toThrow("Maximum freezes reached");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("does not deduct XP when at cap (regression)", async () => {
    mockGet.mockResolvedValue({
      exists: () => true,
      data: () => ({ xpBalance: 1000, streakFreezes: 2 }),
    });

    await expect(purchaseStreakFreeze("user-789")).rejects.toThrow();
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
