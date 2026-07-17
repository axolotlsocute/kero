import { useCallback, useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Alert } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { router } from "expo-router";
import { Trash2 } from "lucide-react-native";
import { auth } from "../../services/firebase";
import { getSavedBatches, removeBatch, type SavedBatch } from "../../services/spacedRepetition";

function isDue(b: SavedBatch): boolean {
  return b.nextReviewDate.toMillis() <= Date.now();
}

function masteryBadge(interval: number): { emoji: string; label: string } {
  if (interval >= 14) return { emoji: "🟢", label: "Mastered" };
  if (interval >= 3) return { emoji: "🟡", label: "Learning" };
  return { emoji: "🔴", label: "New/Weak" };
}

export default function QuizScreen() {
  const [savedBatches, setSavedBatches] = useState<SavedBatch[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(true);

  const loadSavedBatches = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setSavedBatches([]);
      setLoadingSaved(false);
      return;
    }
    try {
      const batches = await getSavedBatches(uid);
      setSavedBatches(batches);
    } catch (e: any) {
      Alert.alert("Couldn't load saved lessons", e.message ?? "Please try again.");
    } finally {
      setLoadingSaved(false);
    }
  }, []);

  // refetch on focus so review results show up
  useFocusEffect(
    useCallback(() => {
      loadSavedBatches();
    }, [loadSavedBatches])
  );

  const handleDeleteSaved = (batch: SavedBatch) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    Alert.alert("Remove saved topic?", "This will remove all 3 questions from your review queue.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await removeBatch(uid, batch.id);
            setSavedBatches((prev) => prev.filter((item) => item.id !== batch.id));
          } catch (e: any) {
            Alert.alert("Couldn't remove topic", e.message ?? "Please try again.");
          }
        },
      },
    ]);
  };

  const dueCount = savedBatches.filter(isDue).length;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <Text style={styles.header}>QUIZ</Text>
      <Text style={styles.subheader}>Take quizzes from the Feed — missed topics land here for review.</Text>

      <View style={styles.dueBar}>
        <Text style={[styles.dueText, dueCount > 0 ? styles.dueTextActive : styles.dueTextInactive]}>
          {dueCount} topic{dueCount === 1 ? "" : "s"} due for review
        </Text>
      </View>

      {dueCount > 0 && (
        <TouchableOpacity
          style={styles.startReviewButton}
          onPress={() => router.push("/spaced-review")}
        >
          <Text style={styles.startReviewText}>Start Review</Text>
        </TouchableOpacity>
      )}

      <Text style={styles.sectionTitle}>Saved Lessons</Text>

      {loadingSaved ? (
        <Text style={styles.placeholder}>Loading saved lessons…</Text>
      ) : savedBatches.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>📭</Text>
          <Text style={styles.placeholder}>
            No saved lessons yet — a wrong answer or bookmarked video will land its 3 questions here.
          </Text>
        </View>
      ) : (
        <View style={styles.savedList}>
          {savedBatches.map((batch) => {
            const badge = masteryBadge(batch.interval);
            const due = isDue(batch);
            return (
              <View key={batch.id} style={styles.savedCard}>
                <View style={styles.savedCardMain}>
                  <Text style={styles.savedQuestionText} numberOfLines={1}>
                    {batch.sourceVideoId ?? "Saved Quiz"}
                  </Text>
                  <Text style={styles.savedSubText}>{batch.questions.length} questions</Text>
                  <View style={styles.savedTagsRow}>
                    <Text style={styles.badgeText}>{badge.emoji} {badge.label}</Text>
                    {due && <Text style={styles.dueTag}>Due</Text>}
                  </View>
                </View>
                <TouchableOpacity onPress={() => handleDeleteSaved(batch)} style={styles.deleteButton}>
                  <Trash2 size={18} color="#888" />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a" },
  contentContainer: { paddingTop: 60, paddingHorizontal: 24, paddingBottom: 40 },
  header: { fontSize: 20, fontWeight: "bold", color: "#8bc34a", letterSpacing: 2 },
  subheader: { fontSize: 14, color: "#aaa", marginTop: 4, marginBottom: 24 },
  sectionTitle: { fontSize: 16, fontWeight: "bold", color: "#fff", marginBottom: 8 },
  placeholder: { color: "#555", fontSize: 13 },
  dueBar: {
    backgroundColor: "#111", borderRadius: 10, borderWidth: 1, borderColor: "#333",
    padding: 12, marginBottom: 12,
  },
  dueText: { fontSize: 14, fontWeight: "600" },
  dueTextActive: { color: "#8bc34a" },
  dueTextInactive: { color: "#888" },
  startReviewButton: {
    backgroundColor: "#8bc34a", paddingVertical: 12,
    borderRadius: 10, alignItems: "center", marginBottom: 24,
  },
  startReviewText: { color: "#fff", fontSize: 15, fontWeight: "bold" },
  emptyState: { alignItems: "center", paddingVertical: 24 },
  emptyEmoji: { fontSize: 36, marginBottom: 8 },
  savedList: { gap: 10 },
  savedCard: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: "#1a1a1a", borderRadius: 10, borderWidth: 1, borderColor: "#333",
    padding: 12, marginBottom: 10,
  },
  savedCardMain: { flex: 1, marginRight: 12 },
  savedQuestionText: { color: "#fff", fontSize: 14, marginBottom: 2 },
  savedSubText: { color: "#666", fontSize: 12, marginBottom: 6 },
  savedTagsRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  badgeText: { color: "#aaa", fontSize: 12 },
  dueTag: {
    color: "#8bc34a", fontSize: 11, fontWeight: "bold",
    borderWidth: 1, borderColor: "#8bc34a", borderRadius: 6,
    paddingHorizontal: 6, paddingVertical: 2,
  },
  deleteButton: { padding: 6 },
});
