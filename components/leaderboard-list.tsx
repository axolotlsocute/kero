import type { ReactElement } from "react";
import { View, Text, FlatList, ActivityIndicator, StyleSheet, type RefreshControlProps } from "react-native";
import type { LeaderboardEntry } from "../services/leaderboard";

type Props = {
  entries: LeaderboardEntry[];
  loading: boolean;
  error: Error | null;
  refreshControl?: ReactElement<RefreshControlProps>;
  emptyStateMessage: string;
};

export default function LeaderboardList({ entries, loading, error, refreshControl, emptyStateMessage }: Props) {
  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#8bc34a" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error.message}</Text>
      </View>
    );
  }

  if (entries.length === 0) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyText}>{emptyStateMessage}</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={entries}
      keyExtractor={(item) => item.uid}
      contentContainerStyle={styles.listContent}
      refreshControl={refreshControl}
      renderItem={({ item, index }) => (
        <View style={[styles.row, item.isCurrentUser && styles.rowHighlighted]}>
          <Text style={styles.rank}>{index + 1}</Text>
          <Text style={styles.username} numberOfLines={1}>@{item.username}</Text>
          <Text style={styles.xp}>{item.xpThisWeek}</Text>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#0a0a0a" },
  errorText: { color: "#f44336", fontSize: 14, textAlign: "center", paddingHorizontal: 24 },
  emptyText: { color: "#888", fontSize: 14, textAlign: "center", paddingHorizontal: 24 },
  listContent: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40 },
  row: {
    flexDirection: "row", alignItems: "center", backgroundColor: "#1a1a1a",
    borderRadius: 10, borderWidth: 1, borderColor: "#333", padding: 12, marginBottom: 8,
  },
  rowHighlighted: { borderColor: "#8bc34a", backgroundColor: "#1a2418" },
  rank: { color: "#888", fontSize: 14, fontWeight: "bold", width: 32 },
  username: { flex: 1, color: "#fff", fontSize: 14, fontWeight: "600" },
  xp: { color: "#8bc34a", fontSize: 15, fontWeight: "bold" },
});
