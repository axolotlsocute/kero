import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  serverTimestamp,
  increment,
  Timestamp,
} from "firebase/firestore";
import { db, auth } from "./firebase";

export type FriendRequestStatus = "pending" | "accepted" | "declined";

export interface FriendRequest {
  id: string;
  fromUid: string;
  fromUsername: string;
  fromDisplayName: string;
  fromPhotoURL: string | null;
  toUid: string;
  status: FriendRequestStatus;
  sentAt: Timestamp;
}

export interface Friend {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string | null;
  addedAt: Timestamp;
}

export interface UserSearchResult {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string | null;
}

function friendsRef(uid: string) {
  return collection(db, "users", uid, "friends");
}

function requestsRef(uid: string) {
  return collection(db, "users", uid, "friendRequests");
}

export async function searchUsers(queryText: string): Promise<UserSearchResult[]> {
  const normalized = queryText.trim().toLowerCase();
  if (!normalized) return [];

  const currentUid = auth.currentUser?.uid;
  const rangeEnd = normalized + String.fromCharCode(0xf8ff);
  const q = query(
    collection(db, "usernames"),
    where(documentId(), ">=", normalized),
    where(documentId(), "<=", rangeEnd),
    limit(10),
  );
  const snap = await getDocs(q);

  const results: UserSearchResult[] = [];
  for (const usernameDoc of snap.docs) {
    const uid = (usernameDoc.data().uid as string) ?? usernameDoc.id;
    if (uid === currentUid) continue;
    const userSnap = await getDoc(doc(db, "users", uid));
    if (!userSnap.exists()) continue;
    const data = userSnap.data();
    results.push({
      uid,
      username: usernameDoc.id,
      displayName: data.displayName ?? usernameDoc.id,
      photoURL: data.photoURL ?? null,
    });
  }
  return results;
}

// so the search UI can show "Pending" instead of "Add +"
export async function getSentPendingUids(uid: string): Promise<Set<string>> {
  const q = query(requestsRef(uid), where("fromUid", "==", uid), where("status", "==", "pending"));
  const snap = await getDocs(q);
  return new Set(snap.docs.map((d) => d.data().toUid as string));
}

export async function sendFriendRequest(fromUid: string, toUid: string): Promise<void> {
  const alreadyFriends = await getDoc(doc(db, "users", fromUid, "friends", toUid));
  if (alreadyFriends.exists()) throw new Error("You're already friends with this user.");

  const [sentByMe, sentToMe] = await Promise.all([
    getDocs(query(requestsRef(fromUid), where("toUid", "==", toUid), where("status", "==", "pending"))),
    getDocs(query(requestsRef(fromUid), where("fromUid", "==", toUid), where("status", "==", "pending"))),
  ]);
  if (!sentByMe.empty || !sentToMe.empty) throw new Error("A friend request is already pending with this user.");

  const fromUserSnap = await getDoc(doc(db, "users", fromUid));
  const fromData = fromUserSnap.data();

  const requestId = doc(requestsRef(fromUid)).id;
  const payload = {
    fromUid,
    fromUsername: fromData?.username ?? "",
    fromDisplayName: fromData?.displayName ?? "",
    fromPhotoURL: fromData?.photoURL ?? null,
    toUid,
    status: "pending" as const,
    sentAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, "users", fromUid, "friendRequests", requestId), payload);
  batch.set(doc(db, "users", toUid, "friendRequests", requestId), payload);
  await batch.commit();
}

export async function acceptFriendRequest(currentUid: string, requestId: string, otherUid: string): Promise<void> {
  const [currentSnap, otherSnap] = await Promise.all([
    getDoc(doc(db, "users", currentUid)),
    getDoc(doc(db, "users", otherUid)),
  ]);
  const currentData = currentSnap.data();
  const otherData = otherSnap.data();
  const now = Timestamp.now();

  const batch = writeBatch(db);
  batch.update(doc(db, "users", currentUid, "friendRequests", requestId), { status: "accepted" });
  batch.update(doc(db, "users", otherUid, "friendRequests", requestId), { status: "accepted" });
  batch.set(doc(db, "users", currentUid, "friends", otherUid), {
    username: otherData?.username ?? "",
    displayName: otherData?.displayName ?? "",
    photoURL: otherData?.photoURL ?? null,
    addedAt: now,
  });
  batch.set(doc(db, "users", otherUid, "friends", currentUid), {
    username: currentData?.username ?? "",
    displayName: currentData?.displayName ?? "",
    photoURL: currentData?.photoURL ?? null,
    addedAt: now,
  });
  batch.update(doc(db, "users", currentUid), { friendCount: increment(1) });
  batch.update(doc(db, "users", otherUid), { friendCount: increment(1) });
  await batch.commit();
}

export async function declineFriendRequest(currentUid: string, requestId: string, otherUid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, "users", currentUid, "friendRequests", requestId), { status: "declined" });
  batch.update(doc(db, "users", otherUid, "friendRequests", requestId), { status: "declined" });
  await batch.commit();
}

export async function removeFriend(currentUid: string, friendUid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, "users", currentUid, "friends", friendUid));
  batch.delete(doc(db, "users", friendUid, "friends", currentUid));
  batch.update(doc(db, "users", currentUid), { friendCount: increment(-1) });
  batch.update(doc(db, "users", friendUid), { friendCount: increment(-1) });
  await batch.commit();
}

export async function getFriends(uid: string): Promise<Friend[]> {
  const q = query(friendsRef(uid), orderBy("addedAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }) as Friend);
}

export async function getPendingRequests(uid: string): Promise<FriendRequest[]> {
  const q = query(
    requestsRef(uid),
    where("toUid", "==", uid),
    where("status", "==", "pending"),
    orderBy("sentAt", "desc"),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FriendRequest);
}
