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
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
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
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../config/supabase";
import { useLanguage } from "../../context/LanguageContext";

// ============================================================
// SESUAIKAN NAMA ROUTE DENGAN NAVIGATOR KAMU
// ============================================================
const ROUTES = {
  ORDERS: "Orders",
  AI_STYLE: "AIStyle",
  PROFILE: "Profile",
};

const ALL_CATEGORIES_KEY = "__ALL__";

const ORDER_COLUMNS =
  "id, customer_id, product_id, status, total_price, note, tailor_note, order_date, current_step";
const PROFILE_COLUMNS = "id, name, phone_number, avatar_url";
const ATELIER_COLUMNS = "id_user, atelier_name, address";

const MEASUREMENT_KEYS = [
  "chest_size",
  "waist_size",
  "hip_size",
  "shoulder_width",
  "arm_length",
  "body_length",
];
const MEASUREMENT_COLUMNS = ["id", "user_id", ...MEASUREMENT_KEYS].join(", ");
const TOTAL_PROGRESS_STEPS = 10;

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
  const parsed = rawPrice !== null && rawPrice !== "" ? Number(rawPrice) : null;
  return {
    id: raw.id,
    tailorUserId: raw.id_user || null,
    name:
      pickField(raw, ["name", "product_name", "title", "nama_produk"]) || "",
    price:
      parsed !== null && Number.isFinite(parsed) && parsed > 0 ? parsed : null,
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
  if (value === null || value === undefined || value === "") return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return `Rp ${Math.round(num)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
};

const formatPhoneForWA = (rawPhone) => {
  if (!rawPhone) return "";
  let digits = String(rawPhone).replace(/[^0-9]/g, "");
  if (digits.startsWith("0")) {
    digits = "62" + digits.slice(1);
  } else if (digits.startsWith("8")) {
    digits = "62" + digits;
  }
  return digits;
};

const getFirstName = (fullName, fallback) => {
  if (!fullName) return fallback;
  return String(fullName).trim().split(/\s+/)[0] || fallback;
};

const getInitials = (name) => {
  if (!name) return "T";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
};

const getSafeStep = (step) => {
  const num = Number(step);
  if (!Number.isFinite(num) || num < 1) return 1;
  return Math.min(Math.round(num), TOTAL_PROGRESS_STEPS);
};

const countFilledMeasurements = (measurement) => {
  if (!measurement) return 0;
  return MEASUREMENT_KEYS.filter((key) => {
    const val = measurement[key];
    return val !== null && val !== undefined && String(val).trim() !== "";
  }).length;
};

const getStatusMeta = (status, t) => {
  const s = String(status || "").toLowerCase();
  if (s === "pending") {
    return {
      label: t("status.pending"),
      bg: "#FFF3E0",
      color: "#B26A00",
      group: "pending",
    };
  }
  if (s === "waiting_customer") {
    return {
      label: t("status.waiting_customer"),
      bg: "#E3F2FD",
      color: "#1565C0",
      group: "waiting_customer",
    };
  }
  if (["approved", "accepted", "diterima"].includes(s)) {
    return {
      label: t("status.approved"),
      bg: "#E8F5E9",
      color: "#2E7D32",
      group: "active",
    };
  }
  if (["in_progress", "processing", "diproses"].includes(s)) {
    return {
      label: t("status.in_progress"),
      bg: "#E8F5E9",
      color: "#2E7D32",
      group: "active",
    };
  }
  if (["completed", "done", "selesai"].includes(s)) {
    return {
      label: t("status.completed"),
      bg: "#E8F5E9",
      color: "#1B5E20",
      group: "completed",
    };
  }
  if (s === "cancelled" || s === "canceled") {
    return {
      label: t("status.cancelled"),
      bg: "#F3F4F6",
      color: "#6B7280",
      group: "closed",
    };
  }
  if (["rejected", "declined", "ditolak"].includes(s)) {
    return {
      label: t("status.rejected"),
      bg: "#FDECEE",
      color: "#B22031",
      group: "closed",
    };
  }
  return {
    label: status ? String(status) : "-",
    bg: "#F3EBEF",
    color: "#642D40",
    group: "other",
  };
};

export default function CustomerDashboardScreen({ navigation }) {
  const { language, setLanguage, t, tc } = useLanguage();
  const tRef = useRef(t);
  tRef.current = t;

  const [userData, setUserData] = useState(null);
  const [profile, setProfile] = useState(null);
  const [measurement, setMeasurement] = useState(null);
  const [orders, setOrders] = useState([]);
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORIES_KEY);

  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal detail produk & pesan langsung dari katalog
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [orderNote, setOrderNote] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const skipInitialFocusRef = useRef(true);

  const navigateTo = useCallback(
    (routeName) => {
      if (navigation?.navigate && routeName) {
        navigation.navigate(routeName);
      }
    },
    [navigation],
  );

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setInitialLoading(true);

    try {
      const sessionRaw = await AsyncStorage.getItem("userSession");
      if (!sessionRaw) {
        setUserData(null);
        setProfile(null);
        setOrders([]);
        setCatalogProducts([]);
        return;
      }

      const session = JSON.parse(sessionRaw);
      setUserData(session);
      if (!session?.id) return;

      // 1. Ambil profil, ukuran tubuh, pesanan customer, dan katalog secara paralel
      const [profileRes, measRes, ordersRes, catalogRes] = await Promise.all([
        supabase
          .from("profiles")
          .select(PROFILE_COLUMNS)
          .eq("id", session.id)
          .maybeSingle(),
        supabase
          .from("measurements")
          .select(MEASUREMENT_COLUMNS)
          .eq("user_id", session.id)
          .limit(1),
        supabase
          .from("orders")
          .select(ORDER_COLUMNS)
          .eq("customer_id", session.id)
          .order("order_date", { ascending: false }),
        supabase.from("products").select("*").limit(20),
      ]);

      if (!profileRes.error && profileRes.data) {
        setProfile(profileRes.data);
      } else {
        setProfile(null);
      }

      if (!measRes.error) {
        setMeasurement(
          Array.isArray(measRes.data) && measRes.data.length > 0
            ? measRes.data[0]
            : null,
        );
      }

      if (ordersRes.error) throw ordersRes.error;
      const orderRows = ordersRes.data || [];

      if (catalogRes.error) {
        console.warn("Load catalog warning:", catalogRes.error.message);
      }
      const normalizedCatalog = (catalogRes.data || []).map(normalizeProduct);

      // 2. Pastikan seluruh produk dari order ikut termuat dalam productMap
      const productMap = new Map();
      normalizedCatalog.forEach((p) => {
        if (p.id) productMap.set(p.id, p);
      });

      const missingOrderProductIds = Array.from(
        new Set(
          orderRows
            .map((o) => o.product_id)
            .filter((pid) => pid && !productMap.has(pid)),
        ),
      );

      if (missingOrderProductIds.length > 0) {
        const { data: extraProds, error: extraErr } = await supabase
          .from("products")
          .select("*")
          .in("id", missingOrderProductIds);

        if (!extraErr && Array.isArray(extraProds)) {
          extraProds.forEach((raw) => {
            const norm = normalizeProduct(raw);
            if (norm.id) productMap.set(norm.id, norm);
          });
        }
      }

      // 3. Ambil profil & nama atelier tailor untuk katalog dan pesanan
      const tailorIds = Array.from(
        new Set(
          Array.from(productMap.values())
            .map((p) => p.tailorUserId)
            .filter(Boolean),
        ),
      );

      const tailorProfileMap = new Map();
      const atelierMap = new Map();

      if (tailorIds.length > 0) {
        const [tProfRes, atelierRes] = await Promise.all([
          supabase.from("profiles").select(PROFILE_COLUMNS).in("id", tailorIds),
          supabase
            .from("tailor_profiles")
            .select(ATELIER_COLUMNS)
            .in("id_user", tailorIds),
        ]);

        if (!tProfRes.error) {
          (tProfRes.data || []).forEach((p) => tailorProfileMap.set(p.id, p));
        }
        if (!atelierRes.error) {
          (atelierRes.data || []).forEach((a) => atelierMap.set(a.id_user, a));
        }
      }

      const buildTailorInfo = (tailorId) => {
        const prof = tailorId ? tailorProfileMap.get(tailorId) : null;
        const atelier = tailorId ? atelierMap.get(tailorId) : null;
        return {
          id: tailorId,
          atelierName: atelier?.atelier_name || prof?.name || "",
          ownerName: prof?.name || "",
          address: atelier?.address || "",
          phoneNumber: prof?.phone_number || "",
          avatarUrl: prof?.avatar_url || null,
        };
      };

      const mergedOrders = orderRows.map((order) => {
        const product = productMap.get(order.product_id) || null;
        return {
          ...order,
          product,
          tailor: buildTailorInfo(product?.tailorUserId || null),
        };
      });

      const mergedCatalog = normalizedCatalog.map((prod) => ({
        ...prod,
        tailor: buildTailorInfo(prod.tailorUserId),
      }));

      setOrders(mergedOrders);
      setCatalogProducts(mergedCatalog);
    } catch (err) {
      Alert.alert(
        tRef.current("customerDashboard.loadErrorTitle"),
        err?.message || tRef.current("common.networkError"),
      );
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    const unsubscribe = navigation.addListener("focus", () => {
      if (skipInitialFocusRef.current) {
        skipInitialFocusRef.current = false;
        return;
      }
      loadDashboard(true);
    });
    return unsubscribe;
  }, [navigation, loadDashboard]);

  const stats = useMemo(() => {
    const counts = {
      pending: 0,
      waiting_customer: 0,
      active: 0,
      completed: 0,
    };
    orders.forEach((o) => {
      const grp = getStatusMeta(o.status, t).group;
      if (counts[grp] !== undefined) counts[grp] += 1;
    });
    return counts;
  }, [orders, t]);

  // Prioritas kartu status di beranda: Dikerjakan -> Konfirmasi Harga -> Menunggu Tailor
  const featuredOrder = useMemo(() => {
    const active = orders.find(
      (o) => getStatusMeta(o.status, t).group === "active",
    );
    if (active) return active;
    const waiting = orders.find(
      (o) => getStatusMeta(o.status, t).group === "waiting_customer",
    );
    if (waiting) return waiting;
    return (
      orders.find((o) => getStatusMeta(o.status, t).group === "pending") || null
    );
  }, [orders, t]);

  const filledMeasCount = useMemo(
    () => countFilledMeasurements(measurement),
    [measurement],
  );

  // Key internal kategori memakai nilai asli DB; tampilan diterjemahkan lewat tc()
  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(
        catalogProducts
          .map((p) => String(p.category || "").trim())
          .filter(Boolean),
      ),
    ).sort((a, b) => a.localeCompare(b));
    return [ALL_CATEGORIES_KEY, ...unique];
  }, [catalogProducts]);

  const filteredProducts = useMemo(() => {
    if (selectedCategory === ALL_CATEGORIES_KEY) return catalogProducts;
    return catalogProducts.filter(
      (p) =>
        String(p.category || "")
          .trim()
          .toLowerCase() === selectedCategory.toLowerCase(),
    );
  }, [catalogProducts, selectedCategory]);

  // Reset filter jika kategori yang dipilih sudah tidak ada setelah refresh
  useEffect(() => {
    if (
      selectedCategory !== ALL_CATEGORIES_KEY &&
      !categories.some(
        (c) => c.toLowerCase() === selectedCategory.toLowerCase(),
      )
    ) {
      setSelectedCategory(ALL_CATEGORIES_KEY);
    }
  }, [categories, selectedCategory]);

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

  const handleAskTailorWA = async (product) => {
    const rawPhone = product?.tailor?.phoneNumber || "";
    const waNumber = formatPhoneForWA(rawPhone);
    if (!waNumber) {
      Alert.alert(
        t("common.phoneNotAvailableTitle"),
        t("common.phoneNotAvailableDesc"),
      );
      return;
    }

    const message = t("customerDashboard.waMessage", {
      atelier: product?.tailor?.atelierName || t("common.defaultTailor"),
      product: product?.name || t("common.defaultProduct"),
    });

    try {
      await Linking.openURL(
        `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`,
      );
    } catch (_) {
      Alert.alert(
        t("common.waOpenErrorTitle"),
        t("common.waOpenErrorDesc", { phone: rawPhone }),
      );
    }
  };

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
      Alert.alert(
        t("common.sessionMissing"),
        t("customerDashboard.loginAgainOrder"),
      );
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
        selectedProduct.tailor?.atelierName || t("common.defaultTailor");

      setModalVisible(false);
      setSelectedProduct(null);
      setOrderNote("");
      loadDashboard(true);

      Alert.alert(
        t("customerDashboard.orderSentTitle"),
        t("customerDashboard.orderSentBody", {
          product: productName,
          atelier: atelierName,
        }),
        [
          { text: t("customerDashboard.stayHere"), style: "cancel" },
          {
            text: t("customerDashboard.viewOrders"),
            onPress: () => navigateTo(ROUTES.ORDERS),
          },
        ],
      );
    } catch (err) {
      Alert.alert(
        t("customerDashboard.orderFailTitle"),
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
      t("customerDashboard.confirmOrderTitle"),
      t("customerDashboard.confirmOrderBody", {
        product: selectedProduct.name || t("common.defaultProduct"),
        atelier:
          selectedProduct.tailor?.atelierName || t("common.defaultTailor"),
        price: formatRupiah(selectedProduct.price, t("common.priceByTailor")),
      }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("customerDashboard.confirmOrderYes"),
          onPress: executeCreateOrder,
        },
      ],
    );
  };

  if (initialLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#642D40" />
          <Text style={styles.loadingText}>
            {t("customerDashboard.loadingText")}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!userData) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
        <View style={styles.centered}>
          <Ionicons name="person-circle-outline" size={64} color="#642D40" />
          <Text style={styles.emptyTitle}>{t("common.sessionMissing")}</Text>
          <Text style={styles.emptySubtitle}>
            {t("common.sessionMissingDesc")}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const displayName = profile?.name || userData?.name || "";
  const featuredMeta = featuredOrder
    ? getStatusMeta(featuredOrder.status, t)
    : null;
  const featuredStep = featuredOrder
    ? getSafeStep(featuredOrder.current_step)
    : 1;
  const featuredProgressPct = Math.round(
    (featuredStep / TOTAL_PROGRESS_STEPS) * 100,
  );
  const waitingBannerTitle =
    stats.waiting_customer === 1
      ? t("customerDashboard.waitingBannerTitleOne")
      : t("customerDashboard.waitingBannerTitleOther", {
          count: stats.waiting_customer,
        });
  const modelCountLabel =
    filteredProducts.length === 1
      ? t("customerDashboard.modelCountOne")
      : t("customerDashboard.modelCountOther", {
          count: filteredProducts.length,
        });

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadDashboard(true)}
            colors={["#642D40"]}
            tintColor="#642D40"
          />
        }
      >
        {/* Header Sapaan + Tombol Ganti Bahasa (ID | EN) */}
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.greeting} numberOfLines={1}>
              {t("customerDashboard.greeting", {
                name: getFirstName(displayName, t("common.you")),
              })}
            </Text>
            <Text style={styles.subtitle}>
              {t("customerDashboard.subtitle")}
            </Text>
          </View>

          <View style={styles.langToggle}>
            <TouchableOpacity
              style={[
                styles.langOption,
                language === "id" && styles.langOptionActive,
              ]}
              onPress={() => setLanguage("id")}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.langText,
                  language === "id" && styles.langTextActive,
                ]}
              >
                ID
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.langOption,
                language === "en" && styles.langOptionActive,
              ]}
              onPress={() => setLanguage("en")}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.langText,
                  language === "en" && styles.langTextActive,
                ]}
              >
                EN
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Banner Prioritas (Konfirmasi Harga / Pengingat Ukuran Tubuh) */}
        {stats.waiting_customer > 0 ? (
          <TouchableOpacity
            style={styles.alertBannerBlue}
            onPress={() => navigateTo(ROUTES.ORDERS)}
            activeOpacity={0.82}
          >
            <View style={styles.alertIconBlue}>
              <Ionicons name="pricetag-outline" size={18} color="#1565C0" />
            </View>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={styles.alertTitleBlue}>{waitingBannerTitle}</Text>
              <Text style={styles.alertDescBlue}>
                {t("customerDashboard.waitingBannerDesc")}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#1565C0" />
          </TouchableOpacity>
        ) : filledMeasCount < MEASUREMENT_KEYS.length ? (
          <TouchableOpacity
            style={styles.alertBannerWarm}
            onPress={() => navigateTo(ROUTES.PROFILE)}
            activeOpacity={0.82}
          >
            <View style={styles.alertIconWarm}>
              <Ionicons name="resize-outline" size={18} color="#B26A00" />
            </View>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={styles.alertTitleWarm}>
                {t("customerDashboard.measBannerTitle", {
                  filled: filledMeasCount,
                  total: MEASUREMENT_KEYS.length,
                })}
              </Text>
              <Text style={styles.alertDescWarm}>
                {t("customerDashboard.measBannerDesc")}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#B26A00" />
          </TouchableOpacity>
        ) : null}

        {/* Hero Card: Mix & Match AI */}
        <TouchableOpacity
          style={styles.aiHeroCard}
          onPress={() => navigateTo(ROUTES.AI_STYLE)}
          activeOpacity={0.88}
        >
          <View style={styles.aiHeroTop}>
            <View style={styles.aiBadge}>
              <Text style={styles.aiBadgeText}>
                {t("customerDashboard.aiBadge")}
              </Text>
            </View>

            <View style={styles.aiHeroIconCircle}>
              <Ionicons name="camera-outline" size={20} color="#FFF" />
            </View>
          </View>

          <Text style={styles.aiHeroTitle}>
            {t("customerDashboard.aiHeroTitle")}
          </Text>
          <Text style={styles.aiHeroDesc}>
            {t("customerDashboard.aiHeroDesc")}
          </Text>

          <View style={styles.aiHeroCta}>
            <Text style={styles.aiHeroCtaText}>
              {t("customerDashboard.aiHeroCta")}
            </Text>
            <Ionicons
              name="arrow-forward"
              size={15}
              color="#642D40"
              style={{ marginLeft: 6 }}
            />
          </View>
        </TouchableOpacity>

        {/* Ringkasan Status Pesanan */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {t("customerDashboard.orderSummaryTitle")}
          </Text>
          <TouchableOpacity onPress={() => navigateTo(ROUTES.ORDERS)}>
            <Text style={styles.sectionLink}>
              {t("customerDashboard.seeAll")}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.statsCard}>
          <TouchableOpacity
            style={styles.statCell}
            onPress={() => navigateTo(ROUTES.ORDERS)}
            activeOpacity={0.7}
          >
            <Text style={styles.statValue}>{stats.pending}</Text>
            <Text style={styles.statLabel}>
              {t("customerDashboard.statPending")}
            </Text>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          <TouchableOpacity
            style={styles.statCell}
            onPress={() => navigateTo(ROUTES.ORDERS)}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.statValue,
                stats.waiting_customer > 0 && { color: "#1565C0" },
              ]}
            >
              {stats.waiting_customer}
            </Text>
            <Text style={styles.statLabel}>
              {t("customerDashboard.statConfirm")}
            </Text>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          <TouchableOpacity
            style={styles.statCell}
            onPress={() => navigateTo(ROUTES.ORDERS)}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.statValue,
                stats.active > 0 && { color: "#2E7D32" },
              ]}
            >
              {stats.active}
            </Text>
            <Text style={styles.statLabel}>
              {t("customerDashboard.statActive")}
            </Text>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          <TouchableOpacity
            style={styles.statCell}
            onPress={() => navigateTo(ROUTES.ORDERS)}
            activeOpacity={0.7}
          >
            <Text style={styles.statValue}>{stats.completed}</Text>
            <Text style={styles.statLabel}>
              {t("customerDashboard.statCompleted")}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Pesanan Terkini */}
        {featuredOrder && (
          <TouchableOpacity
            style={styles.featuredOrderCard}
            onPress={() => navigateTo(ROUTES.ORDERS)}
            activeOpacity={0.82}
          >
            <View style={styles.featuredOrderTop}>
              <Text style={styles.featuredOrderEyebrow}>
                {t("customerDashboard.featuredOrderTitle")}
              </Text>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: featuredMeta.bg },
                ]}
              >
                <Text
                  style={[styles.statusText, { color: featuredMeta.color }]}
                >
                  {featuredMeta.label}
                </Text>
              </View>
            </View>

            <View style={styles.featuredOrderBody}>
              {featuredOrder.product?.imageUrl ? (
                <Image
                  source={{ uri: featuredOrder.product.imageUrl }}
                  style={styles.featuredThumb}
                />
              ) : (
                <View style={styles.featuredThumbFallback}>
                  <Ionicons name="shirt-outline" size={24} color="#642D40" />
                </View>
              )}

              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.featuredAtelier} numberOfLines={1}>
                  {featuredOrder.tailor?.atelierName ||
                    t("common.defaultTailor")}
                </Text>
                <Text style={styles.featuredProductName} numberOfLines={1}>
                  {featuredOrder.product?.name || t("common.defaultProduct")}
                </Text>
                <Text style={styles.featuredPrice}>
                  {formatRupiah(
                    featuredOrder.total_price,
                    t("customerDashboard.waitingTailorPrice"),
                  )}
                </Text>
              </View>
            </View>

            {featuredMeta.group === "active" && (
              <View style={styles.progressWrap}>
                <View style={styles.progressHeader}>
                  <Text style={styles.progressStepName}>
                    {t(`steps.${featuredStep}`)}
                  </Text>
                  <Text style={styles.progressCounter}>
                    {featuredStep}/{TOTAL_PROGRESS_STEPS}
                  </Text>
                </View>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${featuredProgressPct}%` },
                    ]}
                  />
                </View>
              </View>
            )}
          </TouchableOpacity>
        )}

        {/* Katalog Produk Tailor */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {t("customerDashboard.catalogTitle")}
          </Text>
          <Text style={styles.sectionMeta}>{modelCountLabel}</Text>
        </View>

        {categories.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryRow}
          >
            {categories.map((cat) => {
              const active =
                cat.toLowerCase() === selectedCategory.toLowerCase();
              const label =
                cat === ALL_CATEGORIES_KEY ? t("common.all") : tc(cat);
              return (
                <TouchableOpacity
                  key={cat}
                  style={[
                    styles.categoryChip,
                    active && styles.categoryChipActive,
                  ]}
                  onPress={() => setSelectedCategory(cat)}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.categoryChipText,
                      active && styles.categoryChipTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {filteredProducts.length === 0 ? (
          <View style={styles.emptyCatalogCard}>
            <Ionicons name="shirt-outline" size={38} color="#9CA3AF" />
            <Text style={styles.emptyCatalogTitle}>
              {t("customerDashboard.emptyCatalogTitle")}
            </Text>
            <Text style={styles.emptyCatalogSubtitle}>
              {t("customerDashboard.emptyCatalogSubtitle")}
            </Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catalogRow}
          >
            {filteredProducts.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.catalogCard}
                onPress={() => handleOpenProductModal(item)}
                activeOpacity={0.85}
              >
                {item.imageUrl ? (
                  <Image
                    source={{ uri: item.imageUrl }}
                    style={styles.catalogImg}
                  />
                ) : (
                  <View style={styles.catalogImgFallback}>
                    <Ionicons name="shirt-outline" size={32} color="#642D40" />
                  </View>
                )}

                <View style={styles.catalogBody}>
                  {item.category ? (
                    <Text style={styles.catalogCat} numberOfLines={1}>
                      {tc(item.category)}
                    </Text>
                  ) : null}
                  <Text style={styles.catalogName} numberOfLines={1}>
                    {item.name || t("common.defaultProduct")}
                  </Text>
                  <Text style={styles.catalogPrice}>
                    {formatRupiah(item.price, t("common.askPrice"))}
                  </Text>
                  <View style={styles.catalogTailorRow}>
                    <Ionicons
                      name="storefront-outline"
                      size={12}
                      color="#8B7F83"
                      style={{ marginRight: 4 }}
                    />
                    <Text style={styles.catalogTailorText} numberOfLines={1}>
                      {item.tailor?.atelierName || t("common.defaultTailor")}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </ScrollView>

      {/* Modal Detail Produk & Buat Pesanan Langsung */}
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
              <Text style={styles.modalTitle}>
                {t("customerDashboard.modalTitle")}
              </Text>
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
                  {selectedProduct.imageUrl ? (
                    <Image
                      source={{ uri: selectedProduct.imageUrl }}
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
                </View>

                <View style={styles.modalInfoCard}>
                  {selectedProduct.category ? (
                    <Text style={styles.modalCategory}>
                      {tc(selectedProduct.category)}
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
                    {selectedProduct.tailor?.avatarUrl ? (
                      <Image
                        source={{ uri: selectedProduct.tailor.avatarUrl }}
                        style={styles.tailorAvatar}
                      />
                    ) : (
                      <View style={styles.tailorAvatarFallback}>
                        <Text style={styles.tailorInitials}>
                          {getInitials(
                            selectedProduct.tailor?.atelierName ||
                              selectedProduct.tailor?.ownerName,
                          )}
                        </Text>
                      </View>
                    )}

                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.tailorAtelierName}>
                        {selectedProduct.tailor?.atelierName ||
                          t("common.defaultTailor")}
                      </Text>
                      {selectedProduct.tailor?.ownerName ? (
                        <Text style={styles.tailorOwnerName}>
                          {t("customerDashboard.tailorRole", {
                            name: selectedProduct.tailor.ownerName,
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

                  {selectedProduct.tailor?.phoneNumber ? (
                    <View style={styles.contactBtnRow}>
                      <TouchableOpacity
                        style={styles.callBtn}
                        onPress={() =>
                          handleCallTailor(selectedProduct.tailor.phoneNumber)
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
                          {t("customerDashboard.callBtn")}
                        </Text>
                      </TouchableOpacity>

                      <View style={{ width: 10 }} />

                      <TouchableOpacity
                        style={styles.waBtn}
                        onPress={() => handleAskTailorWA(selectedProduct)}
                        activeOpacity={0.75}
                      >
                        <Ionicons
                          name="logo-whatsapp"
                          size={15}
                          color="#1B7A3E"
                          style={styles.inlineIcon}
                        />
                        <Text style={styles.waBtnText}>
                          {t("customerDashboard.waBtn")}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>

                {/* Catatan Pesanan */}
                <View style={styles.noteSection}>
                  <Text style={styles.noteLabel}>
                    {t("customerDashboard.noteLabel")}
                  </Text>
                  <TextInput
                    style={styles.noteInput}
                    placeholder={t("customerDashboard.notePlaceholder")}
                    placeholderTextColor="#9CA3AF"
                    value={orderNote}
                    onChangeText={setOrderNote}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    editable={!submittingOrder}
                  />
                  <Text style={styles.noteHelpText}>
                    {t("customerDashboard.noteHelpText")}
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
                        {t("customerDashboard.orderBtn")}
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
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#642D40",
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#7A6F73",
    marginTop: 6,
    textAlign: "center",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 112,
  },

  // --- HEADER & LANGUAGE TOGGLE ---
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 18,
  },
  headerTextWrap: {
    flex: 1,
    paddingRight: 12,
  },
  greeting: {
    fontSize: 24,
    fontWeight: "700",
    color: "#642D40",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: "#7A6F73",
    marginTop: 3,
  },
  langToggle: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 18,
    padding: 3,
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  langOption: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 14,
    minWidth: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  langOptionActive: {
    backgroundColor: "#642D40",
  },
  langText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#7A6F73",
  },
  langTextActive: {
    color: "#FFFFFF",
  },

  // --- BANNER PRIORITAS ---
  alertBannerBlue: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0F7FF",
    borderWidth: 1,
    borderColor: "#BBDEFB",
    borderRadius: 16,
    padding: 13,
    marginBottom: 16,
  },
  alertIconBlue: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#DCEEFF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },
  alertTitleBlue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1565C0",
  },
  alertDescBlue: {
    fontSize: 11.5,
    color: "#1E3A5F",
    marginTop: 2,
  },
  alertBannerWarm: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF8EE",
    borderWidth: 1,
    borderColor: "#FFE0B2",
    borderRadius: 16,
    padding: 13,
    marginBottom: 16,
  },
  alertIconWarm: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFEDD5",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },
  alertTitleWarm: {
    fontSize: 13,
    fontWeight: "700",
    color: "#B26A00",
  },
  alertDescWarm: {
    fontSize: 11.5,
    color: "#7C4D00",
    marginTop: 2,
  },

  // --- HERO CARD AI ---
  aiHeroCard: {
    backgroundColor: "#642D40",
    borderRadius: 22,
    padding: 20,
    marginBottom: 22,
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
  aiHeroTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9F6F6",
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  aiBadgeText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#642D40",
  },
  aiHeroIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  aiHeroTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  aiHeroDesc: {
    fontSize: 12.5,
    color: "rgba(255,255,255,0.85)",
    marginTop: 5,
    lineHeight: 18,
  },
  aiHeroCta: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 16,
  },
  aiHeroCtaText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#642D40",
  },

  // --- SECTION HEADER ---
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16.5,
    fontWeight: "700",
    color: "#642D40",
  },
  sectionLink: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#8B4C62",
  },
  sectionMeta: {
    fontSize: 12,
    color: "#8B7F83",
  },

  // --- RINGKASAN STATUS ---
  statsCard: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    paddingVertical: 16,
    marginBottom: 16,
  },
  statCell: {
    flex: 1,
    alignItems: "center",
  },
  statValue: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1F2937",
  },
  statLabel: {
    fontSize: 11,
    color: "#7A6F73",
    marginTop: 3,
    fontWeight: "500",
  },
  statDivider: {
    width: 1,
    backgroundColor: "#EFE8EB",
    marginVertical: 4,
  },

  // --- PESANAN TERKINI ---
  featuredOrderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 15,
    marginBottom: 22,
  },
  featuredOrderTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  featuredOrderEyebrow: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#8B7F83",
    textTransform: "uppercase",
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "700",
  },
  featuredOrderBody: {
    flexDirection: "row",
    alignItems: "center",
  },
  featuredThumb: {
    width: 54,
    height: 54,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
  },
  featuredThumbFallback: {
    width: 54,
    height: 54,
    borderRadius: 12,
    backgroundColor: "#F4ECEF",
    alignItems: "center",
    justifyContent: "center",
  },
  featuredAtelier: {
    fontSize: 11.5,
    color: "#7A6F73",
  },
  featuredProductName: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#1F2937",
    marginTop: 1,
  },
  featuredPrice: {
    fontSize: 13,
    fontWeight: "700",
    color: "#642D40",
    marginTop: 3,
  },
  progressWrap: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3ECEF",
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  progressStepName: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2E7D32",
  },
  progressCounter: {
    fontSize: 11,
    fontWeight: "600",
    color: "#7A6F73",
  },
  progressTrack: {
    height: 6,
    backgroundColor: "#E8F5E9",
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#2E7D32",
    borderRadius: 3,
  },

  // --- KATALOG & KATEGORI ---
  categoryRow: {
    paddingBottom: 12,
  },
  categoryChip: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginRight: 8,
  },
  categoryChipActive: {
    backgroundColor: "#642D40",
    borderColor: "#642D40",
  },
  categoryChipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#5C5256",
  },
  categoryChipTextActive: {
    color: "#FFFFFF",
  },
  catalogRow: {
    paddingBottom: 6,
  },
  catalogCard: {
    width: 168,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    overflow: "hidden",
    marginRight: 12,
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  catalogImg: {
    width: "100%",
    height: 152,
    backgroundColor: "#F3F4F6",
  },
  catalogImgFallback: {
    width: "100%",
    height: 152,
    backgroundColor: "#F4ECEF",
    alignItems: "center",
    justifyContent: "center",
  },
  catalogBody: {
    padding: 12,
  },
  catalogCat: {
    fontSize: 10,
    fontWeight: "700",
    color: "#642D40",
    textTransform: "uppercase",
    marginBottom: 2,
  },
  catalogName: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#1F2937",
  },
  catalogPrice: {
    fontSize: 13,
    fontWeight: "700",
    color: "#642D40",
    marginTop: 4,
  },
  catalogTailorRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
  },
  catalogTailorText: {
    fontSize: 11,
    color: "#7A6F73",
    flex: 1,
  },
  emptyCatalogCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 28,
    alignItems: "center",
  },
  emptyCatalogTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#642D40",
    marginTop: 10,
  },
  emptyCatalogSubtitle: {
    fontSize: 12,
    color: "#8B7F83",
    marginTop: 4,
    textAlign: "center",
  },

  // --- MODAL DETAIL PRODUK ---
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
  contactBtnRow: {
    flexDirection: "row",
    marginTop: 12,
  },
  callBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F4ECEF",
    borderRadius: 11,
    paddingVertical: 10,
  },
  callBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#642D40",
  },
  waBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EBF7EF",
    borderWidth: 1,
    borderColor: "#B7E1C4",
    borderRadius: 11,
    paddingVertical: 10,
  },
  waBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1B7A3E",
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
  inlineIcon: {
    marginRight: 6,
  },
  btnDisabled: {
    opacity: 0.55,
  },
});
