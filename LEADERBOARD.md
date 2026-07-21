# Leaderboard Feature — Design Notes & Known Limitations

## Architecture

PR 1 (this PR) is foundation only — no UI. It adds three fields to the user doc and updates the quiz-completion transaction. PR 2 adds the leaderboard screen.

The leaderboard (PR 2) sorted by `xpTotal` descending, tiebreak `createdAt` ascending. `xpTotal` already existed and was unchanged by that PR. **PR 3 retires this as the sort key** — see the "Sort key swap (PR 3)" section below.

`xpThisWeek` is written on every quiz completion but read by no UI yet. It exists as insurance: if `xpTotal` ever proves to be a bad sort key (e.g. it never resets, so early users accumulate an insurmountable lead), the sort key can be swapped to `xpThisWeek` without a migration, because the field has been populated all along.

The week boundary is fixed at **Monday 00:00 Asia/Singapore**, the same instant for every user regardless of their device timezone. This is a deliberate divergence from how streaks compute "today" — `lastCompletionDate` uses the user's own local date (`userDoc.timezone`), because a streak is a personal, device-clock-relative thing. A leaderboard week is a shared, global thing; if it used each user's local timezone, users in different timezones would be comparing XP totals accumulated over different real-world time windows. `getCurrentWeekStartSGT()` in `services/date-utils.ts` is hardcoded to `Asia/Singapore` for this reason — it takes no timezone parameter, unlike every other function in that file.

Reset is opportunistic, mirroring the streak evaluator's on-write pattern: there is no cron. On every quiz completion, the transaction compares the stored `weekStartDate` to the current SGT week start. If the stored date is older, `xpThisWeek` resets to 0 before the new XP is added, and `weekStartDate` advances to the current week. The pure comparison/reset logic is `applyWeeklyXpIncrement()` in `services/leaderboard.ts`, called from `handleQuizCompletion` in `app/quiz-modal.tsx` inside the existing transaction — no second Firestore read.

## Known Limitations

### Inactive users have a stale xpThisWeek between quiz completions

Because reset is opportunistic (on-write only, no on-read path like streaks have via `evaluateStreakOnOpen`), a user who stops playing mid-week keeps whatever `xpThisWeek` value they had until their next quiz completion — potentially weeks later. This is harmless today since nothing reads the field. If PR 2 or a later PR ever sorts or filters by `xpThisWeek`, it must treat a stale `weekStartDate` as "this user's real xpThisWeek is 0," not trust the stored number at face value.

### Bare snapshot cast means pre-migration docs aren't caught at runtime

`subscribeToUserDoc()` and `getUserDoc()` both do `snap.data() as UserDoc` — a compile-time-only cast with no runtime validation. A user doc that predates PR 1 and is missing `xpThisWeek`/`weekStartDate`/`hiddenFromLeaderboard` will type-check as a valid `UserDoc` while actually being `undefined` at those keys. The migration script (`scripts/migrate-leaderboard-fields.ts`) must run against all existing users before PR 2 ships, or any code that reads these fields will see `undefined` instead of a real value.

### No server-side anti-cheat

Same situation as streaks (see `DevNotes.md`): Firestore rules only enforce "user can write their own doc," not any value constraints. A client could write an arbitrary `xpThisWeek` or `xpTotal`. Out of scope for this PR series per the locked decisions — no anti-abuse work.

## Timestamp Field Conventions

No new Timestamp fields in this PR. `weekStartDate` is a `YYYY-MM-DD` string, exactly like `lastCompletionDate` and `lastFreezeUsedDate` — not a Firestore `Timestamp`. This is deliberate: it sidesteps both of the Timestamp pitfalls documented in `DevNotes.md` (the `serverTimestamp()`-returns-null-on-pending-write issue, and the Timestamp-serializes-to-a-plain-object-through-AsyncStorage issue) entirely, since plain strings round-trip through the Firestore cache and `AsyncStorage` with no special handling required.

## Data Model

```
users/{uid}: (new fields added by PR 1)
  xpThisWeek           — number, XP earned since weekStartDate, reset opportunistically
  weekStartDate        — "YYYY-MM-DD", most recent Monday 00:00 SGT as of last write
  hiddenFromLeaderboard — boolean, opt-out flag for the Global leaderboard only (PR 3)
```

### `hiddenFromLeaderboard` semantics (clarified PR 3)

`hiddenFromLeaderboard: true` removes the user from the **Global leaderboard only** — `rankForGlobalLeaderboard` filters these users out. It has **no effect on the Friends leaderboard** — `rankForFriendsLeaderboard` does not check this field at all, so hidden users still appear there.

Rationale: friendship is an explicit mutual opt-in (both sides accepted a friend request), so there's no privacy concern in a friend seeing your weekly XP. Hiding is specifically about opting out of the *public*, un-opted-into Global board.

## Migration

`scripts/migrate-leaderboard-fields.ts` backfills the three fields above onto any existing user doc missing them. Run once after PR 1 merges, before PR 2 ships. It uses `updateDoc` with only the missing fields (never `setDoc({merge: true})`), so it's safe to re-run — a second run is a no-op once every doc has all three fields. See the script's header comment for the current gap in this project's server-side auth story (no Admin SDK dependency, no service account pattern) that needs to be resolved before the script can actually run.

## Sort key swap (PR 3)

Global and Friends leaderboards now sort by `xpThisWeek` descending, tiebreak `createdAt` ascending — `xpTotal` is retired as the leaderboard sort/display field (it remains on the user doc and is still shown on the Profile screen as the lifetime-XP stat, unrelated to ranking). This was a query change, not a data migration, exactly as anticipated: `xpThisWeek` had been populated in the background since PR 1.

Rationale: lifetime leaderboards go stale as early users lock top spots. Weekly resets keep the board contested.

The zero-exclusion filter on the Global leaderboard also moved from `xpTotal !== 0` to `xpThisWeek !== 0`. The Friends leaderboard still keeps zero-XP friends (unchanged).

Both the old `(hiddenFromLeaderboard ASC, xpTotal DESC)` composite index and the new `(hiddenFromLeaderboard ASC, xpThisWeek DESC)` index exist side by side in `firestore.indexes.json`. The old one is left in place for now; removing it is a future cleanup once the new query is confirmed stable in production.

## Dual reset trigger (PR 3)

The weekly reset now has two trigger points, mirroring why streaks need both an on-write and an on-open path:

- **`applyWeeklyXpIncrement`** (on quiz completion, in the existing transaction) — reset fires opportunistically when `weekStartDate` is stale, same as PR 1.
- **`evaluateWeeklyResetOnOpen`** (on app open, in `app/index.tsx`, called right after `evaluateStreakOnOpen`) — added in PR 3 because the on-write reset alone left a gap: a user who opens the app after Monday but hasn't done a quiz yet would see a stale `weekStartDate`/`xpThisWeek`, and the recap modal would have no accurate `xpLastWeek` to show. Both functions share a private `computeWeeklyReset` helper for the identical "is the week stale, what do `weekStartDate`/`xpLastWeek` become" logic; each handles its own `xpThisWeek` differently (one adds `xpEarned`, the other doesn't since no XP is being earned on open).

Both paths are needed — neither alone is sufficient, same as `evaluateStreak` + `evaluateStreakOnOpen` for streaks.

## New fields (PR 3)

- `xpLastWeek: number` — the user's `xpThisWeek` total captured at the moment a reset was detected (by either trigger). This is what the recap modal displays. Defaults to `0` for new users.
- `lastWeekRecapShownAt: string` (`YYYY-MM-DD`, SGT Monday) — idempotency field for the recap modal, mirroring `weekStartDate`'s own string-based convention rather than a Timestamp (see "Timestamp Field Conventions" above — this field is never compared against a Timestamp, so there's no serialization pitfall to sidestep in the first place). The recap trigger (`getWeeklyRecapTrigger` in `services/modals.ts`) fires when `xpLastWeek > 0` and `lastWeekRecapShownAt < currentWeekStart`.

**Known limitation:** new users' `lastWeekRecapShownAt` defaults to the *current* SGT Monday (same value as `weekStartDate`), not `null` or an old date. This is intentional — it prevents a brand-new user from seeing "You earned 0 XP last week!" on their registration day, since they were never around for a "last week" to recap.

## Weekly recap modal (PR 3)

Extends the existing streak modal orchestration pattern in `components/streak-modals.tsx` (same `<Modal transparent animationType="fade">` shape as `MilestoneCelebration`/`HeartbreakModal`/`StreakSavedModal`, same dismiss-writes-a-Firestore-field idempotency approach via `dismissWeeklyRecap`). It's the lowest-priority modal — suppressed whenever heartbreak, milestone, or streak-saved would otherwise show. Unlike the milestone celebration, it has no confetti or scale animation — just the `Modal`'s own fade, since it's a small recap rather than a celebration.