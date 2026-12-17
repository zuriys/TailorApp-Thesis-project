import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from "react-native";
import { supabase } from "../config/supabase";

export default function LoginScreen({ onLoginSuccess }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email) return Alert.alert("Error", "Masukkan email dulu!");
    setLoading(true);

    // Menggunakan maybeSingle() agar aman dan tidak bikin aplikasi crash
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("email", email.toLowerCase().trim())
      .maybeSingle();

    setLoading(false);

    if (error) {
      // INI AKAN MEMUNCULKAN ERROR ASLI DARI SUPABASE (Misal: masalah RLS/koneksi)
      console.log("Error Supabase:", error);
      Alert.alert("Database Error", error.message);
    } else if (!data) {
      // Jika datanya null (artinya email memang belum ada di tabel profiles)
      Alert.alert("Gagal", "Email tidak terdaftar di database baru!");
    } else {
      // Berhasil!
      console.log("Login Sukses:", data);
      onLoginSuccess(data);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Sewmate</Text>
      <Text style={styles.subtitle}>Bespoke Tailoring Management</Text>
      <TextInput
        style={styles.input}
        placeholder="Masukkan email (cth: kayla@test.com)"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
      />
      <TouchableOpacity
        style={styles.loginButton}
        onPress={handleLogin}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>LOGIN</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    padding: 25,
  },
  title: { fontSize: 32, fontWeight: "bold", color: "#A02040" },
  subtitle: { fontSize: 14, color: "#9FA5C0", marginBottom: 50 },
  input: {
    width: "100%",
    height: 55,
    backgroundColor: "#F4F5F7",
    borderRadius: 15,
    paddingHorizontal: 20,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: "#E5E9F2",
  },
  loginButton: {
    width: "100%",
    height: 55,
    backgroundColor: "#A02040",
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "#fff", fontWeight: "bold", fontSize: 16 },
});
