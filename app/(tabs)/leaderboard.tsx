import { useState } from "react";
import { View, Text, TouchableOpacity, RefreshControl, StyleSheet } from "react-native";
import LeaderboardList from "../../components/leaderboard-list";
import { useGlobalLeaderboard, useFriendsLeaderboard } from "../../services/leaderboard";

type Tab = "global" | "friends";

export default function RanksScreen() {
  const [selectedTab, setSelectedTab] = useState<Tab>("global");

  const global = useGlobalLeaderboard();
  const friends = useFriendsLeaderboard();

  return (
    <View style={styles.container}>
      <View style={styles.segmentedControl}>
        <TouchableOpacity
          style={[styles.segment, selectedTab === "global" && styles.segmentActive]}
          onPress={() => setSelectedTab("global")}
        >
          <Text style={[styles.segmentText, selectedTab === "global" && styles.segmentTextActive]}>Global</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segment, selectedTab === "friends" && styles.segmentActive]}
          onPress={() => setSelectedTab("friends")}
        >
          <Text style={[styles.segmentText, selectedTab === "friends" && styles.segmentTextActive]}>Friends</Text>
        </TouchableOpacity>
      </View>

      {selectedTab === "global" ? (
        <LeaderboardList
          entries={global.entries}
          loading={global.loading}
          error={global.error}
          emptyStateMessage="No one has earned XP yet. Complete a quiz to be the first!"
        />
      ) : (
        <LeaderboardList
          entries={friends.entries}
          loading={friends.loading}
          error={friends.error}
          emptyStateMessage="Add friends to see them here."
          refreshControl={
            <RefreshControl refreshing={friends.refreshing} onRefresh={friends.refresh} tintColor="#8bc34a" />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a", paddingTop: 60 },
  segmentedControl: {
    flexDirection: "row", marginHorizontal: 20, marginBottom: 16,
    backgroundColor: "#1a1a1a", borderRadius: 10, borderWidth: 1, borderColor: "#333", padding: 4,
  },
  segment: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: "center" },
  segmentActive: { backgroundColor: "#8bc34a" },
  segmentText: { color: "#888", fontSize: 14, fontWeight: "bold" },
  segmentTextActive: { color: "#fff" },
});
