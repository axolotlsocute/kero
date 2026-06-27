import { useEffect } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Modal } from "react-native";
import { HeartCrack } from "lucide-react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
} from "react-native-reanimated";

interface Props {
  visible: boolean;
  previousStreak: number;
  onDismiss: () => void;
}
// heartcrack from lucide
export default function HeartbreakModal({ visible, previousStreak, onDismiss }: Props) {
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.8);

  useEffect(() => { // reanimated fade+scale entrance. 
  // deps array includes shared values to satisfy exhaustive-deps lint
    if (visible) {
      opacity.value = withTiming(1, { duration: 300 });
      scale.value = withDelay(100, withTiming(1, { duration: 400 }));
    } else {
      opacity.value = 0;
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
          <HeartCrack size={64} color="#555" style={styles.emoji} /> 
          <Text style={styles.title}>Your {previousStreak}-day streak ended</Text>
          <Text style={styles.subtitle}>
            {"Don't give up — every streak starts with day 1."}
          </Text>
          <TouchableOpacity style={styles.button} onPress={onDismiss}>
            <Text style={styles.buttonText}>Start a new streak</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
} //changed colour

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
    color: "#ff5252",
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
