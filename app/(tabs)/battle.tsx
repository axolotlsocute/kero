import { useCallback, useState } from "react";
import { View, Text, TouchableOpacity, Image, ScrollView, RefreshControl, StyleSheet, Alert } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { router } from "expo-router";
import { auth } from "../../services/firebase";
import {
  getFriends,
  getPendingRequests,
  acceptFriendRequest,
  declineFriendRequest,
  type Friend,
  type FriendRequest,
} from "../../services/friends";

export default function FriendsScreen() {
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      const [pending, friendList] = await Promise.all([getPendingRequests(uid), getFriends(uid)]);
      setRequests(pending);
      setFriends(friendList);
    } catch (e: any) {
      Alert.alert("Couldn't load friends", e.message ?? "Please try again.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const handleAccept = async (request: FriendRequest) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      await acceptFriendRequest(uid, request.id, request.fromUid);
      await load();
    } catch (e: any) {
      Alert.alert("Couldn't accept request", e.message ?? "Please try again.");
    }
  };

  const handleDecline = async (request: FriendRequest) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      await declineFriendRequest(uid, request.id, request.fromUid);
      setRequests((prev) => prev.filter((r) => r.id !== request.id));
    } catch (e: any) {
      Alert.alert("Couldn't decline request", e.message ?? "Please try again.");
    }
  };

  const handleChallenge = (friend: Friend) => {
    Alert.alert("Coming Soon", "Ghost battles will be available soon!");
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#8bc34a" />}
    >
      {requests.length > 0 && (
        <View style={styles.section}>
          <View style={styles.requestsHeaderRow}>
            <Text style={styles.sectionTitle}>Friend Requests</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{requests.length}</Text>
            </View>
          </View>

          {requests.map((request) => (
            <View key={request.id} style={styles.requestCard}>
              {request.fromPhotoURL ? (
                <Image source={{ uri: request.fromPhotoURL }} style={styles.avatar} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarEmoji}>🐸</Text>
                </View>
              )}
              <View style={styles.requestInfo}>
                <Text style={styles.displayName}>{request.fromDisplayName}</Text>
                <Text style={styles.username}>@{request.fromUsername}</Text>
              </View>
              <TouchableOpacity style={styles.acceptButton} onPress={() => handleAccept(request)}>
                <Text style={styles.acceptButtonText}>✅</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.declineButton} onPress={() => handleDecline(request)}>
                <Text style={styles.declineButtonText}>❌</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Your Friends ⚔️</Text>

        {friends.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>👥 Add friends below to challenge them!</Text>
          </View>
        ) : (
          friends.map((friend) => (
            <View key={friend.uid} style={styles.friendCard}>
              {friend.photoURL ? (
                <Image source={{ uri: friend.photoURL }} style={styles.avatar} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarEmoji}>🐸</Text>
                </View>
              )}
              <View style={styles.requestInfo}>
                <Text style={styles.displayName}>{friend.displayName}</Text>
                <Text style={styles.username}>@{friend.username}</Text>
              </View>
              <TouchableOpacity style={styles.challengeButton} onPress={() => handleChallenge(friend)}>
                <Text style={styles.challengeButtonText}>Challenge ⚔️</Text>
              </TouchableOpacity>
            </View>
          ))
        )}

        <TouchableOpacity style={styles.addFriendsButton} onPress={() => router.push("/add-friends")}>
          <Text style={styles.addFriendsButtonText}>➕ Add Friends</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a" },
  contentContainer: { paddingTop: 60, paddingHorizontal: 20, paddingBottom: 40 },
  section: { marginBottom: 28 },
  requestsHeaderRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: "bold", color: "#fff" },
  countBadge: {
    backgroundColor: "#8bc34a", borderRadius: 10, minWidth: 20, height: 20,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 5,
  },
  countBadgeText: { color: "#0a0a0a", fontSize: 12, fontWeight: "bold" },
  requestCard: {
    flexDirection: "row", alignItems: "center", backgroundColor: "#1a1a1a",
    borderRadius: 10, borderWidth: 1, borderColor: "#333", padding: 12, marginBottom: 10,
  },
  friendCard: {
    flexDirection: "row", alignItems: "center", backgroundColor: "#1a1a1a",
    borderRadius: 10, borderWidth: 1, borderColor: "#333", padding: 12, marginBottom: 10,
  },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  avatarPlaceholder: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: "#111",
    alignItems: "center", justifyContent: "center",
  },
  avatarEmoji: { fontSize: 22 },
  requestInfo: { flex: 1, marginLeft: 12 },
  displayName: { color: "#fff", fontSize: 15, fontWeight: "600" },
  username: { color: "#888", fontSize: 13, marginTop: 2 },
  acceptButton: { padding: 6, marginLeft: 4 },
  acceptButtonText: { fontSize: 20 },
  declineButton: { padding: 6, marginLeft: 4 },
  declineButtonText: { fontSize: 20 },
  challengeButton: {
    backgroundColor: "#8bc34a", paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8,
  },
  challengeButtonText: { color: "#fff", fontSize: 13, fontWeight: "bold" },
  emptyState: { alignItems: "center", paddingVertical: 24 },
  emptyText: { color: "#888", fontSize: 14, textAlign: "center" },
  addFriendsButton: {
    borderWidth: 1, borderColor: "#8bc34a", borderRadius: 10,
    paddingVertical: 12, alignItems: "center", marginTop: 12,
  },
  addFriendsButtonText: { color: "#8bc34a", fontSize: 14, fontWeight: "bold" },
});
