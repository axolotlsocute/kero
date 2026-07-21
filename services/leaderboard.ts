export type WeeklyXpInput = {
  xpThisWeek: number;
  weekStartDate: string;
};

export type WeeklyXpResult = {
  xpThisWeek: number;
  weekStartDate: string;
  didReset: boolean;
};

export function applyWeeklyXpIncrement(
  state: WeeklyXpInput,
  currentWeekStart: string,
  xpEarned: number,
): WeeklyXpResult {
  const didReset = state.weekStartDate < currentWeekStart;
  return {
    xpThisWeek: (didReset ? 0 : state.xpThisWeek) + xpEarned,
    weekStartDate: didReset ? currentWeekStart : state.weekStartDate,
    didReset,
  };
}
