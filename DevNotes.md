# Streaks Feature — Design Notes & Known Limitations

## Architecture

Dev Note: These docs were originally written by humans, but polished and formatted with the help of AI to maximize clarity and readability.

Streaks use **lazy evaluation** — no server-side cron. The streak state is computed:

- **On quiz completion (on-write):** increments streak if it's a new calendar day.
- **On app open (on-read):** detects missed days, consumes freezes or resets streak.

Both paths call the same pure function `evaluateStreak()` to ensure consistency.

## Known Limitations

### No server-side anti-cheat

Firestore security rules can enforce "user can only write their own doc" but **cannot** enforce streak-increment logic (e.g., preventing a client from setting `currentStreak: 9999`). V1 has effectively zero server-side anti-abuse enforcement.

**Mitigation path:** Move the streak transaction into a Cloud Function. The client sends a "quiz completed" event; the function validates and updates the streak atomically.

### Offline completions use client timestamps

Quiz completions record `localDate` computed from the device clock at completion time, not a server timestamp. This is intentional — a server timestamp converted to the user's timezone could disagree with what the user saw on their clock. But it means a user with a wrong device clock could record completions on incorrect dates.

### Eastward timezone travel can cost a streak day

Flying east (e.g., LA → Tokyo) shortens "today." A user who completed a lesson at 11pm in LA, then lands in Tokyo where it's already tomorrow-evening, may find they've "missed" a day. Streak freezes absorb this. No grace window or special handling is implemented.

### XP farming is possible but uninteresting

The XP formula awards a 10 XP floor even for 0-correct quizzes. A user could farm XP by repeatedly failing quizzes. This is low-impact since XP currently only buys streak freezes (capped at 2), and the time investment makes it self-limiting.

## Modal Priority

Modal triggers must only be computed on post-evaluation state. The evaluation gate (`services/evaluation-gate.ts`) enforces this — `StreakModals` does not compute triggers or render any modal until `evaluateStreakOnOpen` in `index.tsx` has completed. Computing triggers on a raw Firestore snapshot is a bug: the snapshot may reflect pre-evaluation state if `evaluateStreakOnOpen` hasn't finished writing yet.

The gate is a module-level flag with two states: `evaluating` (default on app launch) and `complete` (set after evaluation finishes). It resets to `evaluating` on auth change (user logs out or switches accounts). This ensures each session's evaluation runs before any modals appear.

**Residual race caveat:** There is a theoretical one-frame race where `setEvaluationComplete()` fires before Firestore's `onSnapshot` has delivered the post-evaluation doc state to `StreakModals`. This would cause one render cycle where `evaluationDone` is true but `userDoc` still reflects the pre-evaluation snapshot. In practice this does not occur: Firestore's local-cache `onSnapshot` fires synchronously with `updateDoc` resolution, and React 19's automatic batching merges both state updates into a single render. If a regression report ever describes a modal flashing briefly before being replaced by the correct modal, the fix is to pass the post-evaluation `userDoc` data directly to the gate flip rather than relying on `onSnapshot` to deliver it independently.

### Save event cleanup on loss

When a streak loss event occurs, `evaluateStreakOnOpen` clears `lastFreezeUsedDate` (set to null) and `freezesConsumedLastEval` (set to 0) in the Firestore write. A save event only persists in the doc while the streak it saved is still alive. This is enforced at the write layer, not the modal trigger layer — `getModalTriggers` never sees stale save data after a loss.

This covers two cases:

- **Concurrent save + loss in one evaluation** (e.g., 3 missed days with only 1 freeze: freeze consumed but streak still lost). Freezes are deducted from inventory but no save event is recorded because no streak was saved.
- **Stale save from a prior evaluation** (e.g., freeze saved the streak last week, then the user misses days and loses it this week). The loss write clears the old save data so the save modal doesn't re-fire after heartbreak dismissal.

## Timestamp Field Conventions

Fields compared in modal trigger logic (`getModalTriggers` in `services/modals.ts`) must use client-side `Timestamp.now()` at write time, not `serverTimestamp()`. The reason: when a write uses `serverTimestamp()`, the `onSnapshot` pending-write delivery returns `null` for that field until the server confirms. Trigger logic running on the pending-write snapshot sees `null` and silently skips the trigger.

Fields used only for audit purposes (e.g., `createdAt`) can use `serverTimestamp()` because they are never read by trigger logic.

**Trigger-comparison fields (must use `Timestamp.now()`):**
- `streakLostAt` — compared in heartbreak trigger
- `lastSeenStreakLossAt` — compared against `streakLostAt` on dismiss
- `lastSeenFreezeUseAt` — compared against `lastFreezeUsedDate` on dismiss
- `lastFreezeUsedDate` — already a `YYYY-MM-DD` string, not a timestamp; no change needed

**Audit-only fields (use `serverTimestamp()`):**
- `createdAt`
- `completedAt` (on completion subcollection)

## Firestore Timestamp Serialization on React Native

Firestore `Timestamp` values written to the local cache on React Native are serialized to plain objects (`{ seconds: number, nanoseconds: number }`) when the cache round-trips through AsyncStorage. The class methods (`toDate()`, `toMillis()`) are not preserved across serialization. Any function reading a timestamp field from a doc snapshot must handle three shapes: a JS `Date`, a `Timestamp` class instance (with `toDate()`), or the serialized plain object. `toMs()` in `services/modals.ts` is the canonical handler — use it for any new timestamp comparison.

## Common Test-Fixture Pitfalls

This feature has shipped four bugs where unit tests passed but live code failed. Each was caused by test fixtures using a doc shape that the live Firestore SDK does not actually produce:

1. **PR 3 (stale save):** Test fixture had `lastFreezeUsedDate` set in a way the live evaluator wouldn't write — it persisted across a loss event, but live code clears it on loss.
2. **PR 4 (priority):** Test fixture had `currentStreak: 7` + `streakLostAt: set` simultaneously. The live evaluator writes these atomically as `currentStreak: 0` + `streakLostAt: set`. The impossible intermediate state made the priority gate look correct when it wasn't.
3. **PR 4 (gating):** Test fixture skipped the `onSnapshot` pending-write delivery sequence entirely. Live code sees a snapshot where `serverTimestamp()` fields are `null` until server confirmation.
4. **PR 4 (serialization):** Test fixture used JS `Date` objects for timestamp fields. Live `onSnapshot` on React Native delivers plain `{ seconds, nanoseconds }` objects after AsyncStorage round-trip, with no class methods.

For any new test in this feature, ask: *"Is this fixture the actual shape `onSnapshot` would deliver in production, or a convenient shape I constructed for the test?"* If the second, the test does not protect against the bug it claims to protect against.

## Data Model

```
users/{uid}:
  timezone           — IANA timezone, auto-detected from device
  xpBalance          — spendable XP
  xpTotal            — lifetime XP earned (never decreases)
  currentStreak      — consecutive days
  longestStreak      — personal best
  lastCompletionDate — "YYYY-MM-DD" in user's local tz, or null
  streakFreezes      — held count (max 2)
  lastFreezeUsedDate — "YYYY-MM-DD" or null
  lastSeenStreakLossAt  — Timestamp | null (heartbreak modal idempotency)
  lastSeenFreezeUseAt   — Timestamp | null ("streak saved" modal idempotency)
  lastSeenMilestone     — number (highest milestone already celebrated)
  streakLostAt          — Timestamp | null (when the most recent loss was detected)
  streakLostPrevious    — number (streak count before the loss, for modal display)
  freezesConsumedLastEval — number (freezes consumed in the last evaluation)
  createdAt          — Timestamp

users/{uid}/completions/{auto-id}:
  type               — "quiz"
  score              — number correct
  totalQuestions     — total questions
  xpEarned           — XP awarded
  localDate          — "YYYY-MM-DD" at completion time
  completedAt        — server Timestamp
```
