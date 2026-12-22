import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Alert,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";

export default function ProfileScreen({ navigation }) {
  const [userData, setUserData] = useState(null);

  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    const session = await AsyncStorage.getItem("userSession");
    if (session) setUserData(JSON.parse(session));
  };

  const handleLogout = async () => {
    await AsyncStorage.removeItem("userSession");
    Alert.alert("Info", "Berhasil keluar.");
    // Navigasi balik ke login akan otomatis ditangani App.js karena userSession jadi null
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>My Profile</Text>

        <View style={styles.card}>
          <Text style={styles.label}>NAMA LENGKAP</Text>
          <Text style={styles.value}>{userData?.name || "Customer"}</Text>

          <Text style={[styles.label, { marginTop: 20 }]}>EMAIL</Text>
          <Text style={styles.value}>{userData?.email}</Text>
        </View>

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color="#B22031" />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9F6F6" },
  content: { padding: 20 },
  title: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#642D40",
    marginBottom: 20,
  },
  card: {
    backgroundColor: "#FFF",
    padding: 20,
    borderRadius: 20,
    elevation: 2,
    borderWidth: 1,
    borderColor: "#E5E9F2",
  },
  label: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#9FA5C0",
    letterSpacing: 1,
  },
  value: { fontSize: 16, fontWeight: "500", color: "#2E3E5C", marginTop: 5 },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 30,
    backgroundColor: "#FFF",
    padding: 15,
    borderRadius: 12,
  },
  logoutText: { color: "#B22031", fontWeight: "bold", marginLeft: 8 },
});
