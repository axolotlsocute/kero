import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, View, ViewToken } from "react-native";
import VideoItem from "../../components/VideoItem";
import { fetchVideos, Video } from "../../services/videos";

export default function FeedScreen() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [focused, setFocused] = useState(true);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    fetchVideos().then(setVideos);
  }, []);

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

  if (videos.length === 0) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#8bc34a" />
      </View>
    );
  }

  return (
    <View style={styles.container} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {height > 0 && (
        <FlatList
          data={videos}
          renderItem={({ item, index }) => (
            <VideoItem video={item} isActive={index === currentIndex && focused} height={height} />
          )}
          keyExtractor={(item) => item.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          decelerationRate="fast"
          onViewableItemsChanged={onViewChange}
          viewabilityConfig={viewConfig}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          getItemLayout={(_, index) => ({
            length: height, offset: height * index, index,
          })}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a" },
  centered: { justifyContent: "center", alignItems: "center" },
});
