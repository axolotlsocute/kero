import { View, Text, TouchableOpacity, StyleSheet, Modal } from "react-native";

interface Props {
  visible: boolean;
  freezesUsed: number;
  currentStreak: number;
  onDismiss: () => void;
}

export default function StreakSavedModal({ visible, freezesUsed, currentStreak, onDismiss }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.emoji}>🛡️</Text>
          <Text style={styles.title}>Streak saved!</Text>
          <Text style={styles.subtitle}>
            {freezesUsed === 1
              ? `A freeze was used to protect your ${currentStreak}-day streak.`
              : `${freezesUsed} freezes were used to protect your ${currentStreak}-day streak.`}
          </Text>
          <TouchableOpacity style={styles.button} onPress={onDismiss}>
            <Text style={styles.buttonText}>Got it</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
} //streak usage animation pls test
// should be uppon log in

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.85)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    backgroundColor: "#1a1a1a",
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    width: "100%",
    borderWidth: 1,
    borderColor: "#333",
  },
  emoji: { fontSize: 64, marginBottom: 16 },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#8bc34a",
    textAlign: "center",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    color: "#aaa",
    textAlign: "center",
    marginBottom: 24,
    lineHeight: 22,
  },
  button: {
    backgroundColor: "#8bc34a",
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 10,
    width: "100%",
    alignItems: "center",
  },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
});
