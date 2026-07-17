import { Stack } from "expo-router";

export default function RootLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen
        name="quiz-modal"
        options={{ presentation: "modal", headerShown: true, headerTitle: "Quiz", headerStyle: { backgroundColor: "#0a0a0a" }, headerTintColor: "#8bc34a" }}
      />
      <Stack.Screen
        name="spaced-review"
        options={{ presentation: "modal", headerShown: true, headerTitle: "Review", headerStyle: { backgroundColor: "#0a0a0a" }, headerTintColor: "#8bc34a" }}
      />
      <Stack.Screen
        name="add-friends"
        options={{ presentation: "modal", headerShown: true, headerTitle: "Friends", headerStyle: { backgroundColor: "#0a0a0a" }, headerTintColor: "#8bc34a" }}
      />
      <Stack.Screen
        name="challenge-picker"
        options={{ presentation: "modal", headerShown: true, headerTitle: "Send Challenge", headerStyle: { backgroundColor: "#0a0a0a" }, headerTintColor: "#8bc34a" }}
      />
      <Stack.Screen
        name="take-challenge"
        options={{ presentation: "modal", headerShown: true, headerTitle: "Challenge", headerStyle: { backgroundColor: "#0a0a0a" }, headerTintColor: "#8bc34a" }}
      />
    </Stack>
  );
}