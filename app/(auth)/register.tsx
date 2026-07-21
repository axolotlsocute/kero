import { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from "react-native";
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { auth } from "../../services/firebase";
import { claimUsernameAndCreateProfile, isUsernameTaken } from "../../services/firestore";
import { router } from "expo-router";

const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

export default function RegisterScreen() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleUsernameChange = (text: string) => {
    setUsername(text.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20));
  };

  const handleRegister = async () => {
    if (!USERNAME_PATTERN.test(username)) {
      Alert.alert("Invalid username", "Usernames must be 3-20 characters: lowercase letters, numbers, and underscores only.");
      return;
    }

    let createdUid: string | null = null;
    try {
      if (await isUsernameTaken(username)) {
        Alert.alert("Username taken", "Please choose another username.");
        return;
      }

      const { user } = await createUserWithEmailAndPassword(auth, email, password);
      createdUid = user.uid;
      await updateProfile(user, { displayName: username });
      await claimUsernameAndCreateProfile(user.uid, { username, email });
      router.replace("/(tabs)/feed");
    } catch (error: any) {
      if (error.message === "USERNAME_TAKEN") {
        // race lost to another signup, delete the auth account so it's not orphaned
        if (createdUid) await auth.currentUser?.delete().catch(() => {});
        Alert.alert("Username taken", "That username was just taken — please choose another.");
      } else {
        Alert.alert("Registration failed", error.message);
      }
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Create Account</Text>

      <TextInput
        style={styles.input}
        placeholder="Username"
        placeholderTextColor="#555"
        value={username}
        onChangeText={handleUsernameChange}
        autoCapitalize="none"
      />
      <Text style={styles.hint}>3-20 characters: lowercase letters, numbers, underscores</Text>

      <TextInput
        style={styles.input}
        placeholder="Email"
        placeholderTextColor="#555"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <TextInput
        style={styles.input}
        placeholder="Password (min 6 characters)"
        placeholderTextColor="#555"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />

      <TouchableOpacity style={styles.button} onPress={handleRegister}>
        <Text style={styles.buttonText}>Sign Up</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => router.back()}>
        <Text style={styles.link}>Already have an account? Log in</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "#0a0a0a" },
  title: { fontSize: 28, fontWeight: "bold", color: "#8bc34a", textAlign: "center", marginBottom: 32 },
  input: {
    backgroundColor: "#fff",
    padding: 14,
    borderRadius: 8,
    marginBottom: 12,
    fontSize: 16,
  },
  hint: { color: "#888", fontSize: 12, marginTop: -8, marginBottom: 12 },
  button: {
    backgroundColor: "#8bc34a",
    padding: 16,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
  },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  link: { color: "#8bc34a", textAlign: "center", marginTop: 16 },
});
