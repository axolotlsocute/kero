import { useEffect, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, Image, ScrollView, StyleSheet, Alert } from "react-native";
import { Trash2 } from "lucide-react-native";
import { auth } from "../services/firebase";
import {
  getFriends,
  getSentPendingUids,
  searchUsers,
  sendFriendRequest,
  removeFriend,
  type Friend,
  type UserSearchResult,
} from "../services/friends";

type SearchStatus = "none" | "pending" | "friends";

export default function AddFriendsScreen() {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [sentPendingUids, setSentPendingUids] = useState<Set<string>>(new Set());
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  const loadData = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      const [friendList, pendingUids] = await Promise.all([getFriends(uid), getSentPendingUids(uid)]);
      setFriends(friendList);
      setSentPendingUids(pendingUids);
    } catch (e: any) {
      Alert.alert("Couldn't load friends", e.message ?? "Please try again.");
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // debounced search, fires 500ms after typing stops
  useEffect(() => {
    if (!searchText.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        setSearchResults(await searchUsers(searchText));
      } catch (e: any) {
        Alert.alert("Search failed", e.message ?? "Please try again.");
      } finally {
        setSearchLoading(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [searchText]);

  const searchStatus = (result: UserSearchResult): SearchStatus => {
    if (friends.some((f) => f.uid === result.uid)) return "friends";
    if (sentPendingUids.has(result.uid)) return "pending";
    return "none";
  };

  const handleSendRequest = async (result: UserSearchResult) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      await sendFriendRequest(uid, result.uid);
      setSentPendingUids((prev) => new Set(prev).add(result.uid));
    } catch (e: any) {
      Alert.alert("Couldn't send request", e.message ?? "Please try again.");
    }
  };

  const handleRemoveFriend = (friend: Friend) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    Alert.alert("Remove friend?", `Remove @${friend.username} from your friends?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await removeFriend(uid, friend.uid);
            setFriends((prev) => prev.filter((f) => f.uid !== friend.uid));
          } catch (e: any) {
            Alert.alert("Couldn't remove friend", e.message ?? "Please try again.");
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.searchInput}
        placeholder="Search by username..."
        placeholderTextColor="#888"
        value={searchText}
        onChangeText={setSearchText}
        autoCapitalize="none"
      />

      <ScrollView style={styles.scroll}>
        {searchLoading && <Text style={styles.placeholder}>Searching…</Text>}

        {searchResults.map((result) => {
          const status = searchStatus(result);
          return (
            <View key={result.uid} style={styles.resultCard}>
              {result.photoURL ? (
                <Image source={{ uri: result.photoURL }} style={styles.cardAvatar} />
              ) : (
                <View style={styles.avatarPlaceholderSmall}>
                  <Text style={styles.avatarEmoji}>🐸</Text>
                </View>
              )}
              <View style={styles.resultInfo}>
                <Text style={styles.cardName}>{result.displayName}</Text>
                <Text style={styles.cardUsername}>@{result.username}</Text>
              </View>
              {status === "friends" ? (
                <View style={[styles.statusButton, styles.statusFriends]}>
                  <Text style={styles.statusFriendsText}>Friends ✓</Text>
                </View>
              ) : status === "pending" ? (
                <View style={[styles.statusButton, styles.statusPending]}>
                  <Text style={styles.statusPendingText}>Pending</Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={[styles.statusButton, styles.statusAdd]}
                  onPress={() => handleSendRequest(result)}
                >
                  <Text style={styles.statusAddText}>Add +</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })}

        <View style={styles.divider} />

        {friends.length === 0 ? (
          <Text style={styles.placeholder}>No friends yet — search above to add some!</Text>
        ) : (
          friends.map((friend) => (
            <View key={friend.uid} style={styles.resultCard}>
              {friend.photoURL ? (
                <Image source={{ uri: friend.photoURL }} style={styles.cardAvatar} />
              ) : (
                <View style={styles.avatarPlaceholderSmall}>
                  <Text style={styles.avatarEmoji}>🐸</Text>
                </View>
              )}
              <View style={styles.resultInfo}>
                <Text style={styles.cardName}>{friend.displayName}</Text>
                <Text style={styles.cardUsername}>@{friend.username}</Text>
              </View>
              <TouchableOpacity onPress={() => handleRemoveFriend(friend)} style={styles.deleteButton}>
                <Trash2 size={18} color="#888" />
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a", paddingTop: 16, paddingHorizontal: 20 },
  searchInput: {
    backgroundColor: "#1a1a1a", color: "#fff", padding: 12,
    borderRadius: 8, fontSize: 15, borderWidth: 1, borderColor: "#333", marginBottom: 12,
  },
  scroll: { flex: 1 },
  placeholder: { color: "#555", fontSize: 13, paddingVertical: 8 },
  resultCard: {
    flexDirection: "row", alignItems: "center", backgroundColor: "#1a1a1a",
    borderRadius: 10, borderWidth: 1, borderColor: "#333", padding: 10, marginBottom: 8,
  },
  cardAvatar: { width: 40, height: 40, borderRadius: 20 },
  avatarPlaceholderSmall: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: "#111",
    alignItems: "center", justifyContent: "center",
  },
  avatarEmoji: { fontSize: 20 },
  resultInfo: { flex: 1, marginLeft: 10 },
  cardName: { color: "#fff", fontSize: 14, fontWeight: "600" },
  cardUsername: { color: "#888", fontSize: 12, marginTop: 2 },
  statusButton: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8 },
  statusAdd: { backgroundColor: "#8bc34a" },
  statusAddText: { color: "#fff", fontSize: 12, fontWeight: "bold" },
  statusPending: { backgroundColor: "#333" },
  statusPendingText: { color: "#888", fontSize: 12, fontWeight: "bold" },
  statusFriends: { borderWidth: 1, borderColor: "#8bc34a" },
  statusFriendsText: { color: "#8bc34a", fontSize: 12, fontWeight: "bold" },
  divider: { height: 1, backgroundColor: "#333", marginVertical: 16 },
  deleteButton: { padding: 6 },
});
