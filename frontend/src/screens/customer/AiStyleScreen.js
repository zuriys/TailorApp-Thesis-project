import React, { useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  ScrollView,
  Alert,
  SafeAreaView,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import axios from "axios";
import { Ionicons } from "@expo/vector-icons";

export default function AiStyleScreen() {
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState([]);
  const [category, setCategory] = useState("");

  // 1. Fungsi ambil foto dari Kamera/Galeri
  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.8,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
      sendToAI(result.assets[0].uri);
    }
  };

  // 2. Fungsi Kirim ke FastAPI
  const sendToAI = async (uri) => {
    setLoading(true);
    setResults([]);

    // GANTI IP INI DENGAN IP LAPTOP KAMU (Hasil ipconfig)
    const BACKEND_URL = "http://192.168.0.107:8000/customer/recommend";

    let formData = new FormData();
    formData.append("file", {
      uri: uri,
      name: "inspiration.jpg",
      type: "image/jpeg",
    });

    try {
      const response = await axios.post(BACKEND_URL, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setCategory(response.data.detected_category);
      setResults(response.data.recommendations);
    } catch (error) {
      Alert.alert(
        "Gagal Terhubung",
        "Pastikan python main.py di laptop menyala!",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Visual AI Match</Text>

        <TouchableOpacity style={styles.uploadBox} onPress={pickImage}>
          {image ? (
            <Image source={{ uri: image }} style={styles.preview} />
          ) : (
            <Ionicons name="camera" size={40} color="#642D40" />
          )}
          <Text style={styles.uploadText}>Tap to Upload Inspiration</Text>
        </TouchableOpacity>

        {loading && (
          <ActivityIndicator
            size="large"
            color="#642D40"
            style={{ margin: 20 }}
          />
        )}

        {results.length > 0 && (
          <Text style={styles.resultTitle}>
            Found {results.length} similar items (Category: {category})
          </Text>
        )}

        {results.map((item, index) => (
          <View key={index} style={styles.card}>
            <Image source={{ uri: item.image_url }} style={styles.cardImg} />
            <View style={styles.cardBody}>
              <Text style={styles.cardName}>{item.name}</Text>
              <Text style={styles.simScore}>
                Similarity: {(item.similarity * 100).toFixed(1)}%
              </Text>
            </View>
          </View>
        ))}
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
    marginBottom: 20,
  },
  uploadBox: {
    height: 200,
    backgroundColor: "#FFF",
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#642D40",
    borderStyle: "dashed",
  },
  preview: { width: "100%", height: "100%", borderRadius: 20 },
  card: {
    backgroundColor: "#FFF",
    borderRadius: 15,
    flexDirection: "row",
    padding: 10,
    marginBottom: 10,
    elevation: 3,
  },
  cardImg: { width: 80, height: 80, borderRadius: 10 },
  cardBody: { marginLeft: 15, justifyContent: "center" },
  cardTitle: { fontWeight: "bold" },
  cardSimilarity: { color: "#642D40" },
});
