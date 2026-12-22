// import React, { useState } from "react";
// import {
//   View,
//   Text,
//   TextInput,
//   TouchableOpacity,
//   Image,
//   StyleSheet,
//   ActivityIndicator,
//   Alert,
//   SafeAreaView,
//   ScrollView,
// } from "react-native";
// import * as ImagePicker from "expo-image-picker";
// import axios from "axios";
// import { Ionicons } from "@expo/vector-icons";
// import AsyncStorage from "@react-native-async-storage/async-storage";

// export default function UploadProductScreen({ route, navigation }) {
//   // Mengambil data user penjahit yang sedang login dari navigasi
//   const { user } = route.params || {};

//   const [name, setName] = useState("");
//   const [image, setImage] = useState(null);
//   const [loading, setLoading] = useState(false);

//   // 1. Fungsi Buka Galeri HP
//   const pickImage = async () => {
//     let result = await ImagePicker.launchImageLibraryAsync({
//       mediaTypes: ImagePicker.MediaTypeOptions.Images,
//       allowsEditing: true,
//       aspect: [4, 4],
//       quality: 0.8,
//     });

//     if (!result.canceled) {
//       setImage(result.assets[0].uri);
//     }
//   };

//   2. Fungsi Kirim Foto & Data ke FastAPI Backend
//   const handleUpload = async () => {
//     if (!name || !image) {
//       return Alert.alert("Perhatian", "Nama produk dan foto wajib diisi!");
//     }

//     setLoading(true);

//     try {
//       const formData = new FormData();
//       formData.append("name", name);

//       // PASTIKAN MENGGUNAKAN 'id_user' (Sesuai dengan backend main.py)
//       formData.append(
//         "id_user",
//         user ? user.id : "00000000-0000-0000-0000-000000000000",
//       );

//       formData.append("file", {
//         uri: image,
//         name: "product.jpg",
//         type: "image/jpeg",
//       });

//       // Pastikan IP laptop kamu benar
//       const BACKEND_URL = "http://192.168.0.101:8000/tailor/upload";

//       const response = await axios.post(BACKEND_URL, formData, {
//         headers: { "Content-Type": "multipart/form-data" },
//       });

//       setLoading(false);
//       Alert.alert(
//         "Sukses!",
//         `Produk berhasil disimpan!\nAI mendeteksi sebagai: ${response.data.kategori_terdeteksi}`,
//         [{ text: "OK", onPress: () => navigation.goBack() }],
//       );
//       setName("");
//       setImage(null);
//     } catch (error) {
//       setLoading(false);
//       console.log("Error Upload:", error.response?.data || error.message);
//       Alert.alert(
//         "Gagal",
//         "Tidak dapat mengunggah produk. Cek terminal python!",
//       );
//     }
//   };

//   return (
//     <SafeAreaView style={styles.container}>
//       <ScrollView contentContainerStyle={styles.scroll}>
//         <Text style={styles.title}>Upload Katalog Baru</Text>
//         <Text style={styles.subtitle}>
//           Tambahkan hasil jahitan untuk dianalisis oleh AI.
//         </Text>

//         <Text style={styles.label}>NAMA PRODUK / MODEL</Text>
//         <TextInput
//           style={styles.input}
//           placeholder="Contoh: Gamis Brokat Modern"
//           placeholderTextColor="#C4C9D4"
//           value={name}
//           onChangeText={setName}
//         />

//         <Text style={styles.label}>FOTO PRODUK</Text>
//         <TouchableOpacity style={styles.uploadBox} onPress={pickImage}>
//           {image ? (
//             <Image source={{ uri: image }} style={styles.preview} />
//           ) : (
//             <View style={{ alignItems: "center" }}>
//               <Ionicons name="camera-outline" size={40} color="#642D40" />
//               <Text style={styles.uploadText}>Pilih Foto dari Galeri</Text>
//             </View>
//           )}
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.button}
//           onPress={handleUpload}
//           disabled={loading}
//         >
//           {loading ? (
//             <ActivityIndicator color="#fff" />
//           ) : (
//             <Text style={styles.buttonText}>Upload & Proses AI →</Text>
//           )}
//         </TouchableOpacity>
//       </ScrollView>
//     </SafeAreaView>
//   );
// }

// const styles = StyleSheet.create({
//   container: { flex: 1, backgroundColor: "#F9F6F6" },
//   scroll: { padding: 20 },
//   title: {
//     fontSize: 24,
//     fontWeight: "bold",
//     color: "#642D40",
//     marginBottom: 5,
//     marginTop: 10,
//   },
//   subtitle: { fontSize: 13, color: "#7D8597", marginBottom: 25 },
//   label: {
//     fontSize: 10,
//     fontWeight: "bold",
//     color: "#7D8597",
//     letterSpacing: 1,
//     marginBottom: 8,
//     marginTop: 10,
//   },
//   input: {
//     backgroundColor: "#FFF",
//     borderWidth: 1,
//     borderColor: "#E5E9F2",
//     borderRadius: 12,
//     height: 50,
//     paddingHorizontal: 15,
//     fontSize: 14,
//     color: "#2E3E5C",
//     marginBottom: 15,
//   },
//   uploadBox: {
//     height: 220,
//     backgroundColor: "#FFF",
//     borderRadius: 16,
//     borderWidth: 2,
//     borderColor: "#FADADD",
//     borderStyle: "dashed",
//     justifyContent: "center",
//     alignItems: "center",
//     marginBottom: 25,
//     overflow: "hidden",
//   },
//   preview: { width: "100%", height: "100%" },
//   uploadText: { color: "#642D40", marginTop: 10, fontWeight: "600" },
//   appLogo: { width: 50, height: 50 },
//   button: {
//     backgroundColor: "#642D40",
//     height: 55,
//     borderRadius: 14,
//     alignItems: "center",
//     justifyContent: "center",
//     shadowColor: "#642D40",
//     shadowOffset: { width: 0, height: 4 },
//     shadowOpacity: 0.3,
//     shadowRadius: 8,
//     elevation: 4,
//   },
//   buttonText: {
//     color: "#FFF",
//     fontSize: 15,
//     fontWeight: "bold",
//     letterSpacing: 0.5,
//   },
// });

import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { Ionicons } from "@expo/vector-icons";
import { BACKEND_URL } from "../../config/api";

export default function UploadProductScreen({ route, navigation }) {
  const [name, setName] = useState("");
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null);

  // Begitu halaman dibuka, otomatis cari tahu siapa user yang login
  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      // 1. Cek dari parameter navigasi (kiriman dari Dashboard)
      if (route.params?.user?.id) {
        setCurrentUserId(route.params.user.id);
        console.log("ID User dari params:", route.params.user.id);
      } else {
        // 2. Jika tidak ada, ambil langsung dari memori HP (AsyncStorage)
        const sessionString = await AsyncStorage.getItem("userSession");
        if (sessionString) {
          const parsed = JSON.parse(sessionString);
          setCurrentUserId(parsed.id);
          console.log("ID User dari AsyncStorage:", parsed.id);
        }
      }
    } catch (error) {
      console.log("Gagal memuat ID user:", error);
    }
  };

  // Fungsi Buka Galeri HP
  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 4],
      quality: 0.8,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  // Fungsi Kirim Foto & Data ke FastAPI Backend
  // const handleUpload = async () => {
  //   if (!name || !image) {
  //     return Alert.alert("Perhatian", "Nama produk dan foto wajib diisi!");
  //   }

  //   if (!currentUserId) {
  //     return Alert.alert(
  //       "Error",
  //       "ID User tidak ditemukan. Silakan restart aplikasi atau login ulang.",
  //     );
  //   }

  //   setLoading(true);

  //   try {
  //     const formData = new FormData();
  //     formData.append("name", name);
  //     formData.append("id_user", currentUserId); // Menggunakan ID yang dijamin sudah tersimpan
  //     formData.append("file", {
  //       uri: image,
  //       name: "product.jpg",
  //       type: "image/jpeg",
  //     });

  //     // ⚠️ PENTING: Pastikan IP ini sesuai dengan IPv4 laptop kamu (hasil ipconfig)
  //     const BACKEND_URL = "http://192.168.0.107:8000/tailor/upload";

  //     const response = await axios.post(BACKEND_URL, formData, {
  //       headers: { "Content-Type": "multipart/form-data" },
  //     });

  //     setLoading(false);
  //     Alert.alert(
  //       "Sukses!",
  //       `Produk berhasil disimpan!\nAI mendeteksi sebagai: ${response.data.kategori_terdeteksi}`,
  //       [{ text: "OK", onPress: () => navigation.goBack() }],
  //     );
  //     setName("");
  //     setImage(null);
  //   } catch (error) {
  //     setLoading(false);
  //     console.log("Error Upload:", error.response?.data || error.message);
  //     Alert.alert(
  //       "Gagal",
  //       "Tidak dapat mengunggah produk. Cek terminal python!",
  //     );
  //   }
  // };

  const handleUpload = async () => {
    if (!name || !image) {
      return Alert.alert("Perhatian", "Nama produk dan foto wajib diisi!");
    }

    setLoading(true);

    try {
      // 1. Ambil ID langsung saat tombol diklik (Cari dari params, kalau nggak ada cari di AsyncStorage)
      let activeUserId = null;

      if (route.params?.user?.id) {
        activeUserId = route.params.user.id;
      } else {
        const sessionString = await AsyncStorage.getItem("userSession");
        if (sessionString) {
          const parsedSession = JSON.parse(sessionString);
          activeUserId = parsedSession.id;
        }
      }

      console.log("DEBUG - ID User yang didapat:", activeUserId);

      // 2. Jika setelah dicari masih kosong, baru munculkan error
      if (!activeUserId) {
        setLoading(false);
        return Alert.alert(
          "Error",
          "Sesi login tidak ditemukan. Silakan login ulang.",
        );
      }

      // 3. Lanjutkan proses FormData jika ID sudah ketemu
      const formData = new FormData();
      formData.append("name", name);
      formData.append("id_user", activeUserId);
      formData.append("file", {
        uri: image,
        name: "product.jpg",
        type: "image/jpeg",
      });

      // ⚠️ PENTING: Pastikan IP ini sesuai dengan IPv4 laptop kamu (hasil ipconfig)
      // const BACKEND_URL = "http://192.168.0.101:8000/tailor/upload";

      const response = await axios.post(
        `${BACKEND_URL}/tailor/upload`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );

      setLoading(false);
      Alert.alert(
        "Sukses!",
        `Produk berhasil disimpan!\nAI mendeteksi sebagai: ${response.data.kategori_terdeteksi}`,
        [{ text: "OK", onPress: () => navigation.goBack() }],
      );
      setName("");
      setImage(null);
    } catch (error) {
      setLoading(false);
      console.log("Error Detail:", error.response?.data || error.message);
      Alert.alert(
        "Gagal",
        "Terjadi kesalahan saat upload. Cek terminal python!",
      );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Tombol Kembali */}
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color="#642D40" />
        </TouchableOpacity>

        <Text style={styles.title}>Upload Katalog Baru</Text>
        <Text style={styles.subtitle}>
          Tambahkan hasil jahitan untuk dianalisis oleh AI.
        </Text>

        <Text style={styles.label}>NAMA PRODUK / MODEL</Text>
        <TextInput
          style={styles.input}
          placeholder="Contoh: Gamis Brokat Modern"
          placeholderTextColor="#C4C9D4"
          value={name}
          onChangeText={setName}
        />

        <Text style={styles.label}>FOTO PRODUK</Text>
        <TouchableOpacity style={styles.uploadBox} onPress={pickImage}>
          {image ? (
            <Image source={{ uri: image }} style={styles.preview} />
          ) : (
            <View style={{ alignItems: "center" }}>
              <Ionicons name="camera-outline" size={40} color="#642D40" />
              <Text style={styles.uploadText}>Pilih Foto dari Galeri</Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.button}
          onPress={handleUpload}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Upload & Proses AI</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9F6F6" },
  scroll: { padding: 20 },
  backButton: { marginBottom: 15 },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#642D40",
    marginBottom: 5,
  },
  subtitle: { fontSize: 13, color: "#7D8597", marginBottom: 25 },
  label: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#7D8597",
    letterSpacing: 1,
    marginBottom: 8,
    marginTop: 10,
  },
  input: {
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 12,
    height: 50,
    paddingHorizontal: 15,
    fontSize: 14,
    color: "#2E3E5C",
    marginBottom: 15,
  },
  uploadBox: {
    height: 220,
    backgroundColor: "#FFF",
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#FADADD",
    borderStyle: "dashed",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 25,
    overflow: "hidden",
  },
  preview: { width: "100%", height: "100%" },
  uploadText: { color: "#642D40", marginTop: 10, fontWeight: "600" },
  button: {
    backgroundColor: "#642D40",
    height: 55,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  buttonText: {
    color: "#FFF",
    fontSize: 15,
    fontWeight: "bold",
    letterSpacing: 0.5,
  },
});
