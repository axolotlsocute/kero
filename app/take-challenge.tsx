import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View, Alert } from "react-native";
import { auth } from "../services/firebase";
import { getChallenge, completeChallenge, type Challenge } from "../services/challenges";

export default function TakeChallengeModal() {
  const { challengeId } = useLocalSearchParams<{ challengeId: string }>();

  const [loading, setLoading] = useState(true);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid || !challengeId) {
      setLoading(false);
      return;
    }
    getChallenge(uid, challengeId)
      .then(setChallenge)
      .catch((e: any) => Alert.alert("Couldn't load challenge", e.message ?? "Please try again."))
      .finally(() => setLoading(false));
  }, [challengeId]);

  const handleSelect = (index: number) => {
    if (selected !== null || !challenge) return;
    setSelected(index);
    if (index === challenge.questions[current].answer) {
      setScore((s) => s + 1);
    }
  };

  const handleNext = async () => {
    if (!challenge) return;
    if (current < challenge.questions.length - 1) {
      setCurrent(current + 1);
      setSelected(null);
      return;
    }

    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        await completeChallenge(uid, challenge.id, challenge.fromUid, score);
      } catch (e: any) {
        Alert.alert("Couldn't save your result", e.message ?? "Please try again.");
      }
    }
    setFinished(true);
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#8bc34a" />
      </View>
    );
  }

  if (!challenge) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.scoreTitle}>Challenge not found</Text>
        <TouchableOpacity style={styles.doneButton} onPress={() => router.back()}>
          <Text style={styles.doneButtonText}>Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (finished) {
    return (
      <View style={styles.container}>
        <Text style={styles.scoreTitle}>Challenge Complete!</Text>
        <Text style={styles.scoreText}>{score} / {challenge.questions.length}</Text>
        <Text style={styles.summaryText}>{challenge.fromDisplayName} will see your score.</Text>
        <TouchableOpacity style={styles.doneButton} onPress={() => router.back()}>
          <Text style={styles.doneButtonText}>Back to Friends</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const q = challenge.questions[current];
  const isLastQuestion = current === challenge.questions.length - 1;

  return (
    <View style={styles.container}>
      <Text style={styles.progress}>
        Challenge from {challenge.fromDisplayName} · Question {current + 1} of {challenge.questions.length}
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
          {isLastQuestion && (
            challenge.sourceVideoId ? (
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
              {!isLastQuestion ? "Next →" : "See Result"}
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
  scoreText: { color: "#8bc34a", fontSize: 48, fontWeight: "bold", textAlign: "center", marginVertical: 16 },
  summaryText: { color: "#aaa", fontSize: 15, textAlign: "center", marginBottom: 24 },
  doneButton: {
    backgroundColor: "#8bc34a", padding: 16,
    borderRadius: 10, alignItems: "center", marginTop: 16, minWidth: 200,
  },
  doneButtonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
});
