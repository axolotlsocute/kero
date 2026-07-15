import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View, Alert } from "react-native";
import { auth } from "../services/firebase";
import { getDueQuestions, recordReview, type SavedQuestion } from "../services/spacedRepetition";

export default function SpacedReviewModal() {
  const [loading, setLoading] = useState(true);
  const [queue, setQueue] = useState<SavedQuestion[]>([]);
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setLoading(false);
      return;
    }
    getDueQuestions(uid)
      .then(setQueue)
      .catch((e: any) => Alert.alert("Couldn't load review queue", e.message ?? "Please try again."))
      .finally(() => setLoading(false));
  }, []);

  const handleSelect = async (index: number) => {
    if (selected !== null) return;
    setSelected(index);
    const q = queue[current];
    const wasCorrect = index === q.correctIndex;
    if (wasCorrect) setCorrectCount((c) => c + 1);

    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        await recordReview(uid, q.id, wasCorrect);
      } catch (e: any) {
        Alert.alert("Couldn't save review progress", e.message ?? "Please try again.");
      }
    }
  };

  const handleNext = () => {
    if (current < queue.length - 1) {
      setCurrent(current + 1);
      setSelected(null);
    } else {
      setFinished(true);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#8bc34a" />
      </View>
    );
  }

  if (queue.length === 0) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.emoji}>🎉</Text>
        <Text style={styles.scoreTitle}>Nothing due right now!</Text>
        <TouchableOpacity style={styles.doneButton} onPress={() => router.back()}>
          <Text style={styles.doneButtonText}>Back to Profile</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (finished) {
    const toRevisit = queue.length - correctCount;
    return (
      <View style={styles.container}>
        <Text style={styles.scoreTitle}>Review Complete!</Text>
        <Text style={styles.summaryText}>
          You reviewed {queue.length} question{queue.length === 1 ? "" : "s"}.{"\n"}
          {correctCount} correct, {toRevisit} to revisit.
        </Text>
        <TouchableOpacity style={styles.doneButton} onPress={() => router.back()}>
          <Text style={styles.doneButtonText}>Back to Profile</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const q = queue[current];

  return (
    <View style={styles.container}>
      <Text style={styles.progress}>Question {current + 1} of {queue.length}</Text>
      <Text style={styles.question}>{q.questionText}</Text>

      {q.options.map((option, index) => {
        let bg = "#1a1a1a";
        if (selected !== null) {
          if (index === q.correctIndex) bg = "#4caf50";
          else if (index === selected) bg = "#f44336";
        }
        return (
          <TouchableOpacity
            key={index}
            style={[styles.option, { backgroundColor: bg }]}
            onPress={() => handleSelect(index)}
          >
            <Text style={styles.optionText}>{option}</Text>
          </TouchableOpacity>
        );
      })}

      {selected !== null && (
        <>
          {q.sourceVideoId ? (
            <TouchableOpacity
              style={styles.videoButton}
              onPress={() => router.push("/(tabs)/feed")}
            >
              <Text style={styles.videoButtonText}>📺 Review Video</Text>
            </TouchableOpacity>
          ) : (
            <View style={[styles.videoButton, styles.videoButtonDisabled]}>
              <Text style={styles.videoButtonTextDisabled}>Video link coming soon</Text>
            </View>
          )}

          <TouchableOpacity style={styles.nextButton} onPress={handleNext}>
            <Text style={styles.nextButtonText}>
              {current < queue.length - 1 ? "Next →" : "See Summary"}
            </Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a", padding: 24, justifyContent: "center" },
  centered: { alignItems: "center" },
  emoji: { fontSize: 48, marginBottom: 12 },
  progress: { color: "#888", fontSize: 14, textAlign: "center", marginBottom: 8 },
  question: { color: "#fff", fontSize: 20, fontWeight: "bold", textAlign: "center", marginBottom: 24 },
  option: {
    padding: 16, borderRadius: 10, marginBottom: 10,
    borderWidth: 1, borderColor: "#333",
  },
  optionText: { color: "#fff", fontSize: 16 },
  videoButton: {
    backgroundColor: "#1a1a1a", padding: 14, borderRadius: 10,
    alignItems: "center", marginTop: 16, borderWidth: 1, borderColor: "#8bc34a",
  },
  videoButtonText: { color: "#8bc34a", fontSize: 15, fontWeight: "bold" },
  videoButtonDisabled: { borderColor: "#333" },
  videoButtonTextDisabled: { color: "#666", fontSize: 14 },
  nextButton: {
    backgroundColor: "#8bc34a", padding: 16,
    borderRadius: 10, alignItems: "center", marginTop: 12,
  },
  nextButtonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  scoreTitle: { color: "#fff", fontSize: 24, fontWeight: "bold", textAlign: "center" },
  summaryText: { color: "#aaa", fontSize: 16, textAlign: "center", marginTop: 16, marginBottom: 24, lineHeight: 24 },
  doneButton: {
    backgroundColor: "#8bc34a", padding: 16,
    borderRadius: 10, alignItems: "center", marginTop: 16, minWidth: 200,
  },
  doneButtonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
});
