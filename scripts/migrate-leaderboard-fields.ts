/**
 * One-shot migration: backfills the three leaderboard foundation fields
 * (xpThisWeek, weekStartDate, hiddenFromLeaderboard) onto existing user
 * docs that predate PR 1.
 *
 * When to run: after PR 1 merges, before PR 2 (leaderboard UI) ships.
 * PR 2 reads xpTotal directly, but any doc missing these fields will break
 * the `snap.data() as UserDoc` cast assumption once xpThisWeek is read.
 *
 * Idempotent: only sets fields that are actually missing on each doc via
 * updateDoc (never setDoc({merge: true})), so re-running is a no-op once
 * every doc has all three fields.
 *
 * Auth: TODO — this project has no existing Admin SDK / server-side auth
 * pattern. There is no service account file, no GOOGLE_APPLICATION_CREDENTIALS
 * usage, and `firebase-admin` is not currently an installed dependency
 * (checked package.json and node_modules — absent). Before running this
 * script you need to:
 *   1. `npm install firebase-admin` (not done here — instructed not to
 *      touch package.json in this PR)
 *   2. Generate a service account key from the Firebase console for
 *      project "kero-a0433" (see .firebaserc) and point
 *      GOOGLE_APPLICATION_CREDENTIALS at it, or pass the key explicitly
 *      to admin.credential.cert(...) below.
 * Flagging this rather than inventing a credentials pattern that doesn't
 * exist elsewhere in the codebase.
 */

import * as admin from "firebase-admin";
import { getCurrentWeekStartSGT } from "../services/date-utils";

admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  projectId: "kero-a0433",
});

const db = admin.firestore();

async function migrate() {
  const usersSnap = await db.collection("users").get();

  let migratedCount = 0;
  let skippedCount = 0;

  for (const docSnap of usersSnap.docs) {
    const data = docSnap.data();
    const updates: Record<string, unknown> = {};

    if (data.xpThisWeek === undefined) {
      updates.xpThisWeek = 0;
    }
    if (data.weekStartDate === undefined) {
      updates.weekStartDate = getCurrentWeekStartSGT();
    }
    if (data.hiddenFromLeaderboard === undefined) {
      updates.hiddenFromLeaderboard = false;
    }

    if (Object.keys(updates).length === 0) {
      skippedCount += 1;
      continue;
    }

    await docSnap.ref.update(updates);
    migratedCount += 1;
    console.log(`Migrated ${docSnap.id}:`, updates);
  }

  console.log(`\nDone. Migrated ${migratedCount} user(s), skipped ${skippedCount} already-migrated user(s).`);
}
migrate().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
