import { useEffect, useState, useRef } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Modal, Dimensions } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withSequence,
} from "react-native-reanimated";
import { Flame } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { MILESTONE_CONFIG } from "../services/modals";
import ShareCard from "./share-card";

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");
const CONFETTI_COLORS = ["#FFD700", "#FF6B35", "#8bc34a", "#FF1744", "#2196F3", "#E040FB", "#FFC107"];
const PARTICLE_COUNT = 40;

interface ParticleConfig {
  id: number;
  x: number;
  color: string;
  size: number;
  delay: number;
  drift: number;
  rotation: number;
  duration: number;
}

function generateParticles(): ParticleConfig[] {
  return Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
    id: i,
    x: Math.random() * SCREEN_W,
    color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    size: 6 + Math.random() * 8,
    delay: Math.random() * 600,
    drift: (Math.random() - 0.5) * 120,
    rotation: Math.random() * 720,
    duration: 2000 + Math.random() * 1000,
  }));
}

// added confetti :) should still see when use debug

function ConfettiPiece({ config }: { config: ParticleConfig }) {
  const y = useSharedValue(-30);
  const xOffset = useSharedValue(0);
  const rotate = useSharedValue(0);
  const opacity = useSharedValue(1);

  useEffect(() => {
    y.value = withDelay(config.delay, withTiming(SCREEN_H + 30, { duration: config.duration }));
    xOffset.value = withDelay(config.delay, withTiming(config.drift, { duration: config.duration }));
    rotate.value = withDelay(config.delay, withTiming(config.rotation, { duration: config.duration }));
    opacity.value = withDelay(config.delay + config.duration - 500, withTiming(0, { duration: 500 }));
  }, [config, y, xOffset, rotate, opacity]);

  const style = useAnimatedStyle(() => ({
    position: "absolute" as const,
    left: config.x,
    top: 0,
    width: config.size,
    height: config.size * 0.6,
    backgroundColor: config.color,
    borderRadius: 2,
    opacity: opacity.value,
    transform: [
      { translateY: y.value },
      { translateX: xOffset.value },
      { rotate: `${rotate.value}deg` },
    ],
  }));

  return <Animated.View style={style} />;
}

interface Props {
  visible: boolean;
  milestone: number;
  currentStreak: number;
  displayName: string | null;
  onDismiss: () => void;
}

export default function MilestoneCelebration({ visible, milestone, currentStreak, displayName, onDismiss }: Props) {
  const cardScale = useSharedValue(0.8);
  const cardOpacity = useSharedValue(0);
  const shareCardRef = useRef<View>(null);

  const config = MILESTONE_CONFIG[milestone] ?? MILESTONE_CONFIG[3];

  const [particles, setParticles] = useState<ParticleConfig[]>(() => generateParticles());

  useEffect(() => {
    if (visible) {
      setParticles(generateParticles());
    }
  }, [visible]);

  useEffect(() => {
    if (visible) {
      cardOpacity.value = withTiming(1, { duration: 300 });
      cardScale.value = withDelay(100, withSequence(
        withTiming(1.05, { duration: 250 }),
        withTiming(1, { duration: 200 }),
      ));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      cardOpacity.value = 0;
      cardScale.value = 0.8;
    }
  }, [visible, cardOpacity, cardScale]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ scale: cardScale.value }],
  }));
// glow effect
  const glowStyle = {
    shadowColor: config.glowColor,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 20,
    elevation: 10,
  };

  return ( //changed colours
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        {particles.map((p) => <ConfettiPiece key={p.id} config={p} />)}

        <Animated.View style={[styles.card, glowStyle, cardStyle]}>
          <View style={[styles.badge, { borderColor: config.glowColor }]}>
            <Flame size={48} color="#fff" />
            <Text style={[styles.badgeNumber, { color: config.glowColor }]}>{milestone}</Text>
          </View> 

          <Text style={[styles.headline, { color: config.glowColor }]}>{config.headline}</Text>
          <Text style={styles.subtext}>
            Current streak: {currentStreak} {currentStreak === 1 ? "day" : "days"}
          </Text>

          <TouchableOpacity style={[styles.ctaButton, { backgroundColor: config.glowColor }]} onPress={onDismiss}>
            <Text style={styles.ctaText}>Keep going</Text>
          </TouchableOpacity>

          <ShareCard
            ref={shareCardRef}
            milestone={milestone}
            displayName={displayName}
            glowColor={config.glowColor}
          />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.9)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    backgroundColor: "#1a1a1a", //changed
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    width: "100%",
    borderWidth: 1,
    borderColor: "#333",
    zIndex: 10,
  },
  badge: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 3,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0a0a0a",
    marginBottom: 20,
  },
  badgeNumber: {
    fontSize: 36, //i made this bigger prev = 18
    fontWeight: "bold",
    marginTop: 0, //prev = -8
  },
  headline: {
    fontSize: 22, //works now
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 8, //works now
  },
  subtext: { //works now
    fontSize: 14,
    color: "#888",
    marginBottom: 24,
  },
  ctaButton: { //works now
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 10,
    width: "100%",
    alignItems: "center",
    marginBottom: 12,
  },
  ctaText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
});
