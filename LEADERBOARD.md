# Leaderboard Feature — Design Notes & Known Limitations

## Architecture

PR 1 (this PR) is foundation only — no UI. It adds three fields to the user doc and updates the quiz-completion transaction. PR 2 adds the leaderboard screen.

The leaderboard (PR 2) sorts by `xpTotal` descending, tiebreak `createdAt` ascending. `xpTotal` already exists and is unchanged by this PR.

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
  hiddenFromLeaderboard — boolean, opt-out flag for PR 2's leaderboard screen (not read yet)
```

## Migration

`scripts/migrate-leaderboard-fields.ts` backfills the three fields above onto any existing user doc missing them. Run once after PR 1 merges, before PR 2 ships. It uses `updateDoc` with only the missing fields (never `setDoc({merge: true})`), so it's safe to re-run — a second run is a no-op once every doc has all three fields. See the script's header comment for the current gap in this project's server-side auth story (no Admin SDK dependency, no service account pattern) that needs to be resolved before the script can actually run.

## Planned migration to xpThisWeek in PR 3.
Sort key: currently xpTotal, planned migration to xpThisWeek in PR 3. The xpThisWeek field is populated in the background by PR 1's foundation specifically so this migration is a query change, not a data migration. The rationale for the swap: lifetime leaderboards go stale as early users lock top spots. Weekly resets keep the board contested.