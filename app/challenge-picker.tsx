import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Alert, ActivityIndicator } from "react-native";
import { auth } from "../services/firebase";
import { getSavedBatches, type SavedBatch } from "../services/spacedRepetition";
import { sendChallenge } from "../services/challenges";

export default function ChallengePickerModal() {
  const { friendUid, friendDisplayName } = useLocalSearchParams<{
    friendUid: string;
    friendDisplayName: string;
  }>();

  const [batches, setBatches] = useState<SavedBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState<string | null>(null);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setLoading(false);
      return;
    }
    getSavedBatches(uid)
      .then(setBatches)
      .catch((e: any) => Alert.alert("Couldn't load saved topics", e.message ?? "Please try again."))
      .finally(() => setLoading(false));
  }, []);

  const handlePick = async (batch: SavedBatch) => {
    const uid = auth.currentUser?.uid;
    if (!uid || !friendUid) return;
    setSendingId(batch.id);
    try {
      await sendChallenge(uid, friendUid, batch);
      Alert.alert("Challenge sent!", `${friendDisplayName ?? "Your friend"} will see it in their Friends tab.`);
      router.back();
    } catch (e: any) {
      Alert.alert("Couldn't send challenge", e.message ?? "Please try again.");
    } finally {
      setSendingId(null);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#8bc34a" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.subheader}>
        Challenge {friendDisplayName ?? "your friend"} on one of your saved topics
      </Text>

      {batches.length === 0 ? (
        <View style={styles.centered}>
          <Text style={styles.emptyEmoji}>📭</Text>
          <Text style={styles.placeholder}>
            You have no saved topics yet — get a question wrong or bookmark one from a quiz to build your challenge list.
          </Text>
        </View>
      ) : (
        <ScrollView>
          {batches.map((batch) => (
            <TouchableOpacity
              key={batch.id}
              style={styles.batchCard}
              onPress={() => handlePick(batch)}
              disabled={sendingId !== null}
            >
              <View style={styles.batchInfo}>
                <Text style={styles.batchName} numberOfLines={1}>
                  {batch.sourceVideoId ?? "Saved Quiz"}
                </Text>
                <Text style={styles.batchSubText}>{batch.questions.length} questions</Text>
              </View>
              <Text style={styles.sendText}>{sendingId === batch.id ? "Sending…" : "Send ⚔️"}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a", paddingTop: 16, paddingHorizontal: 20 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  subheader: { color: "#aaa", fontSize: 14, marginBottom: 16 },
  emptyEmoji: { fontSize: 36, marginBottom: 8 },
  placeholder: { color: "#555", fontSize: 13, textAlign: "center", paddingHorizontal: 20 },
  batchCard: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: "#1a1a1a", borderRadius: 10, borderWidth: 1, borderColor: "#333",
    padding: 14, marginBottom: 10,
  },
  batchInfo: { flex: 1, marginRight: 12 },
  batchName: { color: "#fff", fontSize: 15, fontWeight: "600" },
  batchSubText: { color: "#666", fontSize: 12, marginTop: 2 },
  sendText: { color: "#8bc34a", fontSize: 14, fontWeight: "bold" },
});
