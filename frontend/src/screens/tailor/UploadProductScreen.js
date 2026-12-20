import React, { useState } from "react";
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
import axios from "axios";
import { Ionicons } from "@expo/vector-icons";

export default function UploadProductScreen({ route, navigation }) {
  // Mengambil data user penjahit yang sedang login dari navigasi
  const { user } = route.params || {};

  const [name, setName] = useState("");
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(false);

  // 1. Fungsi Buka Galeri HP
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

  // 2. Fungsi Kirim Foto & Data ke FastAPI Backend
  const handleUpload = async () => {
    if (!name || !image) {
      return Alert.alert("Perhatian", "Nama produk dan foto wajib diisi!");
    }

    setLoading(true);

    try {
      const formData = new FormData();
      formData.append("name", name);
      formData.append("tailor_id", user ? user.id : "default-tailor-id");
      formData.append("file", {
        uri: image,
        name: "product.jpg",
        type: "image/jpeg",
      });

      // ⚠️ PENTING: Ganti dengan IPv4 laptop kamu (hasil ipconfig di CMD)
      const BACKEND_URL = "http://192.168.0.107:8000/tailor/upload";

      const response = await axios.post(BACKEND_URL, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      setLoading(false);
      Alert.alert(
        "Sukses!",
        `Produk berhasil disimpan!\nAI mendeteksi sebagai: ${response.data.kategori_terdeteksi}`,
      );
      setName("");
      setImage(null);
    } catch (error) {
      setLoading(false);
      console.log("Error Upload:", error);
      Alert.alert(
        "Gagal",
        "Tidak dapat mengunggah produk. Pastikan python main.py menyala!",
      );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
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
            <Text style={styles.buttonText}>Upload & Proses AI →</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9F6F6" },
  scroll: { padding: 20 },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#642D40",
    marginBottom: 5,
    marginTop: 10,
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
  appLogo: { width: 50, height: 50 },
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
