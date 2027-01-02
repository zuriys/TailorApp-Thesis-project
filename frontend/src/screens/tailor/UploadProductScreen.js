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
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  StatusBar,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { Ionicons } from "@expo/vector-icons";
import { BACKEND_URL } from "../../config/api";
import { useLanguage } from "../../context/LanguageContext";

const UPLOAD_TIMEOUT_MS = 30000;

const ANDROID_TOP_PADDING =
  Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0;

const getFileMeta = (asset) => {
  const uri = asset?.uri || "";
  const rawName = asset?.fileName || uri.split("/").pop() || "product.jpg";
  const lower = rawName.toLowerCase();

  let mimeType = asset?.mimeType || "image/jpeg";
  if (!asset?.mimeType) {
    if (lower.endsWith(".png")) mimeType = "image/png";
    else if (lower.endsWith(".webp")) mimeType = "image/webp";
    else mimeType = "image/jpeg";
  }

  const hasExt = /\.(jpe?g|png|webp)$/i.test(rawName);
  const ext =
    mimeType === "image/png"
      ? ".png"
      : mimeType === "image/webp"
        ? ".webp"
        : ".jpg";

  return {
    uri,
    fileName: hasExt ? rawName : `product_${Date.now()}${ext}`,
    mimeType,
  };
};

export default function UploadProductScreen({ route, navigation }) {
  const { t, tc } = useLanguage();

  const [name, setName] = useState("");
  const [selectedImage, setSelectedImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [price, setPrice] = useState("");

  // halaman dibuka, otomatis cari tahu siapa user yang login
  useEffect(() => {
    const loadUser = async () => {
      try {
        // 1. Cek dari parameter navigasi (kiriman dari Dashboard / Portfolio)
        if (route?.params?.user?.id) {
          setCurrentUserId(route.params.user.id);
        } else {
          // 2. Jika tidak ada, ambil langsung dari memori HP (AsyncStorage)
          const sessionString = await AsyncStorage.getItem("userSession");
          if (sessionString) {
            const parsed = JSON.parse(sessionString);
            if (parsed?.id) setCurrentUserId(parsed.id);
          }
        }
      } catch (error) {
        console.log("Gagal memuat ID user:", error);
      }
    };
    loadUser();
  }, [route?.params?.user?.id]);

  const applyPickedAsset = (asset) => {
    if (!asset?.uri) return;
    setSelectedImage(getFileMeta(asset));
  };

  const handlePickFromGallery = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          t("uploadProduct.galleryPermTitle"),
          t("uploadProduct.galleryPermDesc"),
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        // Jika  Expo SDK 51 ke bawah, ganti menjadi ImagePicker.MediaTypeOptions.Images
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets?.length > 0) {
        applyPickedAsset(result.assets[0]);
      }
    } catch (err) {
      Alert.alert(
        t("uploadProduct.galleryErrTitle"),
        err?.message || t("uploadProduct.galleryErrDesc"),
      );
    }
  };

  const handleTakePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          t("uploadProduct.cameraPermTitle"),
          t("uploadProduct.cameraPermDesc"),
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        // Jika  Expo SDK 51 ke bawah, ganti menjadi ImagePicker.MediaTypeOptions.Images
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets?.length > 0) {
        applyPickedAsset(result.assets[0]);
      }
    } catch (err) {
      Alert.alert(
        t("uploadProduct.cameraErrTitle"),
        err?.message || t("uploadProduct.cameraErrDesc"),
      );
    }
  };

  const handleClearImage = () => {
    if (loading) return;
    setSelectedImage(null);
  };

  const handleUpload = async () => {
    const trimmedName = name.trim();
    if (!trimmedName || !selectedImage?.uri) {
      Alert.alert(
        t("uploadProduct.attentionTitle"),
        t("uploadProduct.requiredFieldsDesc"),
      );
      return;
    }

    Keyboard.dismiss();
    setLoading(true);

    try {
      // Ambil ID langsung saat tombol diklik (params -> state -> AsyncStorage)
      let activeUserId = route?.params?.user?.id || currentUserId || null;

      if (!activeUserId) {
        const sessionString = await AsyncStorage.getItem("userSession");
        if (sessionString) {
          const parsedSession = JSON.parse(sessionString);
          activeUserId = parsedSession?.id || null;
        }
      }

      if (!activeUserId) {
        Alert.alert(
          t("uploadProduct.errorTitle"),
          t("uploadProduct.sessionMissingDesc"),
        );
        return;
      }

      const formData = new FormData();
      formData.append("name", trimmedName);
      formData.append("id_user", activeUserId);

      const cleanedPrice = price.replace(/[^0-9]/g, "");
      if (cleanedPrice) {
        formData.append("price", cleanedPrice);
      }

      formData.append("file", {
        uri: selectedImage.uri,
        name: selectedImage.fileName,
        type: selectedImage.mimeType,
      });

      const response = await axios.post(
        `${BACKEND_URL}/tailor/upload`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
          timeout: UPLOAD_TIMEOUT_MS,
        },
      );

      const rawCategory = response?.data?.kategori_terdeteksi;
      const detectedLabel = rawCategory
        ? tc(rawCategory)
        : t("uploadProduct.unknownCategory");

      setName("");
      setPrice("");
      setSelectedImage(null);

      Alert.alert(
        t("uploadProduct.successTitle"),
        t("uploadProduct.successDesc", { category: detectedLabel }),
        [
          {
            text: t("uploadProduct.okBtn"),
            onPress: () => {
              if (navigation?.canGoBack?.()) navigation.goBack();
            },
          },
        ],
      );
    } catch (error) {
      console.log("Error Detail:", error.response?.data || error.message);
      const isTimeout = error?.code === "ECONNABORTED";
      const serverMsg =
        error?.response?.data?.message || error?.response?.data?.detail;
      const fallbackMsg = isTimeout
        ? t("uploadProduct.timeoutDesc")
        : t("uploadProduct.failDesc");

      Alert.alert(t("uploadProduct.failTitle"), serverMsg || fallbackMsg);
    } finally {
      setLoading(false);
    }
  };

  const isSubmitDisabled = loading || !name.trim() || !selectedImage;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
        >
          {/* Header dengan Tombol Kembali */}
          <View style={styles.header}>
            {navigation?.canGoBack?.() && (
              <TouchableOpacity
                style={styles.backButton}
                onPress={() => navigation.goBack()}
                disabled={loading}
                activeOpacity={0.75}
              >
                <Ionicons name="arrow-back" size={20} color="#642D40" />
              </TouchableOpacity>
            )}
            <Text style={styles.title}>{t("uploadProduct.title")}</Text>
            <Text style={styles.subtitle}>{t("uploadProduct.subtitle")}</Text>
          </View>

          {/* Form Nama Produk */}
          <View style={styles.card}>
            <Text style={styles.label}>
              {t("uploadProduct.nameLabel")}{" "}
              <Text style={styles.required}>*</Text>
            </Text>
            <TextInput
              style={styles.input}
              placeholder={t("uploadProduct.namePlaceholder")}
              placeholderTextColor="#9CA3AF"
              value={name}
              onChangeText={setName}
              editable={!loading}
              returnKeyType="done"
            />

            <Text style={styles.label}>Harga Produk (Rp)</Text>
            <TextInput
              style={styles.input}
              placeholder="Contoh: 250000"
              placeholderTextColor="#9CA3AF"
              value={price}
              onChangeText={(text) => setPrice(text.replace(/[^0-9]/g, ""))}
              editable={!loading}
              keyboardType="numeric"
              returnKeyType="done"
            />

            <Text style={[styles.label, styles.photoLabelSpacing]}>
              {t("uploadProduct.photoLabel")}{" "}
              <Text style={styles.required}>*</Text>
            </Text>

            {selectedImage ? (
              <View style={styles.previewWrap}>
                <Image
                  source={{ uri: selectedImage.uri }}
                  style={styles.preview}
                  resizeMode="cover"
                />
                <TouchableOpacity
                  style={styles.removeImgBtn}
                  onPress={handleClearImage}
                  disabled={loading}
                  activeOpacity={0.8}
                >
                  <Ionicons name="close" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.uploadCanvas}
                onPress={handlePickFromGallery}
                disabled={loading}
                activeOpacity={0.75}
              >
                <View style={styles.pickerIconCircle}>
                  <Ionicons name="shirt-outline" size={32} color="#642D40" />
                </View>
                <Text style={styles.pickerTitle}>
                  {t("uploadProduct.pickerTitle")}
                </Text>
                <Text style={styles.pickerHint}>
                  {t("uploadProduct.pickerHint")}
                </Text>
              </TouchableOpacity>
            )}

            {/* Pilihan Sumber Foto: Galeri & Kamera */}
            <View style={styles.sourceRow}>
              <TouchableOpacity
                style={[styles.sourceBtn, loading && styles.btnDisabled]}
                onPress={handlePickFromGallery}
                disabled={loading}
                activeOpacity={0.75}
              >
                <Ionicons
                  name="images-outline"
                  size={17}
                  color="#642D40"
                  style={styles.inlineIcon}
                />
                <Text style={styles.sourceBtnText}>
                  {t("uploadProduct.galleryBtn")}
                </Text>
              </TouchableOpacity>

              <View style={styles.sourceSpacer} />

              <TouchableOpacity
                style={[styles.sourceBtn, loading && styles.btnDisabled]}
                onPress={handleTakePhoto}
                disabled={loading}
                activeOpacity={0.75}
              >
                <Ionicons
                  name="camera-outline"
                  size={17}
                  color="#642D40"
                  style={styles.inlineIcon}
                />
                <Text style={styles.sourceBtnText}>
                  {t("uploadProduct.cameraBtn")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Info Singkat Proses AI */}
          <View style={styles.infoBox}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color="#642D40"
              style={styles.infoIcon}
            />
            <Text style={styles.infoText}>{t("uploadProduct.infoNote")}</Text>
          </View>

          {/* Tombol Upload Utama */}
          <TouchableOpacity
            style={[styles.button, isSubmitDisabled && styles.btnDisabled]}
            onPress={handleUpload}
            disabled={isSubmitDisabled}
            activeOpacity={0.85}
          >
            {loading ? (
              <>
                <ActivityIndicator
                  color="#FFFFFF"
                  size="small"
                  style={styles.inlineIcon}
                />
                <Text style={styles.buttonText}>
                  {t("uploadProduct.uploadingBtn")}
                </Text>
              </>
            ) : (
              <>
                <Ionicons
                  name="cloud-upload-outline"
                  size={18}
                  color="#FFFFFF"
                  style={styles.inlineIcon}
                />
                <Text style={styles.buttonText}>
                  {t("uploadProduct.submitBtn")}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flex: 1,
    backgroundColor: "#F9F6F6",
    paddingTop: ANDROID_TOP_PADDING,
  },
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 44,
  },

  // --- HEADER ---
  header: {
    marginBottom: 18,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#EFE8EB",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: "#642D40",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: "#7A6F73",
    marginTop: 4,
    lineHeight: 18,
  },

  // --- CARD FORM ---
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 16,
    marginBottom: 14,
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 7,
  },
  photoLabelSpacing: {
    marginTop: 6,
  },
  required: {
    color: "#B22031",
  },
  input: {
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: "#1F2937",
    marginBottom: 10,
  },

  // --- UPLOAD AREA ---
  uploadCanvas: {
    width: "100%",
    height: 220,
    backgroundColor: "#FCF9FA",
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#DACAD0",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  pickerIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#F4ECEF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  pickerTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#642D40",
  },
  pickerHint: {
    fontSize: 12,
    color: "#8B7F83",
    marginTop: 4,
    textAlign: "center",
    lineHeight: 17,
  },
  previewWrap: {
    width: "100%",
    maxWidth: 300,
    aspectRatio: 1,
    alignSelf: "center",
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E8DFE2",
  },
  preview: {
    width: "100%",
    height: "100%",
  },
  removeImgBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(31, 41, 55, 0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  sourceRow: {
    flexDirection: "row",
    marginTop: 12,
  },
  sourceSpacer: {
    width: 10,
  },
  sourceBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 12,
    paddingVertical: 11,
  },
  sourceBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#642D40",
  },

  // --- INFO BOX ---
  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#F4ECEF",
    borderRadius: 14,
    padding: 13,
    marginBottom: 18,
  },
  infoIcon: {
    marginRight: 8,
    marginTop: 1,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    color: "#5C3A46",
    lineHeight: 17,
  },

  // --- CTA BUTTON ---
  button: {
    flexDirection: "row",
    backgroundColor: "#642D40",
    borderRadius: 16,
    paddingVertical: 15,
    minHeight: 54,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  inlineIcon: {
    marginRight: 7,
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
