import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

export default function ProfileScreen() {
  const handleLogout = async () => {
    await AsyncStorage.removeItem("userSession");
    // Di sini nanti bisa tambahkan logika untuk balik ke Login
  };

  return (
    <View style={styles.container}>
      <Text style={styles.text}>Profile Customer</Text>
      <TouchableOpacity onPress={handleLogout} style={styles.btn}>
        <Text style={{ color: "white" }}>Logout</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F9F6F6",
  },
  text: { color: "#642D40", fontWeight: "bold", marginBottom: 20 },
  btn: { backgroundColor: "#A02040", padding: 15, borderRadius: 10 },
});
