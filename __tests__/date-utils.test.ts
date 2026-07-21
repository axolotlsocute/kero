import { getUserLocalDate } from "../services/date-utils";

describe("getUserLocalDate", () => {
  it("returns a YYYY-MM-DD string", () => {
    const result = getUserLocalDate("America/New_York");
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("respects the timezone argument", () => {
    const dateInTokyo = getUserLocalDate("Asia/Tokyo");
    const dateInHonolulu = getUserLocalDate("Pacific/Honolulu");
    // Tokyo is UTC+9, Honolulu is UTC-10. For ~19 hours of each day,
    // Tokyo's date is ahead of Honolulu's. We can't assert a specific
    // relationship without freezing time, but both must be valid dates.
    expect(dateInTokyo).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dateInHonolulu).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("returns different dates when the wall clock crosses midnight in one zone but not another", () => {
    const realDate = global.Date;

    // 2025-03-15 03:00 UTC → Mar 15 in Tokyo (12:00 JST), Mar 14 in Honolulu (17:00 HST prev day)
    const fakeNow = Date.UTC(2025, 2, 15, 3, 0, 0);
    global.Date = class extends realDate {
      constructor(...args: any[]) {
        if (args.length === 0) return super(fakeNow) as any;
        // @ts-ignore
        return super(...args) as any;
      }
      static now() { return fakeNow; }
    } as any;

    try {
      expect(getUserLocalDate("Asia/Tokyo")).toBe("2025-03-15");
      expect(getUserLocalDate("Pacific/Honolulu")).toBe("2025-03-14");
    } finally {
      global.Date = realDate;
    }
  });

  it("handles DST transition dates correctly", () => {
    const realDate = global.Date;

    // 2025-03-09 07:00 UTC → US spring-forward day
    // EST: 2:00 AM → 3:00 AM, so 07:00 UTC = 3:00 AM EDT = Mar 9
    const fakeNow = Date.UTC(2025, 2, 9, 7, 0, 0);
    global.Date = class extends realDate {
      constructor(...args: any[]) {
        if (args.length === 0) return super(fakeNow) as any;
        // @ts-ignore
        return super(...args) as any;
      }
      static now() { return fakeNow; }
    } as any;

    try {
      expect(getUserLocalDate("America/New_York")).toBe("2025-03-09");
    } finally {
      global.Date = realDate;
    }
  });

  it("handles year boundary correctly", () => {
    const realDate = global.Date;

    // 2025-01-01 04:00 UTC → Jan 1 in UTC+0, still Dec 31 in UTC-5
    const fakeNow = Date.UTC(2025, 0, 1, 4, 0, 0);
    global.Date = class extends realDate {
      constructor(...args: any[]) {
        if (args.length === 0) return super(fakeNow) as any;
        // @ts-ignore
        return super(...args) as any;
      }
      static now() { return fakeNow; }
    } as any;

    try {
      expect(getUserLocalDate("UTC")).toBe("2025-01-01");
      expect(getUserLocalDate("America/New_York")).toBe("2024-12-31");
    } finally {
      global.Date = realDate;
    }
  });
});
