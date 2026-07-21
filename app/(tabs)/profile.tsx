import { useState, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, Image, Switch, StyleSheet, Alert } from "react-native";
import { signOut, updateProfile, onAuthStateChanged } from "firebase/auth";
import { auth } from "../../services/firebase";
import {
  subscribeToUserDoc,
  updateUserDisplayName,
  updateUserPhotoURL,
  updateHiddenFromLeaderboard,
  type UserDoc,
} from "../../services/firestore";
import { Flame, Zap, Shield, Users } from "lucide-react-native"; //added
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";

export default function ProfileScreen() {
  const [displayName, setDisplayName] = useState("");
  const [photoURL, setPhotoURL] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [userDoc, setUserDoc] = useState<UserDoc | null>(null);

  useEffect(() => {
    let unsubFirestore: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      unsubFirestore?.();
      unsubFirestore = undefined; //added
      if (user) {
        setPhotoURL(user.photoURL || null);
        unsubFirestore = subscribeToUserDoc(user.uid, (data) => {
          setUserDoc(data);
          setDisplayName(data.displayName || "KeroLearner");
        });
      } else {
        setUserDoc(null);
      }
    });
    return () => {
      unsubAuth();
      unsubFirestore?.();
    }; //added
  }, []);

  const handleSaveName = async () => {
    if (auth.currentUser) {
      await updateProfile(auth.currentUser, { displayName });
      await updateUserDisplayName(auth.currentUser.uid, displayName);
      setEditing(false);
      Alert.alert("Saved", "Display name updated!");
    }
  };

  const handlePickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });

    if (!result.canceled) {
      const uri = result.assets[0].uri;
      setPhotoURL(uri);
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { photoURL: uri });
        await updateUserPhotoURL(auth.currentUser.uid, uri);
      }
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    router.replace("/(auth)/login");
  };

  const handleToggleHidden = async (value: boolean) => {
    if (auth.currentUser) {
      await updateHiddenFromLeaderboard(auth.currentUser.uid, value);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.header}>PROFILE</Text>
      <Text style={styles.subheader}>Track your progress.</Text>

      <TouchableOpacity onPress={handlePickImage}>
        {photoURL ? (
          <Image source={{ uri: photoURL }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarText}>🐸</Text>
          </View>
        )}
        <Text style={styles.changePhoto}>Change Photo</Text>
      </TouchableOpacity>

      {editing ? (
        <View style={styles.nameRow}>
          <TextInput
            style={styles.nameInput}
            value={displayName}
            onChangeText={setDisplayName}
            autoFocus
          />
          <TouchableOpacity onPress={handleSaveName}>
            <Text style={styles.saveButton}>Save</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity onPress={() => setEditing(true)}>
          <Text style={styles.displayName}>{displayName} ✏️</Text>
        </TouchableOpacity>
      )}

      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Flame size={28} color="#FF6B35" />
          <Text style={styles.statNumber}>{userDoc?.currentStreak ?? 0}</Text>
          <Text style={styles.statLabel}>Day Streak</Text>
        </View>
        <View style={styles.statBox}>
          <Zap size={28} color="#FFD700" />
          <Text style={styles.statNumber}>{userDoc?.xpTotal ?? 0}</Text>
          <Text style={styles.statLabel}>Total XP</Text>
        </View>
        <View style={styles.statBox}>
          <Shield size={28} color="#5BA4E6" />
          <Text style={styles.statNumber}>{userDoc?.streakFreezes ?? 0}</Text>
          <Text style={styles.statLabel}>Freezes</Text>
        </View>
        <TouchableOpacity style={styles.statBox} onPress={() => router.push("/add-friends")}>
          <Users size={28} color="#8bc34a" />
          <Text style={styles.statNumber}>{userDoc?.friendCount ?? 0}</Text>
          <Text style={styles.statLabel}>Friends</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.settingsRow}>
        <View style={styles.settingsInfo}>
          <Text style={styles.settingsLabel}>Hide from leaderboards</Text>
          <Text style={styles.settingsHelper}>
            When on, you won't appear on the Global leaderboard. Friends still see you.
          </Text>
        </View>
        <Switch
          value={userDoc?.hiddenFromLeaderboard ?? false}
          onValueChange={handleToggleHidden}
          trackColor={{ false: "#333", true: "#8bc34a" }}
          thumbColor="#fff"
        />
      </View>

      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Text style={styles.logoutText}>Log Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", backgroundColor: "#0a0a0a", paddingTop: 60, paddingHorizontal: 24 },
  header: { fontSize: 20, fontWeight: "bold", color: "#8bc34a", letterSpacing: 2 },
  subheader: { fontSize: 14, color: "#aaa", marginBottom: 24 },
  avatar: { width: 100, height: 100, borderRadius: 50, borderWidth: 2, borderColor: "#8bc34a" },
  avatarPlaceholder: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: "#1a1a1a", justifyContent: "center", alignItems: "center",
    borderWidth: 2, borderColor: "#8bc34a",
  },
  avatarText: { fontSize: 40 },
  changePhoto: { color: "#8bc34a", fontSize: 12, textAlign: "center", marginTop: 6 },
  displayName: { fontSize: 22, color: "#fff", fontWeight: "bold", marginTop: 12 },
  nameRow: { flexDirection: "row", alignItems: "center", marginTop: 12, gap: 8 },
  nameInput: {
    backgroundColor: "#1a1a1a", color: "#fff", padding: 10,
    borderRadius: 8, fontSize: 18, minWidth: 150, borderWidth: 1, borderColor: "#333",
  },
  saveButton: { color: "#8bc34a", fontSize: 16, fontWeight: "bold" },
  statsRow: {
    flexDirection: "row", justifyContent: "space-around",
    width: "100%", marginTop: 24, backgroundColor: "#111",
    borderRadius: 12, padding: 16,
  },
  statBox: { alignItems: "center" },
  statEmoji: { fontSize: 20 },
  statNumber: { fontSize: 22, fontWeight: "bold", color: "#fff", marginTop: 4 },
  statLabel: { fontSize: 11, color: "#888", marginTop: 2 },
  settingsRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    width: "100%", marginTop: 16, backgroundColor: "#111",
    borderRadius: 12, padding: 16,
  },
  settingsInfo: { flex: 1, marginRight: 12 },
  settingsLabel: { fontSize: 14, color: "#fff", fontWeight: "600" },
  settingsHelper: { fontSize: 11, color: "#888", marginTop: 4 },
  logoutButton: {
    marginTop: "auto", marginBottom: 32,
    paddingVertical: 14, paddingHorizontal: 32,
    borderRadius: 8, borderWidth: 1, borderColor: "#ff5252", width: "100%", alignItems: "center",
  },
  logoutText: { color: "#ff5252", fontSize: 15 },
});

//editing a name writes to both Auth and Firestore.
