import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../config/supabase";
import axios from "axios";
import { BACKEND_URL } from "../config/api";

export default function RegisterScreen({ navigation }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("customer"); // Pilihan: customer atau tailor
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (!name || !email || !password || !role) {
      return Alert.alert("Perhatian", "Semua kolom wajib diisi!");
    }

    setLoading(true);

    try {
      // 1. Bungkus data (termasuk PASSWORD) untuk dikirim ke FastAPI
      const formData = new FormData();
      formData.append("role", role);
      formData.append("name", name);
      formData.append("email", email);
      formData.append("password", password); // <--- PASSWORD DIKIRIM KE PYTHON DI SINI

      // ⚠️ Pastikan IP-nya sesuai dengan IP laptop kamu
      // const BACKEND_URL = "http://192.168.0.101:8000/register";

      // 2. Kirim ke Backend Python
      const response = await axios.post(`${BACKEND_URL}/register`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      setLoading(false);

      if (response.data.status === "success") {
        Alert.alert("Berhasil!", "Akun berhasil dibuat. Silakan Sign In.", [
          { text: "OK", onPress: () => navigation.goBack() },
        ]);
      } else {
        Alert.alert("Registrasi Gagal", response.data.message);
      }
    } catch (error) {
      setLoading(false);
      console.log("Error Register:", error);
      Alert.alert("Error", "Gagal terhubung ke server backend!");
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.innerContainer}
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          <Text style={styles.headerSubtitle}>TAYLORMATE</Text>
          <Text style={styles.headerTitle}>Create Account</Text>

          <View style={styles.card}>
            <View style={styles.atelierHeader}>
              <Text style={styles.atelierTag}>JOIN OUR ATELIER</Text>
              <Text style={styles.welcomeBack}>Register New Member</Text>
              <Text style={styles.atelierSub}>
                Set up your profile for bespoke services.
              </Text>
            </View>

            {/* Pilihan Role (Customer / Tailor) */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>SELECT YOUR ROLE</Text>
              <View style={styles.roleContainer}>
                <TouchableOpacity
                  style={[
                    styles.roleBtn,
                    role === "customer" && styles.activeRoleBtn,
                  ]}
                  onPress={() => setRole("customer")}
                >
                  <Text
                    style={[
                      styles.roleText,
                      role === "customer" && styles.activeRoleText,
                    ]}
                  >
                    Customer
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.roleBtn,
                    role === "tailor" && styles.activeRoleBtn,
                  ]}
                  onPress={() => setRole("tailor")}
                >
                  <Text
                    style={[
                      styles.roleText,
                      role === "tailor" && styles.activeRoleText,
                    ]}
                  >
                    Tailor
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Input Name */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>FULL NAME</Text>
              <View style={styles.inputBox}>
                <Ionicons
                  name="person-outline"
                  size={20}
                  color="#9FA5C0"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="Elena Rostova"
                  placeholderTextColor="#C4C9D4"
                  value={name}
                  onChangeText={setName}
                />
              </View>
            </View>

            {/* Input Email */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>EMAIL ADDRESS</Text>
              <View style={styles.inputBox}>
                <Ionicons
                  name="mail-outline"
                  size={20}
                  color="#9FA5C0"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="elena@atelier.com"
                  placeholderTextColor="#C4C9D4"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                />
              </View>
            </View>

            {/* Input Password */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>SECURITY KEY (PASSWORD)</Text>
              <View style={styles.inputBox}>
                <Ionicons
                  name="lock-closed-outline"
                  size={20}
                  color="#9FA5C0"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="••••••••••••"
                  placeholderTextColor="#C4C9D4"
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />
              </View>
            </View>

            {/* Tombol Register */}
            <TouchableOpacity
              style={styles.signInButton}
              onPress={handleRegister}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.signInText}>Register →</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Kembali ke Login */}
          <View style={styles.footerContainer}>
            <View style={styles.createAccountRow}>
              <Text style={styles.footerText}>
                Already have an atelier account?{" "}
              </Text>
              <TouchableOpacity onPress={() => navigation.goBack()}>
                <Text style={styles.createAccountText}>Sign In</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8F5F5" },
  innerContainer: { flex: 1, padding: 20 },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: "700",
    color: "#642D40",
    letterSpacing: 2,
    textAlign: "center",
    marginBottom: 5,
    marginTop: 20,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#2E3E5C",
    textAlign: "center",
    marginBottom: 20,
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 25,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },

  atelierHeader: {
    backgroundColor: "#F9F6F6",
    padding: 15,
    borderRadius: 12,
    marginBottom: 20,
  },
  atelierTag: {
    fontSize: 9,
    fontWeight: "700",
    color: "#642D40",
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  welcomeBack: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#2E3E5C",
    marginBottom: 2,
  },
  atelierSub: { fontSize: 12, color: "#7D8597" },

  inputGroup: { marginBottom: 15 },
  inputLabel: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#7D8597",
    letterSpacing: 1,
    marginBottom: 5,
  },

  roleContainer: {
    flexDirection: "row",
    backgroundColor: "#FBFBFC",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 10,
    padding: 4,
  },
  roleBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderRadius: 8,
  },
  activeRoleBtn: { backgroundColor: "#642D40" },
  roleText: { fontSize: 12, fontWeight: "600", color: "#7D8597" },
  activeRoleText: { color: "#FFFFFF" },

  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FBFBFC",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 50,
  },
  inputIcon: { marginRight: 10 },
  textInput: { flex: 1, fontSize: 14, color: "#2E3E5C" },

  signInButton: {
    backgroundColor: "#642D40",
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  signInText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "bold",
    letterSpacing: 0.5,
  },

  footerContainer: { marginVertical: 25, alignItems: "center" },
  createAccountRow: { flexDirection: "row", alignItems: "center" },
  footerText: { fontSize: 12, color: "#7D8597" },
  createAccountText: {
    fontSize: 12,
    color: "#642D40",
    fontWeight: "bold",
    textDecorationLine: "underline",
  },
});
