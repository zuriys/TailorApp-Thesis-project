// import React, { useState } from "react";
// import axios from "axios";

// import {
//   View,
//   Text,
//   TextInput,
//   TouchableOpacity,
//   ActivityIndicator,
//   Alert,
//   StyleSheet,
//   SafeAreaView,
//   KeyboardAvoidingView,
//   Platform,
//   ScrollView,
//   Switch,
// } from "react-native";
// import { Ionicons } from "@expo/vector-icons";
// import { supabase } from "../config/supabase";
// import AsyncStorage from "@react-native-async-storage/async-storage";

// export default function LoginScreen({ navigation, onLoginSuccess }) {
//   const [email, setEmail] = useState("");
//   const [password, setPassword] = useState("");
//   const [rememberDevice, setRememberDevice] = useState(false);
//   const [loading, setLoading] = useState(false);

//   // const handleLogin = async () => {
//   //   if (!email) return Alert.alert("Perhatian", "Mohon masukkan email Anda.");
//   //   setLoading(true);

//   //   const { data, error } = await supabase
//   //     .from("profiles")
//   //     .select("*")
//   //     .eq("email", email.toLowerCase().trim())
//   //     .maybeSingle();

//   //   setLoading(false);
//   //   if (error) {
//   //     Alert.alert("Database Error", error.message);
//   //   } else if (!data) {
//   //     Alert.alert("Gagal", "Email tidak terdaftar.");
//   //   } else {
//   //     onLoginSuccess(data);
//   //   }
//   // };

//   const handleLogin = async () => {
//     if (!email || !password) {
//       return Alert.alert("Perhatian", "Isi email dan password!");
//     }
//     setLoading(true);

//     try {
//       // 1. Kirim data ke FastAPI (Backend Python kamu)
//       const formData = new FormData();
//       formData.append("identifier", email); // Sesuai dengan main.py
//       formData.append("password", password);

//       // GANTI IP INI SESUAI IP LAPTOP KAMU (Cek ipconfig di CMD)
//       const response = await axios.post(
//         "http://192.168.0.107:8000/login",
//         formData,
//         {
//           headers: { "Content-Type": "multipart/form-data" },
//         },
//       );

//       setLoading(false);

//       if (response.data.status === "success") {
//         // 2. Login Sukses!
//         Alert.alert("Berhasil", "Selamat datang " + response.data.user.name);
//         await AsyncStorage.setItem("userSession", JSON.stringify(data));
//         onLoginSuccess(data);
//         onLoginSuccess(response.data.user);
//       } else {
//         // 3. Pesan error dari Python (Bisa "User tidak ditemukan" atau "Password salah")
//         Alert.alert("Login Gagal", response.data.message);
//       }
//     } catch (error) {
//       setLoading(false);
//       console.log("Error API:", error);
//       Alert.alert(
//         "Error",
//         "Server tidak merespons. Pastikan python main.py nyala!",
//       );
//     }
//   };

//   return (
//     <SafeAreaView style={styles.container}>
//       <KeyboardAvoidingView
//         behavior={Platform.OS === "ios" ? "padding" : "height"}
//         style={styles.innerContainer}
//       >
//         <ScrollView
//           showsVerticalScrollIndicator={false}
//           contentContainerStyle={styles.scrollContent}
//         >
//           {/* Header Bar */}
//           <View style={styles.topBar}>
//             <TouchableOpacity onPress={() => navigation.goBack()}>
//               <Ionicons name="arrow-back" size={22} color="#2E3E5C" />
//             </TouchableOpacity>
//             <View style={styles.topBarCenter}>
//               <Text style={styles.brandText}>TAYLORMATE</Text>
//               <Text style={styles.screenTitle}>Sign In</Text>
//             </View>
//             <View style={{ width: 22 }} />
//           </View>

//           {/* Main Card */}
//           <View style={styles.card}>
//             <View style={styles.atelierHeader}>
//               <Text style={styles.atelierTag}>HAUTE COUTURE ATELIER</Text>
//               <Text style={styles.welcomeBack}>Welcome Back</Text>
//               <Text style={styles.atelierSub}>
//                 Access your bespoke commissions & AI style.
//               </Text>
//             </View>

//             {/* CLIENT IDENTIFIER */}
//             <View style={styles.inputGroup}>
//               <View style={styles.labelRow}>
//                 <Text style={styles.inputLabel}>CLIENT IDENTIFIER</Text>
//                 <Text style={styles.helperText}>email or phone</Text>
//               </View>
//               <View style={styles.inputBox}>
//                 <Ionicons
//                   name="mail-outline"
//                   size={18}
//                   color="#9FA5C0"
//                   style={styles.inputIcon}
//                 />
//                 <TextInput
//                   style={styles.textInput}
//                   placeholder="atelier@taylormate.com"
//                   placeholderTextColor="#C4C9D4"
//                   value={email}
//                   onChangeText={setEmail}
//                   autoCapitalize="none"
//                   keyboardType="email-address"
//                 />
//               </View>
//             </View>

//             {/* SECURITY KEY */}
//             <View style={styles.inputGroup}>
//               <Text style={styles.inputLabel}>SECURITY KEY</Text>
//               <View style={styles.inputBox}>
//                 <Ionicons
//                   name="lock-closed-outline"
//                   size={18}
//                   color="#9FA5C0"
//                   style={styles.inputIcon}
//                 />
//                 <TextInput
//                   style={styles.textInput}
//                   placeholder="••••••••••••"
//                   placeholderTextColor="#C4C9D4"
//                   secureTextEntry
//                   value={password}
//                   onChangeText={setPassword}
//                 />
//                 <Ionicons name="eye-outline" size={18} color="#9FA5C0" />
//               </View>
//             </View>

//             {/* Forgot Password */}
//             <View style={styles.optionsRow}>
//               <TouchableOpacity
//                 onPress={() => Alert.alert("Info", "Fitur Lupa Password")}
//               >
//                 <Text style={styles.forgotText}>Forgot Password?</Text>
//               </TouchableOpacity>
//             </View>

//             {/* Sign In Button */}
//             <TouchableOpacity
//               style={styles.signInButton}
//               onPress={handleLogin}
//               disabled={loading}
//             >
//               {loading ? (
//                 <ActivityIndicator color="#fff" />
//               ) : (
//                 <Text style={styles.signInText}>Sign In →</Text>
//               )}
//             </TouchableOpacity>
//           </View>

//           {/* Footer */}
//           <View style={styles.footerContainer}>
//             <Text style={styles.footerText}>
//               Don't have an atelier account?{" "}
//             </Text>
//             <TouchableOpacity onPress={() => navigation.navigate("Register")}>
//               <Text style={styles.createAccountText}>Create Account</Text>
//             </TouchableOpacity>
//           </View>
//         </ScrollView>
//       </KeyboardAvoidingView>
//     </SafeAreaView>
//   );
// }

// const styles = StyleSheet.create({
//   container: { flex: 1, backgroundColor: "#F9F6F6" },
//   innerContainer: { flex: 1 },
//   scrollContent: {
//     padding: 20,
//     paddingTop: 60, // Menambah jarak atas agar tidak terlalu mepet
//     paddingBottom: 40,
//   },

//   topBar: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     marginBottom: 30,
//   },
//   topBarCenter: { alignItems: "center" },

//   // Font diupdate supaya sama dengan Register
//   brandText: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: "#642D40",
//     letterSpacing: 2,
//   },
//   screenTitle: {
//     fontSize: 24,
//     fontWeight: "bold",
//     color: "#2E3E5C",
//     marginTop: 5,
//   },

//   profileIconCircle: {
//     width: 34,
//     height: 34,
//     borderRadius: 17,
//     backgroundColor: "#F4E8EC",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 24,
//     padding: 25,
//     shadowColor: "#000",
//     shadowOffset: { width: 0, height: 4 },
//     shadowOpacity: 0.08,
//     shadowRadius: 12,
//     elevation: 4,
//   },

//   atelierHeader: {
//     backgroundColor: "#F9F6F6",
//     padding: 15,
//     borderRadius: 14,
//     marginBottom: 25,
//   },
//   atelierTag: {
//     fontSize: 9,
//     fontWeight: "700",
//     color: "#642D40",
//     letterSpacing: 1.5,
//     marginBottom: 4,
//   },
//   welcomeBack: {
//     fontSize: 20,
//     fontWeight: "bold",
//     color: "#2E3E5C",
//     marginBottom: 2,
//   }, // Font dibesarkan
//   atelierSub: { fontSize: 12, color: "#7D8597" },

//   // ... (Gunakan styling inputGroup sampai footer yang sama dengan RegisterScreen kamu)

//   inputGroup: { marginBottom: 15 },
//   inputLabel: {
//     fontSize: 10,
//     fontWeight: "bold",
//     color: "#7D8597",
//     letterSpacing: 1,
//     marginBottom: 5,
//   },
//   // Biar konsisten, pastikan styles di bawah ini sama persis dengan RegisterScreen
//   inputGroup: { marginBottom: 15 },
//   inputLabel: {
//     fontSize: 10,
//     fontWeight: "bold",
//     color: "#7D8597",
//     letterSpacing: 1,
//     marginBottom: 5,
//     marginTop: 12,
//   },
//   inputBox: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#FBFBFC",
//     borderWidth: 1,
//     borderColor: "#E5E9F2",
//     borderRadius: 12,
//     paddingHorizontal: 12,
//     height: 50,
//   },
//   textInput: { flex: 1, fontSize: 14, color: "#2E3E5C" },
//   signInButton: {
//     backgroundColor: "#642D40",
//     height: 52,
//     borderRadius: 14,
//     alignItems: "center",
//     justifyContent: "center",
//     marginTop: 20,
//     elevation: 4,
//   },
//   signInText: {
//     color: "#FFFFFF",
//     fontSize: 15,
//     fontWeight: "bold",
//     letterSpacing: 0.5,
//   },
//   footerContainer: {
//     flexDirection: "row",
//     justifyContent: "center",
//     marginTop: 25,
//   },
//   footerText: { fontSize: 12, color: "#7D8597" },
//   createAccountText: {
//     fontSize: 12,
//     color: "#642D40",
//     fontWeight: "bold",
//     textDecorationLine: "underline",
//   },
// });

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
  Switch,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage"; // <--- Wajib ada ini
import { supabase } from "../config/supabase";

export default function LoginScreen({ navigation, onLoginSuccess }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberDevice, setRememberDevice] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email) return Alert.alert("Perhatian", "Mohon masukkan email Anda.");
    setLoading(true);

    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("email", email.toLowerCase().trim())
      .maybeSingle();

    setLoading(false);

    if (error) {
      Alert.alert("Database Error", error.message);
    } else if (!data) {
      Alert.alert("Gagal", "Email tidak terdaftar.");
    } else {
      // --- INI KUNCI UTAMANYA ---
      // Simpan data user (nama, email, role) ke memori HP sebelum masuk dashboard
      await AsyncStorage.setItem("userSession", JSON.stringify(data));

      // Kirim data ke App.js untuk memindahkan halaman
      onLoginSuccess(data);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.innerContainer}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Header Bar */}
          <View style={styles.topBar}>
            <TouchableOpacity onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={22} color="#2E3E5C" />
            </TouchableOpacity>
            <View style={styles.topBarCenter}>
              <Text style={styles.brandText}>TAYLORMATE</Text>
              <Text style={styles.screenTitle}>Sign In</Text>
            </View>
            <View style={{ width: 22 }} />
          </View>

          {/* Main Card */}
          <View style={styles.card}>
            <View style={styles.atelierHeader}>
              <Text style={styles.atelierTag}>HAUTE COUTURE ATELIER</Text>
              <Text style={styles.welcomeBack}>Welcome Back</Text>
              <Text style={styles.atelierSub}>
                Access your bespoke commissions & AI style.
              </Text>
            </View>

            {/* CLIENT IDENTIFIER */}
            <View style={styles.inputGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.inputLabel}>CLIENT IDENTIFIER</Text>
                <Text style={styles.helperText}>email or phone</Text>
              </View>
              <View style={styles.inputBox}>
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color="#9FA5C0"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="atelier@taylormate.com"
                  placeholderTextColor="#C4C9D4"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>
            </View>

            {/* SECURITY KEY */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>SECURITY KEY</Text>
              <View style={styles.inputBox}>
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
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
                <Ionicons name="eye-outline" size={18} color="#9FA5C0" />
              </View>
            </View>

            {/* Remember Device & Forgot Password */}
            <View style={styles.optionsRow}>
              <View style={styles.rememberContainer}>
                <Switch
                  trackColor={{ false: "#E5E9F2", true: "#F4E8EC" }}
                  thumbColor={rememberDevice ? "#642D40" : "#f4f3f4"}
                  onValueChange={() => setRememberDevice(!rememberDevice)}
                  value={rememberDevice}
                  style={{ transform: [{ scaleX: 0.7 }, { scaleY: 0.7 }] }}
                />
                <Text style={styles.rememberText}>Remember device</Text>
              </View>
              <TouchableOpacity
                onPress={() => Alert.alert("Info", "Fitur Lupa Password")}
              >
                <Text style={styles.forgotText}>Forgot Password?</Text>
              </TouchableOpacity>
            </View>

            {/* Sign In Button */}
            <TouchableOpacity
              style={styles.signInButton}
              onPress={handleLogin}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.signInText}>Sign In →</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Footer */}
          <View style={styles.footerContainer}>
            <Text style={styles.footerText}>
              Don't have an atelier account?{" "}
            </Text>
            <TouchableOpacity onPress={() => navigation.navigate("Register")}>
              <Text style={styles.createAccountText}>Create Account</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9F6F6" },
  innerContainer: { flex: 1 },
  scrollContent: { padding: 20, paddingTop: 60, paddingBottom: 40 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 30,
  },
  topBarCenter: { alignItems: "center" },
  brandText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#642D40",
    letterSpacing: 2,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#2E3E5C",
    marginTop: 5,
  },
  profileIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F4E8EC",
    justifyContent: "center",
    alignItems: "center",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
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
    borderRadius: 14,
    marginBottom: 25,
  },
  atelierTag: {
    fontSize: 9,
    fontWeight: "700",
    color: "#642D40",
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  welcomeBack: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#2E3E5C",
    marginBottom: 2,
  },
  atelierSub: { fontSize: 12, color: "#7D8597" },
  inputGroup: { marginBottom: 15 },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 5,
  },
  inputLabel: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#7D8597",
    letterSpacing: 1,
  },
  helperText: { fontSize: 10, color: "#A02040" },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FBFBFC",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 50,
  },
  inputIcon: { marginRight: 10 },
  textInput: { flex: 1, fontSize: 14, color: "#2E3E5C" },
  optionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginVertical: 10,
  },
  rememberContainer: { flexDirection: "row", alignItems: "center" },
  rememberText: { fontSize: 12, color: "#7D8597" },
  forgotText: { fontSize: 12, color: "#642D40", fontWeight: "600" },
  signInButton: {
    backgroundColor: "#642D40",
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    elevation: 4,
  },
  signInText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "bold",
    letterSpacing: 0.5,
  },
  footerContainer: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 25,
  },
  footerText: { fontSize: 12, color: "#7D8597" },
  createAccountText: {
    fontSize: 12,
    color: "#642D40",
    fontWeight: "bold",
    textDecorationLine: "underline",
  },
});
