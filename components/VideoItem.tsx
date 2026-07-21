import { useEvent } from "expo";
import { LinearGradient } from "expo-linear-gradient";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useState } from "react";
import { Dimensions, StyleSheet, Text, TouchableWithoutFeedback, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Video } from "../services/videos";

const { width } = Dimensions.get("window");

const localSources: any = {
  local_1: require("../assets/videos/video1.mp4"),
  local_2: require("../assets/videos/video2.mp4"),
  local_3: require("../assets/videos/video3.mp4"),
  local_4: require("../assets/videos/video4.mp4"),
  local_5: require("../assets/videos/video5.mp4"),
};

export default function VideoItem({ video, isActive, height }: { video: Video; isActive: boolean; height: number }) {
  const insets = useSafeAreaInsets();
  const baseId = video.id.replace(/_\d+$/, "");
  const source = video.videoUrl || localSources[baseId] || null;

  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
  });

  const { isPlaying } = useEvent(player, "playingChange", {
    isPlaying: player.playing,
  });

  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(1);

  useEffect(() => {
    try {
      if (isActive) player.play();
      else player.pause();
    } catch {}
  }, [isActive, player]);

  useEffect(() => {
    if (!isActive) return;
    const interval = setInterval(() => {
      try {
        setProgress(player.currentTime * 1000);
        setDuration(player.duration * 1000 || 1);
      } catch {}
    }, 250);
    return () => clearInterval(interval);
  }, [isActive, player]);

  const togglePlay = () => {
    try {
      if (isPlaying) player.pause();
      else player.play();
    } catch {}
  };

  return (
    <View style={[styles.container, { height, paddingTop: insets.top, paddingBottom: 50 }]}>
      <View style={[styles.overlay, { top: insets.top + 16 }]}>
        <Text style={styles.title}>{video.title}</Text>
        <Text style={styles.subtitle}>{video.subject}</Text>
        <Text style={[styles.debugBadge, { backgroundColor: video.videoUrl ? "#00c853" : "#ff1744" }]}>
          {video.videoUrl ? "REMOTE" : "LOCAL"} · order: {video.order}
        </Text>
      </View>

      <TouchableWithoutFeedback onPress={togglePlay}>
        <View style={styles.videoWrapper}>
          <VideoView
            player={player}
            style={styles.video}
            nativeControls={false}
            contentFit="contain"
          />

          {!isPlaying && isActive && (
            <View style={styles.pauseOverlay}>
              <Text style={styles.pauseIcon}>▶</Text>
            </View>
          )}

          <LinearGradient
            colors={["rgba(0,0,0,0.7)", "transparent"]}
            style={styles.gradient}
          />
        </View>
      </TouchableWithoutFeedback>

      <View
        style={styles.seekBarContainer}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => {
          player.pause();
          const touchX = e.nativeEvent.locationX;
          const seekTo = (touchX / width) * (duration / 1000);
          player.currentTime = seekTo;
          setProgress(seekTo * 1000);
        }}
        onResponderMove={(e) => {
          const touchX = Math.max(0, Math.min(e.nativeEvent.locationX, width));
          const seekTo = (touchX / width) * (duration / 1000);
          player.currentTime = seekTo;
          setProgress(seekTo * 1000);
        }}
        onResponderRelease={() => {
          player.play();
        }}
      >
        <View style={[styles.seekBarFill, { width: `${(progress / duration) * 100}%` }]} />
        <View style={[styles.seekDot, { left: `${(progress / duration) * 100}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: "#0a0a0a" },
  overlay: { position: "absolute", left: 16, zIndex: 1 },
  debugBadge: { marginTop: 6, alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, color: "#fff", fontSize: 11, fontWeight: "bold" },
  title: { color: "#fff", fontSize: 18, fontWeight: "bold" },
  subtitle: { color: "#aaa", fontSize: 13, marginTop: 2 },
  gradient: {
    position: "absolute", top: 0, left: 0, right: 0, height: 120,
  },
  videoWrapper: { flex: 1 },
  video: { flex: 1 },
  pauseOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center", alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  pauseIcon: { fontSize: 48, color: "#fff" },
  seekBarContainer: {
    height: 20, backgroundColor: "#333",
    width: "100%", justifyContent: "center",
  },
  seekBarFill: { height: 3, backgroundColor: "#8bc34a", position: "absolute" },
  seekDot: {
    position: "absolute", width: 12, height: 12,
    borderRadius: 6, backgroundColor: "#8bc34a", marginLeft: -6,
  },
});
