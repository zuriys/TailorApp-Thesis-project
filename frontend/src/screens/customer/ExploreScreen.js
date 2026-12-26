import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  FlatList,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  Alert,
  ActivityIndicator,
  Image,
  RefreshControl,
  Modal,
  Linking,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../../config/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLanguage } from "../../context/LanguageContext";

// ============================================================
// KONFIGURASI AWAL (sesuaikan bila diperlukan)
// ============================================================
const INITIAL_ORDER_STATUS = "pending";
const INITIAL_ORDER_STEP = 0; // 0 = Menunggu approval tailor (ubah ke 1 jika stepper dimulai dari 1)

// Kolom FK tailor di tabel products (merujuk ke profiles.id)
const PRODUCT_TAILOR_FK_CANDIDATES = [
  "tailor_id",
  "user_id",
  "id_tailor",
  "id_user",
];

// Kolom terkonfirmasi dari tabel profiles, tailor_profiles, & measurements
const PROFILE_COLUMNS = "id, name, email, role, phone_number, avatar_url";
const TAILOR_PROFILE_COLUMNS =
  "id, id_user, atelier_name, address, year_established, description";
const MEASUREMENT_FIELDS = [
  "chest_size",
  "waist_size",
  "hip_size",
  "shoulder_width",
  "arm_length",
  "body_length",
];
const MEASUREMENT_COLUMNS = [
  "id",
  "user_id",
  ...MEASUREMENT_FIELDS,
  "notes",
].join(", ");

const ANDROID_TOP_PADDING =
  Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0;

const pickField = (obj, candidates) => {
  if (!obj) return null;
  for (const key of candidates) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== "") {
      return obj[key];
    }
  }
  return null;
};

const normalizeProduct = (raw) => {
  const rawPrice = pickField(raw, ["price", "base_price", "harga"]);
  const parsedPrice =
    rawPrice !== null && rawPrice !== "" ? Number(rawPrice) : null;
  const validPrice =
    parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice >= 0
      ? parsedPrice
      : null;

  return {
    id: raw.id,
    tailorUserId: pickField(raw, PRODUCT_TAILOR_FK_CANDIDATES),
    name:
      pickField(raw, ["name", "product_name", "title", "nama_produk"]) || "",
    price: validPrice,
    category: pickField(raw, ["category", "kategori", "type"]) || "",
    description: pickField(raw, ["description", "deskripsi", "detail"]) || "",
    imageUrl: pickField(raw, [
      "image_url",
      "photo_url",
      "image",
      "thumbnail_url",
      "foto_url",
    ]),
  };
};

const formatRupiah = (value, fallback) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return fallback;
  }
  const rounded = Math.round(Number(value));
  return `Rp ${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
};

const getInitials = (name) => {
  if (!name || name === "-") return "T";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
};

const countFilledMeasurements = (measurement) => {
  if (!measurement) return 0;
  return MEASUREMENT_FIELDS.filter((key) => {
    const val = measurement[key];
    return val !== null && val !== undefined && String(val).trim() !== "";
  }).length;
};

export default function TailorsScreen() {
  const { t, tc } = useLanguage();
  const tRef = useRef(t);
  tRef.current = t;

  const [userData, setUserData] = useState(null);
  const [tailors, setTailors] = useState([]);
  const [customerMeasurement, setCustomerMeasurement] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Single modal dengan 2 mode: "detail" (Info Tailor + How to Order + Katalog) & "order" (Form Order)
  const [modalVisible, setModalVisible] = useState(false);
  const [modalView, setModalView] = useState("detail");
  const [selectedTailor, setSelectedTailor] = useState(null);
  const [showHowToOrder, setShowHowToOrder] = useState(true);

  // State form order
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [orderNote, setOrderNote] = useState("");
  const [loadingMeasurement, setLoadingMeasurement] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const howToOrderSteps = useMemo(
    () => [
      {
        step: "1",
        title: t("tailors.step1Title"),
        desc: t("tailors.step1Desc"),
      },
      {
        step: "2",
        title: t("tailors.step2Title"),
        desc: t("tailors.step2Desc"),
      },
      {
        step: "3",
        title: t("tailors.step3Title"),
        desc: t("tailors.step3Desc"),
      },
      {
        step: "4",
        title: t("tailors.step4Title"),
        desc: t("tailors.step4Desc"),
      },
    ],
    [t],
  );

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setInitialLoading(true);

    try {
      const sessionRaw = await AsyncStorage.getItem("userSession");
      const session = sessionRaw ? JSON.parse(sessionRaw) : null;
      setUserData(session);

      const [profilesRes, tailorProfRes, productsRes] = await Promise.all([
        supabase
          .from("profiles")
          .select(PROFILE_COLUMNS)
          .ilike("role", "tailor"),
        supabase.from("tailor_profiles").select(TAILOR_PROFILE_COLUMNS),
        supabase.from("products").select("*"),
      ]);

      if (profilesRes.error) throw profilesRes.error;
      if (tailorProfRes.error) {
        console.warn(
          "Load tailor_profiles warning:",
          tailorProfRes.error.message,
        );
      }
      if (productsRes.error) {
        console.warn("Load products warning:", productsRes.error.message);
      }

      const tailorProfMap = new Map();
      (tailorProfRes.data || []).forEach((tp) => {
        if (tp.id_user) tailorProfMap.set(tp.id_user, tp);
      });

      const productMap = new Map();
      (productsRes.data || []).forEach((rawProd) => {
        const normalized = normalizeProduct(rawProd);
        if (!normalized.tailorUserId) return;
        const list = productMap.get(normalized.tailorUserId) || [];
        list.push(normalized);
        productMap.set(normalized.tailorUserId, list);
      });

      const merged = (profilesRes.data || []).map((prof) => {
        const detail = tailorProfMap.get(prof.id) || null;
        const products = productMap.get(prof.id) || [];
        return {
          id: prof.id,
          ownerName: prof.name || "",
          email: prof.email || "-",
          phoneNumber: prof.phone_number || "",
          avatarUrl: prof.avatar_url || null,
          atelierName: detail?.atelier_name || prof.name || "",
          address: detail?.address || "",
          yearEstablished: detail?.year_established ?? null,
          description: detail?.description || "",
          hasTailorDetail: Boolean(detail),
          products,
        };
      });

      merged.sort((a, b) => {
        if (b.products.length !== a.products.length) {
          return b.products.length - a.products.length;
        }
        return a.atelierName.localeCompare(b.atelierName);
      });

      setTailors(merged);

      setSelectedTailor((prev) => {
        if (!prev) return null;
        return merged.find((tailor) => tailor.id === prev.id) || prev;
      });

      if (session?.id) {
        const { data: measData } = await supabase
          .from("measurements")
          .select(MEASUREMENT_COLUMNS)
          .eq("user_id", session.id)
          .limit(1);

        setCustomerMeasurement(
          Array.isArray(measData) && measData.length > 0 ? measData[0] : null,
        );
      } else {
        setCustomerMeasurement(null);
      }
    } catch (err) {
      Alert.alert(
        tRef.current("tailors.loadErrorTitle"),
        err?.message || tRef.current("tailors.loadErrorDesc"),
      );
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredTailors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tailors;
    return tailors.filter(
      (tailor) =>
        tailor.atelierName.toLowerCase().includes(q) ||
        tailor.ownerName.toLowerCase().includes(q) ||
        tailor.address.toLowerCase().includes(q) ||
        tailor.description.toLowerCase().includes(q) ||
        tailor.products.some((p) => p.name.toLowerCase().includes(q)),
    );
  }, [tailors, searchQuery]);

  const refreshMeasurementForOrder = async (userId) => {
    if (!userId) return;
    setLoadingMeasurement(true);
    try {
      const { data } = await supabase
        .from("measurements")
        .select(MEASUREMENT_COLUMNS)
        .eq("user_id", userId)
        .limit(1);

      setCustomerMeasurement(
        Array.isArray(data) && data.length > 0 ? data[0] : null,
      );
    } catch (_) {
      // Gunakan cache ukuran yang sudah ada
    } finally {
      setLoadingMeasurement(false);
    }
  };

  const handleOpenTailor = (tailor) => {
    setSelectedTailor(tailor);
    setSelectedProduct(null);
    setModalView("detail");
    setModalVisible(true);
  };

  const handleCloseModal = () => {
    if (submittingOrder) return;
    setModalVisible(false);
    setModalView("detail");
    setSelectedProduct(null);
    setOrderNote("");
  };

  const handleStartOrder = (product) => {
    if (!userData?.id) {
      Alert.alert(
        t("tailors.loginRequiredTitle"),
        t("tailors.loginRequiredDesc"),
      );
      return;
    }

    setSelectedProduct(product);
    setOrderNote("");
    setModalView("order");
    refreshMeasurementForOrder(userData.id);
  };

  const handleBackToDetail = () => {
    if (submittingOrder) return;
    setModalView("detail");
    setSelectedProduct(null);
    setOrderNote("");
  };

  const handleSubmitOrder = async () => {
    if (!userData?.id) {
      Alert.alert(
        t("tailors.invalidSessionTitle"),
        t("tailors.invalidSessionDesc"),
      );
      return;
    }
    if (!selectedProduct?.id) {
      Alert.alert(
        t("tailors.invalidProductTitle"),
        t("tailors.invalidProductDesc"),
      );
      return;
    }

    setSubmittingOrder(true);
    try {
      const payload = {
        customer_id: userData.id,
        product_id: selectedProduct.id,
        reference_image_url: null,
        status: INITIAL_ORDER_STATUS,
        total_price: selectedProduct.price,
        note: orderNote.trim() || null,
        order_date: new Date().toISOString(),
        current_step: INITIAL_ORDER_STEP,
      };

      const { error: insertError } = await supabase
        .from("orders")
        .insert(payload);

      if (insertError) throw insertError;

      const productName = selectedProduct.name || t("common.defaultProduct");
      const atelierName =
        selectedTailor?.atelierName || t("common.defaultTailor");

      setOrderNote("");
      setSelectedProduct(null);
      setModalView("detail");

      Alert.alert(
        t("tailors.orderSentTitle"),
        t("tailors.orderSentBody", {
          product: productName,
          atelier: atelierName,
        }),
      );
    } catch (err) {
      Alert.alert(
        t("tailors.orderFailTitle"),
        err?.message || t("tailors.orderFailDesc"),
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCallTailor = async (phoneNumber) => {
    const cleaned = (phoneNumber || "").replace(/[^0-9+]/g, "");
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

  const renderTailorCard = ({ item }) => {
    const productCount = item.products.length;
    const previewProducts = item.products.slice(0, 2);
    const displayAtelier = item.atelierName || t("tailors.defaultAtelier");
    const displayOwner = item.ownerName || t("common.defaultTailor");
    const catalogCountLabel =
      productCount === 1
        ? t("tailors.catalogCountOne")
        : t("tailors.catalogCountOther", { count: productCount });

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.85}
        onPress={() => handleOpenTailor(item)}
      >
        <View style={styles.cardTopRow}>
          {item.avatarUrl ? (
            <Image source={{ uri: item.avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitials}>
                {getInitials(displayAtelier)}
              </Text>
            </View>
          )}

          <View style={styles.cardInfo}>
            <Text style={styles.atelierName} numberOfLines={1}>
              {displayAtelier}
            </Text>
            <Text style={styles.ownerName} numberOfLines={1}>
              {t("tailors.cardOwner", { name: displayOwner })}
            </Text>

            <View style={styles.badgeRow}>
              <View style={styles.badgeSoft}>
                <Ionicons name="pricetags-outline" size={12} color="#642D40" />
                <Text style={styles.badgeSoftText}>{catalogCountLabel}</Text>
              </View>

              {item.yearEstablished != null ? (
                <View style={styles.badgeNeutral}>
                  <Text style={styles.badgeNeutralText}>
                    {t("tailors.sinceYear", { year: item.yearEstablished })}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {item.address ? (
          <View style={styles.addressRow}>
            <Ionicons name="location-outline" size={14} color="#6B7280" />
            <Text style={styles.addressText} numberOfLines={1}>
              {item.address}
            </Text>
          </View>
        ) : null}

        {item.description ? (
          <Text style={styles.cardDesc} numberOfLines={2}>
            {item.description}
          </Text>
        ) : null}

        {previewProducts.length > 0 && (
          <View style={styles.previewStrip}>
            {previewProducts.map((p) => (
              <View key={String(p.id)} style={styles.previewChip}>
                <Text style={styles.previewChipText} numberOfLines={1}>
                  {p.name || t("common.defaultProduct")}
                </Text>
              </View>
            ))}
            {productCount > 2 && (
              <Text style={styles.previewMore}>
                {t("tailors.moreProducts", { count: productCount - 2 })}
              </Text>
            )}
          </View>
        )}

        <View style={styles.cardFooterBtn}>
          <Text style={styles.cardFooterBtnText}>
            {t("tailors.viewDetailBtn")}
          </Text>
          <Ionicons name="chevron-forward" size={16} color="#FFF" />
        </View>
      </TouchableOpacity>
    );
  };

  const filledMeasurementCount = countFilledMeasurements(customerMeasurement);
  const totalMeasurementCount = MEASUREMENT_FIELDS.length;
  const isMeasurementComplete =
    filledMeasurementCount === totalMeasurementCount;

  const selectedAtelierDisplay =
    selectedTailor?.atelierName || t("tailors.defaultAtelier");
  const selectedOwnerDisplay =
    selectedTailor?.ownerName || t("common.defaultTailor");
  const selectedProductCount = selectedTailor?.products.length || 0;
  const selectedItemCountLabel =
    selectedProductCount === 1
      ? t("tailors.itemCountOne")
      : t("tailors.itemCountOther", { count: selectedProductCount });

  if (initialLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#642D40" />
          <Text style={styles.loadingText}>{t("tailors.loadingText")}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />

      <View style={styles.header}>
        <Text style={styles.title}>{t("tailors.title")}</Text>
        <Text style={styles.subtitle}>{t("tailors.subtitle")}</Text>

        {tailors.length > 0 && (
          <View style={styles.searchWrap}>
            <Ionicons
              name="search-outline"
              size={18}
              color="#6B7280"
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              placeholder={t("tailors.searchPlaceholder")}
              placeholderTextColor="#9CA3AF"
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery("")}
                style={styles.clearBtn}
              >
                <Ionicons name="close-circle" size={18} color="#9CA3AF" />
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      <FlatList
        data={filteredTailors}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderTailorCard}
        contentContainerStyle={[
          styles.listContent,
          filteredTailors.length === 0 && styles.listEmptyGrow,
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
            colors={["#642D40"]}
            tintColor="#642D40"
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="storefront-outline" size={56} color="#642D40" />
            <Text style={styles.emptyTitle}>
              {searchQuery.trim()
                ? t("tailors.searchEmptyTitle")
                : t("tailors.emptyTitle")}
            </Text>
            <Text style={styles.emptySubtitle}>
              {searchQuery.trim()
                ? t("tailors.searchEmptySubtitle", { query: searchQuery })
                : t("tailors.emptySubtitle")}
            </Text>
          </View>
        }
      />

      {/* Modal Detail Tailor + Katalog + Form Order */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (modalView === "order") handleBackToDetail();
          else handleCloseModal();
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              {modalView === "order" ? (
                <TouchableOpacity
                  onPress={handleBackToDetail}
                  disabled={submittingOrder}
                  style={styles.headerIconBtn}
                >
                  <Ionicons name="arrow-back" size={22} color="#642D40" />
                </TouchableOpacity>
              ) : (
                <View style={styles.headerIconSpacer} />
              )}

              <Text style={styles.modalTitle} numberOfLines={1}>
                {modalView === "order"
                  ? t("tailors.formOrderTitle")
                  : selectedTailor?.atelierName ||
                    t("tailors.detailModalFallback")}
              </Text>

              <TouchableOpacity
                onPress={handleCloseModal}
                disabled={submittingOrder}
                style={styles.headerIconBtn}
              >
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {/* VIEW 1: DETAIL TAILOR + HOW TO ORDER + KATALOG */}
            {modalView === "detail" && selectedTailor && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.modalScroll}
              >
                <View style={styles.detailCard}>
                  <View style={styles.cardTopRow}>
                    {selectedTailor.avatarUrl ? (
                      <Image
                        source={{ uri: selectedTailor.avatarUrl }}
                        style={styles.detailAvatar}
                      />
                    ) : (
                      <View style={styles.detailAvatarFallback}>
                        <Text style={styles.detailAvatarInitials}>
                          {getInitials(selectedAtelierDisplay)}
                        </Text>
                      </View>
                    )}

                    <View style={styles.cardInfo}>
                      <Text style={styles.detailAtelierName}>
                        {selectedAtelierDisplay}
                      </Text>
                      <Text style={styles.ownerName}>
                        {t("tailors.detailOwner", {
                          name: selectedOwnerDisplay,
                        })}
                      </Text>
                      {selectedTailor.yearEstablished != null ? (
                        <Text style={styles.yearText}>
                          {t("tailors.establishedSince", {
                            year: selectedTailor.yearEstablished,
                          })}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.divider} />

                  <View style={styles.infoRow}>
                    <Ionicons
                      name="location-outline"
                      size={16}
                      color="#642D40"
                      style={styles.infoIcon}
                    />
                    <Text style={styles.infoText}>
                      {selectedTailor.address || t("tailors.addressMissing")}
                    </Text>
                  </View>

                  <View style={styles.infoRow}>
                    <Ionicons
                      name="mail-outline"
                      size={16}
                      color="#642D40"
                      style={styles.infoIcon}
                    />
                    <Text style={styles.infoText}>{selectedTailor.email}</Text>
                  </View>

                  <View style={[styles.infoRow, styles.noMarginBottom]}>
                    <Ionicons
                      name="call-outline"
                      size={16}
                      color="#642D40"
                      style={styles.infoIcon}
                    />
                    <Text style={styles.infoText}>
                      {selectedTailor.phoneNumber || t("tailors.phoneMissing")}
                    </Text>
                  </View>

                  {selectedTailor.description ? (
                    <View style={styles.descBox}>
                      <Text style={styles.descLabel}>
                        {t("tailors.aboutAtelier")}
                      </Text>
                      <Text style={styles.descValue}>
                        {selectedTailor.description}
                      </Text>
                    </View>
                  ) : null}

                  {selectedTailor.phoneNumber ? (
                    <TouchableOpacity
                      style={styles.contactBtn}
                      onPress={() =>
                        handleCallTailor(selectedTailor.phoneNumber)
                      }
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name="call"
                        size={15}
                        color="#642D40"
                        style={styles.btnIcon}
                      />
                      <Text style={styles.contactBtnText}>
                        {t("tailors.callTailorBtn")}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                <View style={styles.howToCard}>
                  <TouchableOpacity
                    style={styles.howToHeader}
                    onPress={() => setShowHowToOrder((prev) => !prev)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.howToHeaderLeft}>
                      <Ionicons
                        name="help-circle-outline"
                        size={19}
                        color="#642D40"
                        style={styles.btnIcon}
                      />
                      <Text style={styles.sectionTitle}>
                        {t("tailors.howToOrderTitle")}
                      </Text>
                    </View>
                    <Ionicons
                      name={showHowToOrder ? "chevron-up" : "chevron-down"}
                      size={18}
                      color="#642D40"
                    />
                  </TouchableOpacity>

                  {showHowToOrder && (
                    <View style={styles.howToStepsWrap}>
                      {howToOrderSteps.map((item, idx) => (
                        <View
                          key={item.step}
                          style={[
                            styles.stepRow,
                            idx === howToOrderSteps.length - 1 &&
                              styles.noMarginBottom,
                          ]}
                        >
                          <View style={styles.stepCircle}>
                            <Text style={styles.stepNumber}>{item.step}</Text>
                          </View>
                          <View style={styles.stepTextWrap}>
                            <Text style={styles.stepTitle}>{item.title}</Text>
                            <Text style={styles.stepDesc}>{item.desc}</Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>

                <View style={styles.catalogHeader}>
                  <Text style={styles.sectionTitle}>
                    {t("tailors.catalogSectionTitle")}
                  </Text>
                  <Text style={styles.catalogCount}>
                    {selectedItemCountLabel}
                  </Text>
                </View>

                {selectedTailor.products.length === 0 ? (
                  <View style={styles.emptyCatalogBox}>
                    <Ionicons name="shirt-outline" size={36} color="#9CA3AF" />
                    <Text style={styles.emptyCatalogTitle}>
                      {t("tailors.emptyCatalogTitle")}
                    </Text>
                    <Text style={styles.emptyCatalogSubtitle}>
                      {t("tailors.emptyCatalogSubtitle")}
                    </Text>
                  </View>
                ) : (
                  selectedTailor.products.map((product) => (
                    <View key={String(product.id)} style={styles.productCard}>
                      <View style={styles.productTopRow}>
                        {product.imageUrl ? (
                          <Image
                            source={{ uri: product.imageUrl }}
                            style={styles.productImage}
                          />
                        ) : (
                          <View style={styles.productImageFallback}>
                            <Ionicons
                              name="shirt-outline"
                              size={28}
                              color="#642D40"
                            />
                          </View>
                        )}

                        <View style={styles.productInfo}>
                          {product.category ? (
                            <Text style={styles.productCategory}>
                              {tc(product.category)}
                            </Text>
                          ) : null}
                          <Text style={styles.productName} numberOfLines={2}>
                            {product.name || t("common.defaultProduct")}
                          </Text>
                          <Text style={styles.productPrice}>
                            {formatRupiah(
                              product.price,
                              t("common.priceByTailor"),
                            )}
                          </Text>
                        </View>
                      </View>

                      {product.description ? (
                        <Text style={styles.productDesc} numberOfLines={3}>
                          {product.description}
                        </Text>
                      ) : null}

                      <TouchableOpacity
                        style={styles.orderButton}
                        onPress={() => handleStartOrder(product)}
                        activeOpacity={0.8}
                      >
                        <Ionicons
                          name="bag-add-outline"
                          size={16}
                          color="#FFF"
                          style={styles.btnIcon}
                        />
                        <Text style={styles.orderButtonText}>
                          {t("tailors.orderBtn")}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </ScrollView>
            )}

            {/* VIEW 2: FORM ORDER */}
            {modalView === "order" && selectedProduct && selectedTailor && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.modalScroll}
              >
                <View style={styles.orderSummaryCard}>
                  <View style={styles.productTopRow}>
                    {selectedProduct.imageUrl ? (
                      <Image
                        source={{ uri: selectedProduct.imageUrl }}
                        style={styles.orderThumb}
                      />
                    ) : (
                      <View style={styles.orderThumbFallback}>
                        <Ionicons
                          name="shirt-outline"
                          size={24}
                          color="#642D40"
                        />
                      </View>
                    )}

                    <View style={styles.productInfo}>
                      <Text style={styles.orderTailorLabel} numberOfLines={1}>
                        {selectedAtelierDisplay}
                      </Text>
                      <Text style={styles.productName} numberOfLines={2}>
                        {selectedProduct.name || t("common.defaultProduct")}
                      </Text>
                      <Text style={styles.productPrice}>
                        {formatRupiah(
                          selectedProduct.price,
                          t("common.priceByTailor"),
                        )}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.approvalInfoBox}>
                  <Ionicons
                    name="time-outline"
                    size={18}
                    color="#B26A00"
                    style={styles.approvalIcon}
                  />
                  <Text style={styles.approvalInfoText}>
                    {t("tailors.approvalInfoBefore")}
                    <Text style={styles.boldText}>
                      {t("tailors.approvalStatusBadge")}
                    </Text>
                    {t("tailors.approvalInfoAfter")}
                  </Text>
                </View>

                <View
                  style={[
                    styles.measurementCheckCard,
                    isMeasurementComplete
                      ? styles.measCardOk
                      : styles.measCardWarn,
                  ]}
                >
                  <View style={styles.measCheckHeader}>
                    <Ionicons
                      name={
                        isMeasurementComplete
                          ? "checkmark-circle-outline"
                          : "alert-circle-outline"
                      }
                      size={18}
                      color={isMeasurementComplete ? "#2E7D32" : "#B26A00"}
                      style={styles.btnIcon}
                    />
                    <Text
                      style={[
                        styles.measCheckTitle,
                        {
                          color: isMeasurementComplete ? "#2E7D32" : "#B26A00",
                        },
                      ]}
                    >
                      {loadingMeasurement
                        ? t("tailors.checkingMeas")
                        : isMeasurementComplete
                          ? t("tailors.measComplete", {
                              total: totalMeasurementCount,
                            })
                          : t("tailors.measPartial", {
                              filled: filledMeasurementCount,
                              total: totalMeasurementCount,
                            })}
                    </Text>
                  </View>
                  <Text style={styles.measCheckDesc}>
                    {isMeasurementComplete
                      ? t("tailors.measDescComplete")
                      : t("tailors.measDescIncomplete")}
                  </Text>
                </View>

                <Text style={styles.label}>{t("tailors.noteLabel")}</Text>
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  placeholder={t("tailors.notePlaceholder")}
                  placeholderTextColor="#9CA3AF"
                  value={orderNote}
                  onChangeText={setOrderNote}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  editable={!submittingOrder}
                />

                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>
                    {t("tailors.totalEstimateLabel")}
                  </Text>
                  <Text style={styles.totalValue}>
                    {formatRupiah(
                      selectedProduct.price,
                      t("common.priceByTailor"),
                    )}
                  </Text>
                </View>

                <View style={styles.formActions}>
                  <TouchableOpacity
                    style={styles.cancelButton}
                    onPress={handleBackToDetail}
                    disabled={submittingOrder}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.cancelText}>
                      {t("tailors.backBtn")}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.submitButton,
                      submittingOrder && styles.buttonDisabled,
                    ]}
                    onPress={handleSubmitOrder}
                    disabled={submittingOrder}
                    activeOpacity={0.8}
                  >
                    {submittingOrder ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <Text style={styles.submitButtonText}>
                        {t("tailors.submitOrderBtn")}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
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
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    color: "#642D40",
    fontSize: 14,
  },
  header: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#642D40",
  },
  subtitle: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 3,
    lineHeight: 18,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 12,
    marginTop: 12,
    paddingHorizontal: 12,
  },
  searchIcon: { marginRight: 8 },
  searchInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 14,
    color: "#1F2937",
  },
  clearBtn: { paddingLeft: 8, paddingVertical: 6 },
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 100,
  },
  listEmptyGrow: {
    flexGrow: 1,
    justifyContent: "center",
  },
  card: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E9F2",
    padding: 16,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: "#642D40",
  },
  avatarFallback: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#F3EBEF",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E9F2",
  },
  avatarInitials: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#642D40",
  },
  cardInfo: {
    flex: 1,
    marginLeft: 12,
  },
  atelierName: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#1F2937",
  },
  ownerName: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    marginTop: 6,
  },
  badgeSoft: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3EBEF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    marginRight: 6,
  },
  badgeSoftText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#642D40",
    marginLeft: 4,
  },
  badgeNeutral: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  badgeNeutralText: {
    fontSize: 11,
    color: "#4B5563",
    fontWeight: "500",
  },
  addressRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },
  addressText: {
    flex: 1,
    fontSize: 12,
    color: "#6B7280",
    marginLeft: 5,
  },
  cardDesc: {
    fontSize: 13,
    color: "#4B5563",
    marginTop: 8,
    lineHeight: 19,
  },
  previewStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    marginTop: 10,
  },
  previewChip: {
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginRight: 6,
    marginBottom: 4,
    maxWidth: 140,
  },
  previewChipText: {
    fontSize: 11,
    color: "#374151",
  },
  previewMore: {
    fontSize: 11,
    color: "#642D40",
    fontWeight: "600",
    marginBottom: 4,
  },
  cardFooterBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#642D40",
    borderRadius: 12,
    paddingVertical: 11,
    marginTop: 12,
  },
  cardFooterBtnText: {
    color: "#FFF",
    fontWeight: "bold",
    fontSize: 13,
    marginRight: 4,
  },
  emptyState: {
    alignItems: "center",
    paddingHorizontal: 28,
    paddingVertical: 40,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#642D40",
    marginTop: 12,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 6,
    textAlign: "center",
    lineHeight: 20,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#F9F6F6",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    height: "92%",
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFF",
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E9F2",
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    justifyContent: "center",
    alignItems: "center",
  },
  headerIconSpacer: {
    width: 36,
  },
  modalTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "bold",
    color: "#642D40",
    paddingHorizontal: 8,
  },
  modalScroll: {
    padding: 16,
    paddingBottom: 38,
  },
  detailCard: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E9F2",
    padding: 16,
    marginBottom: 14,
  },
  detailAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: "#642D40",
  },
  detailAvatarFallback: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#F3EBEF",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E9F2",
  },
  detailAvatarInitials: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#642D40",
  },
  detailAtelierName: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#1F2937",
  },
  yearText: {
    fontSize: 12,
    color: "#642D40",
    fontWeight: "600",
    marginTop: 3,
  },
  divider: {
    height: 1,
    backgroundColor: "#E5E9F2",
    marginVertical: 12,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  infoIcon: {
    marginRight: 8,
    marginTop: 2,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    color: "#374151",
    lineHeight: 19,
  },
  noMarginBottom: {
    marginBottom: 0,
  },
  descBox: {
    backgroundColor: "#F9F6F6",
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  descLabel: {
    fontSize: 11,
    fontWeight: "bold",
    color: "#642D40",
    marginBottom: 4,
  },
  descValue: {
    fontSize: 13,
    color: "#374151",
    lineHeight: 19,
  },
  contactBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F3EBEF",
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 12,
  },
  contactBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#642D40",
  },
  btnIcon: {
    marginRight: 6,
  },
  howToCard: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E9F2",
    padding: 15,
    marginBottom: 16,
  },
  howToHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  howToHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  howToStepsWrap: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  stepCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#642D40",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
    marginTop: 1,
  },
  stepNumber: {
    color: "#FFF",
    fontSize: 12,
    fontWeight: "bold",
  },
  stepTextWrap: {
    flex: 1,
  },
  stepTitle: {
    fontSize: 13,
    fontWeight: "bold",
    color: "#1F2937",
  },
  stepDesc: {
    fontSize: 12,
    color: "#6B7280",
    lineHeight: 17,
    marginTop: 1,
  },
  catalogHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#642D40",
  },
  catalogCount: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6B7280",
  },
  emptyCatalogBox: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E9F2",
    padding: 24,
    alignItems: "center",
  },
  emptyCatalogTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#374151",
    marginTop: 8,
  },
  emptyCatalogSubtitle: {
    fontSize: 12,
    color: "#6B7280",
    textAlign: "center",
    marginTop: 4,
    lineHeight: 18,
  },
  productCard: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E9F2",
    padding: 14,
    marginBottom: 12,
  },
  productTopRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  productImage: {
    width: 78,
    height: 78,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
  },
  productImageFallback: {
    width: 78,
    height: 78,
    borderRadius: 12,
    backgroundColor: "#F3EBEF",
    justifyContent: "center",
    alignItems: "center",
  },
  productInfo: {
    flex: 1,
    marginLeft: 12,
  },
  productCategory: {
    fontSize: 11,
    fontWeight: "600",
    color: "#642D40",
    textTransform: "uppercase",
    marginBottom: 2,
  },
  productName: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#1F2937",
  },
  productPrice: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#642D40",
    marginTop: 4,
  },
  productDesc: {
    fontSize: 12,
    color: "#4B5563",
    lineHeight: 18,
    marginTop: 10,
  },
  orderButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#642D40",
    borderRadius: 10,
    paddingVertical: 11,
    marginTop: 12,
  },
  orderButtonText: {
    color: "#FFF",
    fontWeight: "bold",
    fontSize: 14,
  },
  orderSummaryCard: {
    backgroundColor: "#FFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E9F2",
    padding: 14,
    marginBottom: 12,
  },
  orderThumb: {
    width: 62,
    height: 62,
    borderRadius: 10,
    backgroundColor: "#F3F4F6",
  },
  orderThumbFallback: {
    width: 62,
    height: 62,
    borderRadius: 10,
    backgroundColor: "#F3EBEF",
    justifyContent: "center",
    alignItems: "center",
  },
  orderTailorLabel: {
    fontSize: 12,
    color: "#6B7280",
    marginBottom: 2,
  },
  approvalInfoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFF3E0",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  approvalIcon: {
    marginRight: 8,
    marginTop: 1,
  },
  approvalInfoText: {
    flex: 1,
    fontSize: 12,
    color: "#7C4D00",
    lineHeight: 18,
  },
  boldText: {
    fontWeight: "bold",
  },
  measurementCheckCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 16,
  },
  measCardOk: {
    backgroundColor: "#E8F5E9",
    borderColor: "#C8E6C9",
  },
  measCardWarn: {
    backgroundColor: "#FFF",
    borderColor: "#FFE0B2",
  },
  measCheckHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  measCheckTitle: {
    fontSize: 13,
    fontWeight: "bold",
  },
  measCheckDesc: {
    fontSize: 12,
    color: "#4B5563",
    lineHeight: 17,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: "#1F2937",
    marginBottom: 14,
  },
  multilineInput: {
    minHeight: 92,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 16,
  },
  totalLabel: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "500",
  },
  totalValue: {
    fontSize: 15,
    color: "#642D40",
    fontWeight: "bold",
  },
  formActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  cancelButton: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E9F2",
    backgroundColor: "#FFF",
    marginRight: 10,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  cancelText: {
    color: "#374151",
    fontWeight: "600",
    fontSize: 14,
  },
  submitButton: {
    flex: 1,
    backgroundColor: "#642D40",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: "#FFF",
    fontWeight: "bold",
    fontSize: 14,
  },
});
