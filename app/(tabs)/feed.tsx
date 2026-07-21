import { useFocusEffect } from "@react-navigation/native";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View, ViewToken } from "react-native";
import VideoItem from "../../components/VideoItem";
import { fetchVideos, Video } from "../../services/videos";

export default function FeedScreen() {
  const baseVideos = useRef<Video[]>([]);
  const [feed, setFeed] = useState<Video[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [focused, setFocused] = useState(true);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    fetchVideos().then((vids) => {
      baseVideos.current = vids;
      setFeed(addBatch(vids, [], 0));
    });
  }, []);

  const loadMore = () => {
    const cycle = Math.floor(feed.length / baseVideos.current.length);
    setFeed((prev) => addBatch(baseVideos.current, prev, cycle));
  };

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  const onViewChange = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    if (viewableItems.length > 0 && viewableItems[0].index != null) {
      setCurrentIndex(viewableItems[0].index);
    }
  }).current;

  const viewConfig = useRef({ itemVisiblePercentThreshold: 50 }).current;

  if (feed.length === 0) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#8bc34a" />
      </View>
    );
  }

  const currentVideo = feed[currentIndex];
  const currentVideoId = currentVideo?.id.replace(/_\d+$/, "") ?? "local_1";
  const currentOrder = currentVideo?.order ?? 0;

  return (
    <View style={styles.container} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {height > 0 && (
        <FlatList
          data={feed}
          renderItem={({ item, index }) => (
            <VideoItem video={item} isActive={index === currentIndex && focused} height={height} />
          )}
          keyExtractor={(item) => item.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          decelerationRate="fast"
          onViewableItemsChanged={onViewChange}
          viewabilityConfig={viewConfig}
          onEndReached={loadMore}
          onEndReachedThreshold={2}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          getItemLayout={(_, index) => ({
            length: height, offset: height * index, index,
          })}
        />
      )}
      <TouchableOpacity
        style={styles.quizButton}
        onPress={() => router.push({ pathname: "/quiz-modal", params: { videoId: currentVideoId, order: String(currentOrder) } })}
      >
        <Text style={styles.quizButtonText}>🧠 Take Quiz</Text>
      </TouchableOpacity>
    </View>
  );
}

// appends another cycle of videos with unique keys
function addBatch(base: Video[], existing: Video[], cycle: number) {
  const next = base.map((v) => ({ ...v, id: `${v.id}_${cycle}` }));
  return [...existing, ...next];
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a" },
  centered: { justifyContent: "center", alignItems: "center" },
  quizButton: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    backgroundColor: "#8bc34a", paddingVertical: 14, alignItems: "center",
  },
  quizButtonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
});
