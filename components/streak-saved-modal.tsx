import { useEffect } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Modal } from "react-native";
import { ShieldCheck } from "lucide-react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
} from "react-native-reanimated";

interface Props {
  visible: boolean;
  freezesUsed: number;
  currentStreak: number;
  onDismiss: () => void;
}

export default function StreakSavedModal({ visible, freezesUsed, currentStreak, onDismiss }: Props) {
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.8);

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, { duration: 300 });
      scale.value = withDelay(100, withTiming(1, { duration: 400 }));
    } else {
      opacity.value = 0; // set opacity to 0 prev = 100
      scale.value = 0.8;
    }
  }, [visible, opacity, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <Animated.View style={[styles.card, animatedStyle]}>
          <ShieldCheck size={72} color="#5BA4E6" fill="#5BA4E6" style={styles.emoji} />
          <Text style={styles.title}>Streak saved!</Text>
          <Text style={styles.subtitle}>
            {freezesUsed === 1
              ? `A freeze was used to protect your ${currentStreak}-day streak.`
              : `${freezesUsed} freezes were used to protect your ${currentStreak}-day streak.`}
          </Text>
          <TouchableOpacity style={styles.button} onPress={onDismiss}>
            <Text style={styles.buttonText}>Got it</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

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
  emoji: { marginBottom: 16 },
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
