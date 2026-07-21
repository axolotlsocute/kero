export function getUserLocalDate(timezone: string): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: timezone });
}

export function getDeviceTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  const msA = Date.UTC(ay, am - 1, ad);
  const msB = Date.UTC(by, bm - 1, bd);
  return Math.round((msB - msA) / 86_400_000);
}

//ronny check logic pls

export function addDaysToDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

// Deliberately fixed to Asia/Singapore, unlike getUserLocalDate which is
// parameterized — the leaderboard week boundary is the same for every user
// regardless of device timezone. See LEADERBOARD.md for why.
export function getCurrentWeekStartSGT(): string {
  const today = getUserLocalDate("Asia/Singapore");
  const [y, m, d] = today.split("-").map(Number);
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // Sunday=0, Monday=1
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  return addDaysToDate(today, -daysSinceMonday);
}
