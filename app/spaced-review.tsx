import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View, Alert } from "react-native";
import { auth } from "../services/firebase";
import { getDueBatches, recordReview, type SavedBatch } from "../services/spacedRepetition";

export default function SpacedReviewModal() {
  const [loading, setLoading] = useState(true);
  const [queue, setQueue] = useState<SavedBatch[]>([]);
  const [batchIndex, setBatchIndex] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [batchCorrectCount, setBatchCorrectCount] = useState(0);
  const [correctBatches, setCorrectBatches] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setLoading(false);
      return;
    }
    getDueBatches(uid)
      .then(setQueue)
      .catch((e: any) => Alert.alert("Couldn't load review queue", e.message ?? "Please try again."))
      .finally(() => setLoading(false));
  }, []);

  const handleSelect = (index: number) => {
    if (selected !== null) return;
    setSelected(index);
    const q = queue[batchIndex].questions[questionIndex];
    if (index === q.answer) setBatchCorrectCount((c) => c + 1);
  };

  const handleNext = async () => {
    const batch = queue[batchIndex];

    if (questionIndex < batch.questions.length - 1) {
      setQuestionIndex(questionIndex + 1);
      setSelected(null);
      return;
    }

    // last question of this batch - score the batch as a whole and record one review
    const wasCorrect = batchCorrectCount === batch.questions.length;
    if (wasCorrect) setCorrectBatches((c) => c + 1);

    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        await recordReview(uid, batch.id, wasCorrect);
      } catch (e: any) {
        Alert.alert("Couldn't save review progress", e.message ?? "Please try again.");
      }
    }

    if (batchIndex < queue.length - 1) {
      setBatchIndex(batchIndex + 1);
      setQuestionIndex(0);
      setSelected(null);
      setBatchCorrectCount(0);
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
    const toRevisit = queue.length - correctBatches;
    return (
      <View style={styles.container}>
        <Text style={styles.scoreTitle}>Review Complete!</Text>
        <Text style={styles.summaryText}>
          You reviewed {queue.length} topic{queue.length === 1 ? "" : "s"}.{"\n"}
          {correctBatches} correct, {toRevisit} to revisit.
        </Text>
        <TouchableOpacity style={styles.doneButton} onPress={() => router.back()}>
          <Text style={styles.doneButtonText}>Back to Profile</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const batch = queue[batchIndex];
  const q = batch.questions[questionIndex];
  const isLastQuestionInBatch = questionIndex === batch.questions.length - 1;

  return (
    <View style={styles.container}>
      <Text style={styles.progress}>
        Topic {batchIndex + 1} of {queue.length} · Question {questionIndex + 1} of {batch.questions.length}
      </Text>
      <Text style={styles.question}>{q.question}</Text>

      {q.options.map((option, index) => {
        let bg = "#1a1a1a";
        if (selected !== null) {
          if (index === q.answer) bg = "#4caf50";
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
          {isLastQuestionInBatch && (
            batch.sourceVideoId ? (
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
            )
          )}

          <TouchableOpacity style={styles.nextButton} onPress={handleNext}>
            <Text style={styles.nextButtonText}>
              {!isLastQuestionInBatch
                ? "Next →"
                : batchIndex < queue.length - 1
                ? "Next Topic →"
                : "See Summary"}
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
