import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Alert } from "react-native";
import { onAuthStateChanged } from "firebase/auth";
import { Flame, Shield, ShieldCheck } from "lucide-react-native"; //added this, better than normal emojis imo
import { auth } from "../../services/firebase";
import {
  subscribeToUserDoc,
  purchaseStreakFreeze,
  resetModalTimestamps,
  FREEZE_COST_XP,
  FREEZE_MAX,
  type UserDoc,
} from "../../services/firestore";

function FreezeSlots({ count }: { count: number }) {
  const slots = [];
  for (let i = 0; i < FREEZE_MAX; i++) {
    slots.push(
      i < count
        ? <ShieldCheck key={i} size={32} color="#5BA4E6" fill="#5BA4E6" />
        : <Shield key={i} size={32} color="#D0D0D0" />,
    );
  }
  return <View style={styles.slotsRow}>{slots}</View>;
} //this is also using lucide emojis check size

export default function StreakScreen() {
  const [userDoc, setUserDoc] = useState<UserDoc | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [purchasing, setPurchasing] = useState(false);

  useEffect(() => {
    let unsubFirestore: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      unsubFirestore?.();
      unsubFirestore = undefined;
      if (user) {
        setUid(user.uid);
        unsubFirestore = subscribeToUserDoc(user.uid, setUserDoc);
      } else {
        setUid(null);
        setUserDoc(null);
      }
    });
    return () => {
      unsubAuth();
      unsubFirestore?.();
    };
  }, []);

  const streak = userDoc?.currentStreak ?? 0;
  const longest = userDoc?.longestStreak ?? 0;
  const xp = userDoc?.xpBalance ?? 0;
  const freezes = userDoc?.streakFreezes ?? 0;
  const canBuy = xp >= FREEZE_COST_XP && freezes < FREEZE_MAX;
// purchaseStreakFreeze is a transaction — checks balance + 
// cap server-side even though UI disables the button
  const handlePurchase = async () => {
    if (!uid || purchasing) return;
    setPurchasing(true);
    try {
      await purchaseStreakFreeze(uid);
      Alert.alert("Freeze purchased!", "You now have a streak freeze ready.");
    } catch (e: any) {
      Alert.alert("Purchase failed", e.message);
    }
    setPurchasing(false);
  };

  let buyLabel = `Buy Freeze (${FREEZE_COST_XP} XP)`;
  if (freezes >= FREEZE_MAX) buyLabel = "Max freezes held";
  else if (xp < FREEZE_COST_XP) buyLabel = "Not enough XP";

  return (
    <View style={styles.container}>
      <Flame size={80} color={streak > 0 ? "#FF6B35" : "#888"} style={styles.flame} />
      <Text style={styles.streakCount}>{streak}</Text>
      <Text style={styles.streakLabel}>day streak</Text>

      <View style={styles.statsGrid}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{longest}</Text>
          <Text style={styles.statLabel}>Longest Streak</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{xp}</Text>
          <Text style={styles.statLabel}>XP Balance</Text>
        </View>
      </View>

      <View style={styles.freezeSection}>
        <Text style={styles.freezeTitle}>Streak Freezes</Text>
        <FreezeSlots count={freezes} />
        <TouchableOpacity
          style={[styles.buyButton, !canBuy && styles.buyButtonDisabled]}
          onPress={handlePurchase}
          disabled={!canBuy || purchasing}
        >
          <Text style={[styles.buyButtonText, !canBuy && styles.buyButtonTextDisabled]}>
            {purchasing ? "Purchasing..." : buyLabel}
          </Text>
        </TouchableOpacity>
      </View>

      {streak === 0 && (
        <Text style={styles.cta}>Complete a quiz to start your streak!</Text>
      )}

      {__DEV__ && (
        <View style={styles.debugSection}>
          <Text style={styles.debugTitle}>Debug</Text>
          <TouchableOpacity
            style={styles.debugButton}
            onPress={async () => {
              if (uid) {
                await resetModalTimestamps(uid);
                Alert.alert("Reset", "Modal timestamps cleared.");
              }
            }}
          >
            <Text style={styles.debugButtonText}>Reset modal lastSeen timestamps</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
// __DEV__ only: debug button resets all lastSeen 
// timestamps to re-test modals without needing 
// firestore console

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0a0a0a",
    alignItems: "center",
    paddingTop: 80,
    paddingHorizontal: 24,
  },
  flame: { fontSize: 72, marginBottom: 8 },
  streakCount: { fontSize: 64, fontWeight: "bold", color: "#fff" },
  streakLabel: { fontSize: 18, color: "#888", marginBottom: 32 },
  statsGrid: { flexDirection: "row", gap: 12, width: "100%" },
  statCard: {
    flex: 1,
    backgroundColor: "#111",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
  },
  statValue: { fontSize: 24, fontWeight: "bold", color: "#8bc34a" },
  statLabel: { fontSize: 11, color: "#888", marginTop: 4, textAlign: "center" },
  freezeSection: {
    width: "100%",
    backgroundColor: "#111",
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
    marginTop: 16,
  },
  freezeTitle: { fontSize: 16, fontWeight: "bold", color: "#fff", marginBottom: 12 },
  slotsRow: { flexDirection: "row", gap: 12, marginBottom: 16 },
  shieldIcon: { fontSize: 32 },
  buyButton: {
    backgroundColor: "#8bc34a",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 10,
    width: "100%",
    alignItems: "center",
  },
  buyButtonDisabled: { backgroundColor: "#333" },
  buyButtonText: { color: "#fff", fontSize: 15, fontWeight: "bold" },
  buyButtonTextDisabled: { color: "#666" },
  cta: { color: "#888", fontSize: 14, marginTop: 24, textAlign: "center" },
  debugSection: {
    width: "100%",
    marginTop: 32,
    padding: 16,
    backgroundColor: "#1a0a0a",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#552222",
  },
  debugTitle: { color: "#ff5252", fontSize: 12, fontWeight: "bold", marginBottom: 8 },
  debugButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: "#331111",
    borderRadius: 6,
  },
  debugButtonText: { color: "#ff8888", fontSize: 13 },
});
