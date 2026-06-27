import { forwardRef, useRef, useCallback } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";

interface Props {
  milestone: number;
  displayName: string | null;
  glowColor: string;
}

const ShareCard = forwardRef<View, Props>(function ShareCard({ milestone, displayName, glowColor }, _ref) {
  const cardRef = useRef<View>(null);

  const handleShare = useCallback(async () => {
    if (!cardRef.current) return;
    try {
      const uri = await captureRef(cardRef, { format: "png", quality: 1 });
      await Sharing.shareAsync(uri, { mimeType: "image/png" });
    } catch {
      // share cancelled or unavailable
    }
  }, []);

  return (
    <>
      <TouchableOpacity style={styles.shareButton} onPress={handleShare}>
        <Ionicons name="share-outline" size={18} color="#888" />
        <Text style={styles.shareText}>Share</Text>
      </TouchableOpacity>

      <View style={styles.offscreen}>
        <View ref={cardRef} style={[styles.card, { borderColor: glowColor }]} collapsable={false}>
          <Ionicons name="flame" size={56} color={glowColor} />
          <Text style={[styles.milestoneText, { color: glowColor }]}>
            {milestone}-DAY STREAK
          </Text>
          <Text style={styles.nameText}>
            {displayName || "KeroLearner"}
          </Text>
          <Text style={styles.brandText}>kero</Text>
        </View>
      </View>
    </>
  );
});

export default ShareCard;

const styles = StyleSheet.create({
  shareButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
  },
  shareText: { color: "#888", fontSize: 14 },
  offscreen: {
    position: "absolute",
    left: -9999,
    top: -9999,
  },
  card: {
    width: 400,
    height: 500,
    backgroundColor: "#0a0a0a",
    borderRadius: 20,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
  },
  milestoneText: {
    fontSize: 36,
    fontWeight: "bold",
    marginTop: 12,
    letterSpacing: 2,
  },
  nameText: {
    fontSize: 18,
    color: "#aaa",
    marginTop: 20,
  },
  brandText: {
    fontSize: 14,
    color: "#555",
    marginTop: 40,
    letterSpacing: 4,
    textTransform: "uppercase",
  },
});


//should we even have this, honestly can remove if 