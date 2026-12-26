import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  StatusBar,
  Alert,
  ActivityIndicator,
  Image,
  Modal,
  Linking,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../config/supabase";
import { BACKEND_URL } from "../../config/api";
import { useLanguage } from "../../context/LanguageContext";

// ============================================================
// KONFIGURASI BACKEND FASTAPI (diambil dari config/api.js)
// ============================================================
const API_BASE_URL = BACKEND_URL;
const REQUEST_TIMEOUT_MS = 25000;
const DEFAULT_MATCH_COUNT = 5;

const THRESHOLD_OPTIONS = [
  { value: 0.3, label: "30%" },
  { value: 0.5, label: "50%" },
  { value: 0.7, label: "70%" },
];

const ANDROID_TOP_PADDING =
  Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0;

const formatRupiah = (value, fallback) => {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return `Rp ${Math.round(num)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
};

const formatPercent = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num * 100)));
};

const getMatchBadgeMeta = (percent, t) => {
  if (percent >= 70) {
    return {
      label: t("similarity.verySimilar"),
      bg: "#E8F5E9",
      color: "#2E7D32",
    };
  }
  if (percent >= 50) {
    return {
      label: t("similarity.quiteSimilar"),
      bg: "#E3F2FD",
      color: "#1565C0",
    };
  }
  return {
    label: t("similarity.similarAlt"),
    bg: "#FFF3E0",
    color: "#B26A00",
  };
};

const getInitials = (name) => {
  if (!name) return "T";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
};

const getFileMeta = (asset) => {
  const uri = asset?.uri || "";
  const rawName = asset?.fileName || uri.split("/").pop() || "outfit.jpg";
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
    fileName: hasExt ? rawName : `outfit_${Date.now()}${ext}`,
    mimeType,
  };
};

const makeI18nError = (key, params) => {
  const err = new Error(key);
  err.i18nKey = key;
  err.i18nParams = params;
  return err;
};

export default function AIStyleScreen({ navigation }) {
  const { t, tc } = useLanguage();

  const [userData, setUserData] = useState(null);

  // Input & konfigurasi pencarian AI (default 30%)
  const [selectedImage, setSelectedImage] = useState(null);
  const [threshold, setThreshold] = useState(0.3);

  // Status server & proses inferensi (disimpan sebagai key i18n agar ikut berubah saat toggle bahasa)
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState(null); // { ok, key, params }
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState(null); // { key, params } | { raw }
  const [resultData, setResultData] = useState(null);

  // Modal detail produk & buat pesanan
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [orderNote, setOrderNote] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const canGoBack =
    navigation?.getState?.()?.type === "stack" &&
    Boolean(navigation?.canGoBack?.());

  const formatCategoryLabel = (rawCategory) => {
    if (!rawCategory || rawCategory === "-") return "-";
    return tc(rawCategory);
  };

  useEffect(() => {
    const loadSession = async () => {
      try {
        const raw = await AsyncStorage.getItem("userSession");
        if (raw) setUserData(JSON.parse(raw));
      } catch (_) {
        // Sesi juga dicek ulang saat submit pesanan
      }
    };
    loadSession();
  }, []);

  // Cek koneksi ke GET / di main.py
  const handleTestConnection = useCallback(async () => {
    setTestingConnection(true);
    setConnectionStatus(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);

    try {
      const res = await fetch(`${API_BASE_URL}/`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });

      const json = await res.json();
      if (res.ok && json?.status === "ok") {
        const classCount = Array.isArray(json.classes)
          ? json.classes.length
          : 0;
        setConnectionStatus(
          classCount > 0
            ? {
                ok: true,
                key: "aiStyle.apiConnectedClasses",
                params: { count: classCount },
              }
            : { ok: true, key: "aiStyle.apiConnected" },
        );
      } else {
        setConnectionStatus({
          ok: false,
          key: "aiStyle.apiStatusError",
          params: { status: res.status },
        });
      }
    } catch (err) {
      const isTimeout = err?.name === "AbortError";
      setConnectionStatus({
        ok: false,
        key: isTimeout ? "aiStyle.apiTimeout" : "aiStyle.apiUnreachable",
        params: { url: API_BASE_URL },
      });
    } finally {
      clearTimeout(timeoutId);
      setTestingConnection(false);
    }
  }, []);

  const applyPickedAsset = (asset) => {
    if (!asset?.uri) return;
    setSelectedImage(getFileMeta(asset));
    setResultData(null);
    setErrorState(null);
  };

  const handlePickFromGallery = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          t("aiStyle.galleryPermTitle"),
          t("aiStyle.galleryPermDesc"),
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        // Jika memakai Expo SDK 51 ke bawah, ganti menjadi ImagePicker.MediaTypeOptions.Images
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
        t("aiStyle.galleryErrTitle"),
        err?.message || t("aiStyle.galleryErrDesc"),
      );
    }
  };

  const handleTakePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(t("aiStyle.cameraPermTitle"), t("aiStyle.cameraPermDesc"));
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        // Jika memakai Expo SDK 51 ke bawah, ganti menjadi ImagePicker.MediaTypeOptions.Images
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
        t("aiStyle.cameraErrTitle"),
        err?.message || t("aiStyle.cameraErrDesc"),
      );
    }
  };

  const handleClearImage = () => {
    setSelectedImage(null);
    setResultData(null);
    setErrorState(null);
  };

  // Kirim foto ke POST /customer/recommend di main.py via XMLHttpRequest
  const runRecommendation = async (customThreshold = threshold) => {
    if (!selectedImage?.uri) {
      Alert.alert(t("aiStyle.noPhotoTitle"), t("aiStyle.noPhotoDesc"));
      return;
    }

    Keyboard.dismiss();
    setLoading(true);
    setErrorState(null);

    try {
      const formData = new FormData();
      formData.append("file", {
        uri: selectedImage.uri,
        name: selectedImage.fileName,
        type: selectedImage.mimeType,
      });
      formData.append("match_threshold", String(customThreshold));
      formData.append("match_count", String(DEFAULT_MATCH_COUNT));
      formData.append("filter_by_category", "true");

      const response = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `${API_BASE_URL}/customer/recommend`);
        xhr.timeout = REQUEST_TIMEOUT_MS;
        xhr.setRequestHeader("Accept", "application/json");
        xhr.onload = () =>
          resolve({
            ok: xhr.status >= 200 && xhr.status < 300,
            status: xhr.status,
            text: xhr.responseText,
          });
        xhr.onerror = () => reject(makeI18nError("aiStyle.serverError"));
        xhr.ontimeout = () => {
          const e = new Error("timeout");
          e.name = "AbortError";
          reject(e);
        };
        xhr.send(formData);
      });

      const rawText = response.text;
      let payload = null;
      try {
        payload = rawText ? JSON.parse(rawText) : null;
      } catch (_) {
        throw makeI18nError("aiStyle.invalidJson", { status: response.status });
      }

      if (!response.ok || payload?.status === "error") {
        if (payload?.message) {
          throw new Error(payload.message);
        }
        throw makeI18nError("aiStyle.processError", {
          status: response.status,
        });
      }

      setResultData({
        search_category: payload?.search_category || "-",
        confidence: payload?.confidence ?? 0,
        top_predictions: Array.isArray(payload?.top_predictions)
          ? payload.top_predictions
          : [],
        results: Array.isArray(payload?.results) ? payload.results : [],
      });
      setConnectionStatus({
        ok: true,
        key: "aiStyle.analysisDone",
      });
    } catch (err) {
      if (err?.name === "AbortError") {
        setErrorState({
          key: "aiStyle.timeoutError",
          params: { sec: Math.round(REQUEST_TIMEOUT_MS / 1000) },
        });
      } else if (err?.i18nKey) {
        setErrorState({
          key: err.i18nKey,
          params: err.i18nParams,
        });
      } else if (err?.message) {
        setErrorState({ raw: err.message });
      } else {
        setErrorState({ key: "aiStyle.serverError" });
      }

      setConnectionStatus({
        ok: false,
        key: "aiStyle.recommendFailStatus",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleLowerThresholdAndRetry = () => {
    setThreshold(0.3);
    runRecommendation(0.3);
  };

  const handleOpenProductModal = (item) => {
    setSelectedProduct(item);
    setOrderNote("");
    setModalVisible(true);
  };

  const handleCloseProductModal = () => {
    if (submittingOrder) return;
    setModalVisible(false);
    setSelectedProduct(null);
    setOrderNote("");
  };

  const handleCallTailor = async (phoneNumber) => {
    const cleaned = String(phoneNumber || "").replace(/[^0-9+]/g, "");
    if (!cleaned) return;
    try {
      await Linking.openURL(`tel:${cleaned}`);
    } catch (_) {
      Alert.alert(
        t("common.contactTitle"),
        t("common.phoneLabel", { phone: phoneNumber }),
      );
    }
  };

  // Simpan pesanan baru ke public.orders (status: 'pending', current_step: 0)
  const executeCreateOrder = async () => {
    if (!selectedProduct?.id || submittingOrder) return;

    let session = userData;
    if (!session?.id) {
      try {
        const raw = await AsyncStorage.getItem("userSession");
        if (raw) {
          session = JSON.parse(raw);
          setUserData(session);
        }
      } catch (_) {
        session = null;
      }
    }

    if (!session?.id) {
      Alert.alert(t("common.sessionMissing"), t("aiStyle.loginAgainOrder"));
      return;
    }

    setSubmittingOrder(true);
    try {
      const insertPayload = {
        customer_id: session.id,
        product_id: selectedProduct.id,
        reference_image_url: null,
        status: "pending",
        total_price:
          selectedProduct.price !== null && selectedProduct.price !== undefined
            ? selectedProduct.price
            : null,
        note: orderNote.trim() || null,
        current_step: 0,
      };

      const { error } = await supabase.from("orders").insert(insertPayload);
      if (error) throw error;

      const productName = selectedProduct.name || t("common.defaultProduct");
      const atelierName =
        selectedProduct.tailor?.atelier_name || t("common.defaultTailor");

      setModalVisible(false);
      setSelectedProduct(null);
      setOrderNote("");

      Alert.alert(
        t("aiStyle.orderSentTitle"),
        t("aiStyle.orderSentBody", {
          product: productName,
          atelier: atelierName,
        }),
        [
          { text: t("aiStyle.stayHere"), style: "cancel" },
          {
            text: t("aiStyle.viewOrders"),
            onPress: () => {
              if (navigation?.navigate) {
                navigation.navigate("Orders");
              }
            },
          },
        ],
      );
    } catch (err) {
      Alert.alert(
        t("aiStyle.orderFailTitle"),
        err?.message || t("common.networkError"),
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleOrderPress = () => {
    if (!selectedProduct || submittingOrder) return;
    Keyboard.dismiss();

    Alert.alert(
      t("aiStyle.orderConfirmTitle"),
      t("aiStyle.orderConfirmBody", {
        product: selectedProduct.name || t("common.defaultProduct"),
        atelier:
          selectedProduct.tailor?.atelier_name || t("common.defaultTailor"),
        price: formatRupiah(selectedProduct.price, t("common.priceByTailor")),
      }),
      [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("aiStyle.orderConfirmYes"), onPress: executeCreateOrder },
      ],
    );
  };

  const renderProductCard = (item, index) => {
    const matchPercent =
      item.match_percent !== null && item.match_percent !== undefined
        ? Math.round(Number(item.match_percent))
        : formatPercent(item.similarity);
    const badgeMeta = getMatchBadgeMeta(matchPercent, t);

    return (
      <View key={`${item.id}-${index}`} style={styles.productCard}>
        <View style={styles.productTopRow}>
          <View style={styles.rankBadge}>
            <Text style={styles.rankText}>#{index + 1}</Text>
          </View>

          <View style={[styles.matchBadge, { backgroundColor: badgeMeta.bg }]}>
            <Text style={[styles.matchText, { color: badgeMeta.color }]}>
              {badgeMeta.label} · {matchPercent}%
            </Text>
          </View>
        </View>

        <View style={styles.productBody}>
          {item.image_url ? (
            <Image
              source={{ uri: item.image_url }}
              style={styles.productThumb}
            />
          ) : (
            <View style={styles.productThumbFallback}>
              <Ionicons name="shirt-outline" size={28} color="#642D40" />
            </View>
          )}

          <View style={styles.productInfo}>
            {item.kategori ? (
              <Text style={styles.productCategory} numberOfLines={1}>
                {formatCategoryLabel(item.kategori)}
              </Text>
            ) : null}
            <Text style={styles.productName} numberOfLines={2}>
              {item.name || t("common.defaultProduct")}
            </Text>
            <Text style={styles.productPrice}>
              {formatRupiah(item.price, t("common.priceByTailor"))}
            </Text>

            <View style={styles.tailorRow}>
              <Ionicons
                name="storefront-outline"
                size={13}
                color="#6B7280"
                style={{ marginRight: 5 }}
              />
              <Text style={styles.tailorText} numberOfLines={1}>
                {item.tailor?.atelier_name || t("common.defaultTailor")}
              </Text>
            </View>

            {item.tailor?.address ? (
              <View style={styles.addressRow}>
                <Ionicons
                  name="location-outline"
                  size={13}
                  color="#9CA3AF"
                  style={{ marginRight: 5 }}
                />
                <Text style={styles.addressText} numberOfLines={1}>
                  {item.tailor.address}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <TouchableOpacity
          style={styles.cardActionBtn}
          onPress={() => handleOpenProductModal(item)}
          activeOpacity={0.8}
        >
          <Text style={styles.cardActionText}>{t("aiStyle.detailBtn")}</Text>
          <Ionicons
            name="arrow-forward"
            size={15}
            color="#642D40"
            style={{ marginLeft: 6 }}
          />
        </TouchableOpacity>
      </View>
    );
  };

  const selectedModalPercent = selectedProduct
    ? selectedProduct.match_percent !== null &&
      selectedProduct.match_percent !== undefined
      ? Math.round(Number(selectedProduct.match_percent))
      : formatPercent(selectedProduct.similarity)
    : 0;
  const selectedModalMeta = getMatchBadgeMeta(selectedModalPercent, t);
  const errorMessage = errorState
    ? errorState.raw || t(errorState.key, errorState.params)
    : "";

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />

      {/* Header Ringkas */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.titleRow}>
            {canGoBack && (
              <TouchableOpacity
                style={styles.backBtn}
                onPress={() => navigation.goBack()}
                activeOpacity={0.7}
              >
                <Ionicons name="arrow-back" size={20} color="#642D40" />
              </TouchableOpacity>
            )}
            <Text style={styles.title}>{t("aiStyle.title")}</Text>
          </View>

          <TouchableOpacity
            style={styles.pingBtn}
            onPress={handleTestConnection}
            disabled={testingConnection}
            activeOpacity={0.75}
          >
            {testingConnection ? (
              <ActivityIndicator size="small" color="#642D40" />
            ) : (
              <>
                <View
                  style={[
                    styles.pingDot,
                    connectionStatus?.ok === true && styles.pingDotOk,
                    connectionStatus?.ok === false && styles.pingDotFail,
                  ]}
                />
                <Text style={styles.pingBtnText}>{t("aiStyle.testApi")}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.subtitle}>{t("aiStyle.subtitle")}</Text>

        {connectionStatus && (
          <View
            style={[
              styles.connectionBanner,
              connectionStatus.ok
                ? styles.connectionOkBg
                : styles.connectionFailBg,
            ]}
          >
            <Ionicons
              name={connectionStatus.ok ? "checkmark-circle" : "alert-circle"}
              size={14}
              color={connectionStatus.ok ? "#2E7D32" : "#B22031"}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.connectionText,
                connectionStatus.ok
                  ? styles.connectionOkText
                  : styles.connectionFailText,
              ]}
              numberOfLines={1}
            >
              {t(connectionStatus.key, connectionStatus.params)}
            </Text>
          </View>
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Area Upload Minimalis */}
        <View style={styles.uploadSection}>
          {selectedImage ? (
            <View style={styles.previewWrap}>
              <Image
                source={{ uri: selectedImage.uri }}
                style={styles.previewImage}
                resizeMode="cover"
              />
              <TouchableOpacity
                style={styles.removeImgBtn}
                onPress={handleClearImage}
                disabled={loading}
                activeOpacity={0.8}
              >
                <Ionicons name="close" size={18} color="#FFF" />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.uploadCanvas}
              onPress={handlePickFromGallery}
              activeOpacity={0.75}
            >
              <View style={styles.pickerIconCircle}>
                <Ionicons name="shirt-outline" size={32} color="#642D40" />
              </View>
              <Text style={styles.pickerTitle}>{t("aiStyle.uploadTitle")}</Text>
              <Text style={styles.pickerHint}>{t("aiStyle.uploadHint")}</Text>
            </TouchableOpacity>
          )}

          {/* Pilihan Sumber Foto */}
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
                {t("aiStyle.galleryBtn")}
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
              <Text style={styles.sourceBtnText}>{t("aiStyle.cameraBtn")}</Text>
            </TouchableOpacity>
          </View>

          {/* Threshold Segmented Pill */}
          <View style={styles.segmentRow}>
            <Text style={styles.segmentLabel}>
              {t("aiStyle.minSimilarity")}
            </Text>
            <View style={styles.segmentTrack}>
              {THRESHOLD_OPTIONS.map((opt) => {
                const active = threshold === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.segmentPill,
                      active && styles.segmentPillActive,
                    ]}
                    onPress={() => setThreshold(opt.value)}
                    disabled={loading}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        active && styles.segmentTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Satu Tombol CTA Utama */}
          <TouchableOpacity
            style={[
              styles.analyzeBtn,
              (!selectedImage || loading) && styles.btnDisabled,
            ]}
            onPress={() => runRecommendation(threshold)}
            disabled={!selectedImage || loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <>
                <ActivityIndicator
                  size="small"
                  color="#FFF"
                  style={styles.inlineIcon}
                />
                <Text style={styles.analyzeBtnText}>
                  {t("aiStyle.analyzingBtn")}
                </Text>
              </>
            ) : (
              <Text style={styles.analyzeBtnText}>
                {t("aiStyle.searchBtn")}
              </Text>
            )}
          </TouchableOpacity>

          {errorMessage ? (
            <View style={styles.errorBox}>
              <Ionicons
                name="warning-outline"
                size={17}
                color="#B22031"
                style={{ marginRight: 8, marginTop: 1 }}
              />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}
        </View>

        {/* Hasil Analisis Model EfficientNet-B0 */}
        {resultData && (
          <View style={styles.analysisCard}>
            <View style={styles.analysisHeader}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.analysisEyebrow}>
                  {t("aiStyle.detectedCategory")}
                </Text>
                <Text style={styles.detectedCategory}>
                  {formatCategoryLabel(resultData.search_category)}
                </Text>
              </View>

              <View style={styles.confidenceBadge}>
                <Text style={styles.confidenceText}>
                  {t("aiStyle.confidentBadge", {
                    pct: formatPercent(resultData.confidence),
                  })}
                </Text>
              </View>
            </View>

            {resultData.top_predictions.length > 0 && (
              <View style={styles.predList}>
                {resultData.top_predictions.map((pred, idx) => {
                  const pct = formatPercent(pred.confidence);
                  return (
                    <View
                      key={`${pred.category}-${idx}`}
                      style={styles.predRow}
                    >
                      <View style={styles.predTopLine}>
                        <Text
                          style={[
                            styles.predCategory,
                            idx === 0 && styles.predCategoryTop,
                          ]}
                        >
                          {formatCategoryLabel(pred.category)}
                        </Text>
                        <Text style={styles.predPercent}>{pct}%</Text>
                      </View>
                      <View style={styles.predTrack}>
                        <View
                          style={[
                            styles.predFill,
                            idx === 0 && styles.predFillTop,
                            { width: `${Math.max(pct, 2)}%` },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* Daftar Rekomendasi Top Produk Tailor */}
        {resultData && (
          <View style={styles.resultsHeaderRow}>
            <Text style={styles.resultsTitle}>
              {t("aiStyle.topProductsTitle", {
                count: resultData.results.length,
              })}
            </Text>
            <Text style={styles.resultsSubtitle}>
              {t("aiStyle.topProductsSubtitle")}
            </Text>
          </View>
        )}

        {resultData && resultData.results.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="search-outline" size={42} color="#642D40" />
            <Text style={styles.emptyTitle}>
              {t("aiStyle.emptyTitle", {
                threshold: Math.round(threshold * 100),
              })}
            </Text>
            <Text style={styles.emptySubtitle}>
              {t("aiStyle.emptySubtitle", {
                category: formatCategoryLabel(resultData.search_category),
              })}
            </Text>

            {threshold > 0.3 && (
              <TouchableOpacity
                style={styles.retryLowerBtn}
                onPress={handleLowerThresholdAndRetry}
                disabled={loading}
                activeOpacity={0.8}
              >
                <Text style={styles.retryLowerBtnText}>
                  {t("aiStyle.lowerThresholdBtn")}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          resultData?.results.map((item, idx) => renderProductCard(item, idx))
        )}
      </ScrollView>

      {/* Modal Detail Produk Rekomendasi & Kirim Order */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={handleCloseProductModal}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t("aiStyle.modalTitle")}</Text>
              <TouchableOpacity
                onPress={handleCloseProductModal}
                disabled={submittingOrder}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {selectedProduct && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.modalScroll}
              >
                <View style={styles.modalHeroWrap}>
                  {selectedProduct.image_url ? (
                    <Image
                      source={{ uri: selectedProduct.image_url }}
                      style={styles.modalHeroImg}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.modalHeroFallback}>
                      <Ionicons
                        name="shirt-outline"
                        size={48}
                        color="#642D40"
                      />
                    </View>
                  )}

                  <View style={styles.modalMatchChip}>
                    <Text style={styles.modalMatchChipText}>
                      {selectedModalMeta.label} · {selectedModalPercent}%
                    </Text>
                  </View>
                </View>

                <View style={styles.modalInfoCard}>
                  {selectedProduct.kategori ? (
                    <Text style={styles.modalCategory}>
                      {formatCategoryLabel(selectedProduct.kategori)}
                    </Text>
                  ) : null}
                  <Text style={styles.modalProductName}>
                    {selectedProduct.name || t("common.defaultProduct")}
                  </Text>
                  <Text style={styles.modalPrice}>
                    {formatRupiah(
                      selectedProduct.price,
                      t("common.priceByTailor"),
                    )}
                  </Text>
                  {selectedProduct.description ? (
                    <Text style={styles.modalDesc}>
                      {selectedProduct.description}
                    </Text>
                  ) : null}
                </View>

                {/* Info Tailor */}
                <View style={styles.tailorCard}>
                  <View style={styles.tailorCardHeader}>
                    {selectedProduct.tailor?.avatar_url ? (
                      <Image
                        source={{ uri: selectedProduct.tailor.avatar_url }}
                        style={styles.tailorAvatar}
                      />
                    ) : (
                      <View style={styles.tailorAvatarFallback}>
                        <Text style={styles.tailorInitials}>
                          {getInitials(
                            selectedProduct.tailor?.atelier_name ||
                              selectedProduct.tailor?.name,
                          )}
                        </Text>
                      </View>
                    )}

                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.tailorAtelierName}>
                        {selectedProduct.tailor?.atelier_name ||
                          t("common.defaultTailor")}
                      </Text>
                      {selectedProduct.tailor?.name ? (
                        <Text style={styles.tailorOwnerName}>
                          {t("aiStyle.tailorRole", {
                            name: selectedProduct.tailor.name,
                          })}
                        </Text>
                      ) : null}
                      {selectedProduct.tailor?.address ? (
                        <Text style={styles.tailorAddress}>
                          {selectedProduct.tailor.address}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {selectedProduct.tailor?.phone_number ? (
                    <TouchableOpacity
                      style={styles.callBtn}
                      onPress={() =>
                        handleCallTailor(selectedProduct.tailor.phone_number)
                      }
                      activeOpacity={0.75}
                    >
                      <Ionicons
                        name="call-outline"
                        size={15}
                        color="#642D40"
                        style={styles.inlineIcon}
                      />
                      <Text style={styles.callBtnText}>
                        {t("aiStyle.callTailorBtn")}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {/* Catatan Pesanan */}
                <View style={styles.noteSection}>
                  <Text style={styles.noteLabel}>{t("aiStyle.noteLabel")}</Text>
                  <TextInput
                    style={styles.noteInput}
                    placeholder={t("aiStyle.notePlaceholder")}
                    placeholderTextColor="#9CA3AF"
                    value={orderNote}
                    onChangeText={setOrderNote}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    editable={!submittingOrder}
                  />
                  <Text style={styles.noteHelpText}>
                    {t("aiStyle.noteHelpText")}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[
                    styles.orderSubmitBtn,
                    submittingOrder && styles.btnDisabled,
                  ]}
                  onPress={handleOrderPress}
                  disabled={submittingOrder}
                  activeOpacity={0.8}
                >
                  {submittingOrder ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <>
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={18}
                        color="#FFF"
                        style={styles.inlineIcon}
                      />
                      <Text style={styles.orderSubmitBtnText}>
                        {t("aiStyle.orderBtn")}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F9F6F6",
    paddingTop: ANDROID_TOP_PADDING,
  },
  header: {
    paddingTop: 18,
    paddingBottom: 14,
    paddingHorizontal: 22,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#EFE8EB",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  title: {
    fontSize: 25,
    fontWeight: "700",
    color: "#642D40",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: "#7A6F73",
    marginTop: 4,
  },
  pingBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
    minWidth: 78,
    justifyContent: "center",
  },
  pingDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#B7ACB0",
    marginRight: 6,
  },
  pingDotOk: {
    backgroundColor: "#2E7D32",
  },
  pingDotFail: {
    backgroundColor: "#B22031",
  },
  pingBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#642D40",
  },
  connectionBanner: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 12,
  },
  connectionOkBg: { backgroundColor: "#E8F5E9" },
  connectionFailBg: { backgroundColor: "#FDECEE" },
  connectionText: { fontSize: 12, fontWeight: "500", flex: 1 },
  connectionOkText: { color: "#2E7D32" },
  connectionFailText: { color: "#B22031" },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 6,
    paddingBottom: 112,
  },

  // --- AREA UPLOAD MINIMALIS ---
  uploadSection: {
    marginBottom: 24,
  },
  uploadCanvas: {
    width: "100%",
    height: 256,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#DACAD0",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  pickerIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#F4ECEF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#642D40",
  },
  pickerHint: {
    fontSize: 12.5,
    color: "#8B7F83",
    marginTop: 5,
    textAlign: "center",
  },
  previewWrap: {
    width: "100%",
    maxWidth: 320,
    aspectRatio: 1,
    alignSelf: "center",
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
  },
  previewImage: {
    width: "100%",
    height: "100%",
  },
  removeImgBtn: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(31, 41, 55, 0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  sourceRow: {
    flexDirection: "row",
    marginTop: 14,
  },
  sourceSpacer: {
    width: 12,
  },
  sourceBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6DCE0",
    borderRadius: 14,
    paddingVertical: 13,
  },
  sourceBtnText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#642D40",
  },
  segmentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 18,
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#5C5256",
  },
  segmentTrack: {
    flexDirection: "row",
    backgroundColor: "#ECE5E7",
    borderRadius: 12,
    padding: 3,
  },
  segmentPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9,
  },
  segmentPillActive: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  segmentText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#7A6F73",
  },
  segmentTextActive: {
    color: "#642D40",
    fontWeight: "700",
  },
  analyzeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#642D40",
    borderRadius: 16,
    paddingVertical: 16,
    marginTop: 20,
    minHeight: 54,
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  analyzeBtnText: {
    color: "#FFF",
    fontSize: 15,
    fontWeight: "700",
  },
  inlineIcon: {
    marginRight: 7,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FDECEE",
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    color: "#B22031",
    lineHeight: 18,
  },

  // --- HASIL ANALISIS ---
  analysisCard: {
    backgroundColor: "#FFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 18,
    marginBottom: 20,
  },
  analysisHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  analysisEyebrow: {
    fontSize: 11.5,
    color: "#8B7F83",
    fontWeight: "500",
  },
  detectedCategory: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1F2937",
    marginTop: 2,
    textTransform: "capitalize",
  },
  confidenceBadge: {
    backgroundColor: "#E8F5E9",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
  },
  confidenceText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2E7D32",
  },
  predList: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#F2ECEE",
  },
  predRow: {
    marginBottom: 10,
  },
  predTopLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  predCategory: {
    fontSize: 12.5,
    color: "#5C5256",
    textTransform: "capitalize",
  },
  predCategoryTop: {
    fontWeight: "700",
    color: "#642D40",
  },
  predPercent: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
  },
  predTrack: {
    height: 6,
    backgroundColor: "#F3ECEF",
    borderRadius: 3,
    overflow: "hidden",
  },
  predFill: {
    height: "100%",
    backgroundColor: "#C5AAB4",
    borderRadius: 3,
  },
  predFillTop: {
    backgroundColor: "#642D40",
  },

  // --- DAFTAR PRODUK ---
  resultsHeaderRow: {
    marginBottom: 12,
  },
  resultsTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#642D40",
  },
  resultsSubtitle: {
    fontSize: 12,
    color: "#8B7F83",
    marginTop: 2,
  },
  emptyCard: {
    backgroundColor: "#FFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 28,
    alignItems: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#642D40",
    textAlign: "center",
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 12.5,
    color: "#7A6F73",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },
  retryLowerBtn: {
    backgroundColor: "#642D40",
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 11,
    marginTop: 16,
  },
  retryLowerBtnText: {
    color: "#FFF",
    fontSize: 13,
    fontWeight: "700",
  },
  productCard: {
    backgroundColor: "#FFF",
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
  productTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  rankBadge: {
    backgroundColor: "#F4ECEF",
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  rankText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#642D40",
  },
  matchBadge: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  matchText: {
    fontSize: 11,
    fontWeight: "700",
  },
  productBody: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  productThumb: {
    width: 86,
    height: 86,
    borderRadius: 14,
    backgroundColor: "#F3F4F6",
  },
  productThumbFallback: {
    width: 86,
    height: 86,
    borderRadius: 14,
    backgroundColor: "#F4ECEF",
    alignItems: "center",
    justifyContent: "center",
  },
  productInfo: {
    flex: 1,
    marginLeft: 14,
  },
  productCategory: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#642D40",
    textTransform: "uppercase",
    marginBottom: 2,
  },
  productName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1F2937",
  },
  productPrice: {
    fontSize: 14,
    fontWeight: "700",
    color: "#642D40",
    marginTop: 5,
  },
  tailorRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
  },
  tailorText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4B5563",
    flex: 1,
  },
  addressRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  addressText: {
    fontSize: 11.5,
    color: "#8B7F83",
    flex: 1,
  },
  cardActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F4ECEF",
    borderRadius: 12,
    paddingVertical: 11,
    marginTop: 14,
  },
  cardActionText: {
    color: "#642D40",
    fontSize: 13,
    fontWeight: "700",
  },

  // --- MODAL DETAIL ---
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#F9F6F6",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: "90%",
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFF",
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#EFE8EB",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#642D40",
  },
  modalCloseBtn: {
    padding: 2,
  },
  modalScroll: {
    padding: 18,
    paddingBottom: 40,
  },
  modalHeroWrap: {
    position: "relative",
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#F3F4F6",
    marginBottom: 14,
  },
  modalHeroImg: {
    width: "100%",
    height: 250,
  },
  modalHeroFallback: {
    width: "100%",
    height: 210,
    backgroundColor: "#F4ECEF",
    alignItems: "center",
    justifyContent: "center",
  },
  modalMatchChip: {
    position: "absolute",
    bottom: 12,
    left: 12,
    backgroundColor: "rgba(100, 45, 64, 0.92)",
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  modalMatchChipText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#FFF",
  },
  modalInfoCard: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 16,
    marginBottom: 14,
  },
  modalCategory: {
    fontSize: 11,
    fontWeight: "700",
    color: "#642D40",
    textTransform: "uppercase",
    marginBottom: 3,
  },
  modalProductName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1F2937",
  },
  modalPrice: {
    fontSize: 16,
    fontWeight: "700",
    color: "#642D40",
    marginTop: 5,
  },
  modalDesc: {
    fontSize: 13,
    color: "#4B5563",
    lineHeight: 19,
    marginTop: 8,
  },
  tailorCard: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 15,
    marginBottom: 14,
  },
  tailorCardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  tailorAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    borderColor: "#642D40",
  },
  tailorAvatarFallback: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#F4ECEF",
    alignItems: "center",
    justifyContent: "center",
  },
  tailorInitials: {
    fontSize: 17,
    fontWeight: "700",
    color: "#642D40",
  },
  tailorAtelierName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1F2937",
  },
  tailorOwnerName: {
    fontSize: 12,
    color: "#5C5256",
    marginTop: 1,
  },
  tailorAddress: {
    fontSize: 12,
    color: "#8B7F83",
    marginTop: 2,
    lineHeight: 16,
  },
  callBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F4ECEF",
    borderRadius: 11,
    paddingVertical: 10,
    marginTop: 12,
  },
  callBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#642D40",
  },
  noteSection: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 15,
    marginBottom: 16,
  },
  noteLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#642D40",
    marginBottom: 8,
  },
  noteInput: {
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 13,
    color: "#1F2937",
    minHeight: 78,
  },
  noteHelpText: {
    fontSize: 11.5,
    color: "#8B7F83",
    marginTop: 8,
    lineHeight: 16,
  },
  orderSubmitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#642D40",
    borderRadius: 14,
    paddingVertical: 15,
    minHeight: 52,
  },
  orderSubmitBtnText: {
    color: "#FFF",
    fontSize: 14.5,
    fontWeight: "700",
  },
});
