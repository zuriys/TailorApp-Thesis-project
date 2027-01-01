import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Platform,
  StatusBar,
  Image,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../config/supabase";
import { useLanguage } from "../../context/LanguageContext";
import { useRealtimeRefresh } from "../../context/RealtimeContext";

const TOTAL_PROGRESS_STEPS = 10;

const ACTIVE_STATUSES = [
  "approved",
  "accepted",
  "diterima",
  "in_progress",
  "processing",
  "diproses",
];

const COMPLETED_STATUSES = ["completed", "done", "selesai"];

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

const getFirstName = (fullName, fallback) => {
  if (!fullName) return fallback;
  return String(fullName).trim().split(/\s+/)[0] || fallback;
};

const formatRupiah = (value, fallback) => {
  if (value === null || value === undefined || value === "") return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return `Rp ${Math.round(num)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
};

export default function DashboardScreen({ navigation }) {
  const { language, setLanguage, t } = useLanguage();

  const [userData, setUserData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [stats, setStats] = useState({
    pending: 0,
    waiting_customer: 0,
    active: 0,
    completed: 0,
  });
  const [productCount, setProductCount] = useState(0);

  const skipInitialFocusRef = useRef(true);

  const fetchDashboardData = useCallback(
    async (tailorId, isRefresh = false, silent = false) => {
      if (!silent) {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);

        try {
          // 1. Ambil produk milik tailor (FK kolom asli: id_user)
          const { data: myProducts, error: productsError } = await supabase
            .from("products")
            .select("*")
            .eq("id_user", tailorId);

          if (productsError) {
            console.log("Error products:", productsError);
            setProductCount(0);
            setOrders([]);
            setStats({
              pending: 0,
              waiting_customer: 0,
              active: 0,
              completed: 0,
            });
            return;
          }

          const productList = myProducts || [];
          setProductCount(productList.length);

          const productMap = new Map();
          const productIds = [];
          productList.forEach((p) => {
            if (!p.id) return;
            productIds.push(p.id);
            productMap.set(p.id, {
              name: pickField(p, [
                "name",
                "product_name",
                "title",
                "nama_produk",
              ]),
              imageUrl: pickField(p, [
                "image_url",
                "photo_url",
                "image",
                "thumbnail_url",
                "foto_url",
              ]),
            });
          });

          if (productIds.length === 0) {
            setOrders([]);
            setStats({
              pending: 0,
              waiting_customer: 0,
              active: 0,
              completed: 0,
            });
            return;
          }

          // 2. Ambil hanya pesanan untuk produk milik tailor ini
          const { data: orderData, error: orderError } = await supabase
            .from("orders")
            .select(
              "id, customer_id, product_id, status, total_price, note, order_date, current_step",
            )
            .in("product_id", productIds)
            .order("order_date", { ascending: false });

          if (orderError) {
            console.log("Error orders:", orderError);
            return;
          }

          const allOrders = orderData || [];

          // 3. Kelompokkan status agar selaras dengan OrderApprovalScreen.js
          const pendingOrders = allOrders.filter(
            (o) => String(o.status || "").toLowerCase() === "pending",
          );
          const waitingCustomerOrders = allOrders.filter(
            (o) => String(o.status || "").toLowerCase() === "waiting_customer",
          );
          const completedOrders = allOrders.filter((o) =>
            COMPLETED_STATUSES.includes(String(o.status || "").toLowerCase()),
          );
          const activeOrders = allOrders
            .filter((o) =>
              ACTIVE_STATUSES.includes(String(o.status || "").toLowerCase()),
            )
            .map((o) => {
              const prod = productMap.get(o.product_id);
              return {
                ...o,
                productName: prod?.name || null,
                productImageUrl: prod?.imageUrl || null,
              };
            });

          setStats({
            pending: pendingOrders.length,
            waiting_customer: waitingCustomerOrders.length,
            active: activeOrders.length,
            completed: completedOrders.length,
          });
          setOrders(activeOrders);
        } catch (err) {
          console.log("Gagal fetch dashboard:", err);
        } finally {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [],
  );

  const loadUserDataAndOrders = useCallback(
    async (isRefresh = false) => {
      try {
        const sessionString = await AsyncStorage.getItem("userSession");
        if (sessionString) {
          const parsedData = JSON.parse(sessionString);
          setUserData(parsedData);
          if (parsedData?.id) {
            await fetchDashboardData(parsedData.id, isRefresh);
            return;
          }
        }
        setLoading(false);
        setRefreshing(false);
      } catch (error) {
        console.log("Gagal memuat data:", error);
        setLoading(false);
        setRefreshing(false);
      }
    },
    [fetchDashboardData],
  );

  useEffect(() => {
    loadUserDataAndOrders(false);
  }, [loadUserDataAndOrders]);

  // Auto-refresh saat kembali dari menu Orders / UploadProductScreen
  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    const unsubscribe = navigation.addListener("focus", () => {
      if (skipInitialFocusRef.current) {
        skipInitialFocusRef.current = false;
        return;
      }
      loadUserDataAndOrders(true);
    });
    return unsubscribe;
  }, [navigation, loadUserDataAndOrders]);

  const navigateToOrders = (initialTab) => {
    if (navigation?.navigate) {
      navigation.navigate("Orders", { initialTab });
    }
  };

  const handleNextStep = async (orderId, currentStep) => {
    if (updatingOrderId) return;

    const safeCurrent = Math.min(
      Math.max(Number(currentStep) || 1, 1),
      TOTAL_PROGRESS_STEPS,
    );
    const nextStep = safeCurrent + 1;

    if (nextStep > TOTAL_PROGRESS_STEPS) {
      Alert.alert(
        t("tailorDashboard.infoTitle"),
        t("tailorDashboard.alreadyCompleted"),
      );
      return;
    }

    const nextStatus =
      nextStep >= TOTAL_PROGRESS_STEPS ? "completed" : "in_progress";

    setUpdatingOrderId(orderId);
    try {
      const { error } = await supabase
        .from("orders")
        .update({
          current_step: nextStep,
          status: nextStatus,
        })
        .eq("id", orderId);

      if (error) {
        Alert.alert(t("tailorDashboard.updateFailTitle"), error.message);
        return;
      }

      if (nextStep >= TOTAL_PROGRESS_STEPS) {
        Alert.alert(
          t("tailorDashboard.completedTitle"),
          t("tailorDashboard.completedDesc"),
        );
      }

      if (userData?.id) {
        await fetchDashboardData(userData.id, true);
      }
    } catch (err) {
      Alert.alert(
        t("tailorDashboard.errorTitle"),
        err?.message || t("tailorDashboard.updateErrorDesc"),
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleShowDetail = (item, stepName) => {
    const lines = [
      t("tailorDashboard.detailOrderId", {
        id: String(item.id || "")
          .slice(0, 8)
          .toUpperCase(),
      }),
      t("tailorDashboard.detailProduct", {
        product: item.productName || t("tailorDashboard.bespokeOrder"),
      }),
      t("tailorDashboard.detailStep", { step: stepName }),
      t("tailorDashboard.detailPrice", {
        price: formatRupiah(item.total_price, t("tailorDashboard.noPrice")),
      }),
      t("tailorDashboard.detailNote", { note: item.note || "-" }),
    ];
    Alert.alert(t("tailorDashboard.detailTitle"), lines.join("\n"));
  };

  const pendingBannerTitle =
    stats.pending === 1
      ? t("tailorDashboard.newInquiriesOne")
      : t("tailorDashboard.newInquiriesOther", { count: stats.pending });

  const waitingBannerTitle =
    stats.waiting_customer === 1
      ? t("tailorDashboard.waitingBannerOne")
      : t("tailorDashboard.waitingBannerOther", {
          count: stats.waiting_customer,
        });

  const queueCountLabel =
    orders.length === 1
      ? t("tailorDashboard.queueCountOne")
      : t("tailorDashboard.queueCountOther", { count: orders.length });

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadUserDataAndOrders(true)}
            colors={["#642D40"]}
            tintColor="#642D40"
          />
        }
      >
        {/* Header Sapaan + Status Aktif + Tombol Ganti Bahasa (ID | EN) */}
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.greeting} numberOfLines={1}>
              {t("tailorDashboard.greeting", {
                name: getFirstName(
                  userData?.name,
                  t("tailorDashboard.defaultName"),
                ),
              })}
            </Text>
            <View style={styles.subtitleRow}>
              <View style={styles.activeBadge}>
                <View style={styles.greenDot} />
                <Text style={styles.activeText}>
                  {t("tailorDashboard.active")}
                </Text>
              </View>
              <Text style={styles.subtitle} numberOfLines={1}>
                {t("tailorDashboard.dashboard")}
              </Text>
            </View>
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

        {/* Banner Prioritas (Pending Approval / Konfirmasi Customer) */}
        {stats.pending > 0 ? (
          <TouchableOpacity
            style={styles.alertBannerWarm}
            onPress={() => navigateToOrders("pending")}
            activeOpacity={0.82}
          >
            <View style={styles.alertIconWarm}>
              <Ionicons name="time-outline" size={18} color="#B26A00" />
            </View>
            <View style={styles.alertTextWrap}>
              <Text style={styles.alertTitleWarm}>{pendingBannerTitle}</Text>
              <Text style={styles.alertDescWarm}>
                {t("tailorDashboard.newInquiriesSub")}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#B26A00" />
          </TouchableOpacity>
        ) : stats.waiting_customer > 0 ? (
          <TouchableOpacity
            style={styles.alertBannerBlue}
            onPress={() => navigateToOrders("waiting_customer")}
            activeOpacity={0.82}
          >
            <View style={styles.alertIconBlue}>
              <Ionicons name="pricetag-outline" size={18} color="#1565C0" />
            </View>
            <View style={styles.alertTextWrap}>
              <Text style={styles.alertTitleBlue}>{waitingBannerTitle}</Text>
              <Text style={styles.alertDescBlue}>
                {t("tailorDashboard.waitingBannerSub")}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#1565C0" />
          </TouchableOpacity>
        ) : null}

        {/* Hero Card: Upload Katalog Produk (selaras dengan Hero Card AI customer) */}
        <TouchableOpacity
          style={styles.heroCard}
          onPress={() =>
            navigation.navigate("UploadProductScreen", { user: userData })
          }
          activeOpacity={0.88}
        >
          <View style={styles.heroTop}>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeText}>
                {t("tailorDashboard.heroBadge", { count: productCount })}
              </Text>
            </View>

            <View style={styles.heroIconCircle}>
              <Ionicons name="cloud-upload-outline" size={20} color="#FFF" />
            </View>
          </View>

          <Text style={styles.heroTitle}>{t("tailorDashboard.heroTitle")}</Text>
          <Text style={styles.heroDesc}>{t("tailorDashboard.heroDesc")}</Text>

          <View style={styles.heroCta}>
            <Text style={styles.heroCtaText}>
              {t("tailorDashboard.heroCta")}
            </Text>
            <Ionicons
              name="arrow-forward"
              size={15}
              color="#642D40"
              style={{ marginLeft: 6 }}
            />
          </View>
        </TouchableOpacity>

        {/* Ringkasan Status Pesanan (4 Kolom, selaras dengan statsCard customer) */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {t("tailorDashboard.overviewTitle")}
          </Text>
          <TouchableOpacity onPress={() => navigateToOrders("all")}>
            <Text style={styles.sectionLink}>
              {t("tailorDashboard.seeAll")}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.statsCard}>
          <TouchableOpacity
            style={styles.statCell}
            onPress={() => navigateToOrders("pending")}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.statValue,
                stats.pending > 0 && { color: "#B26A00" },
              ]}
            >
              {stats.pending}
            </Text>
            <Text style={styles.statLabel}>
              {t("tailorDashboard.statPending")}
            </Text>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          <TouchableOpacity
            style={styles.statCell}
            onPress={() => navigateToOrders("waiting_customer")}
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
              {t("tailorDashboard.statConfirm")}
            </Text>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          <TouchableOpacity
            style={styles.statCell}
            onPress={() => navigateToOrders("active")}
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
              {t("tailorDashboard.statActive")}
            </Text>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          <TouchableOpacity
            style={styles.statCell}
            onPress={() => navigateToOrders("completed")}
            activeOpacity={0.7}
          >
            <Text style={styles.statValue}>{stats.completed}</Text>
            <Text style={styles.statLabel}>
              {t("tailorDashboard.statCompleted")}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Antrean Produksi */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {t("tailorDashboard.queueTitle")}
          </Text>
          <Text style={styles.sectionMeta}>{queueCountLabel}</Text>
        </View>

        {loading ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="small" color="#642D40" />
          </View>
        ) : orders.length === 0 ? (
          <View style={styles.emptyQueueCard}>
            <Ionicons name="cut-outline" size={36} color="#9CA3AF" />
            <Text style={styles.emptyQueueTitle}>
              {t("tailorDashboard.noOrders")}
            </Text>
            <Text style={styles.emptyQueueSubtitle}>
              {t("tailorDashboard.noOrdersSub")}
            </Text>
          </View>
        ) : (
          orders.map((item) => {
            const clampedStep = Math.min(
              Math.max(Number(item.current_step) || 1, 1),
              TOTAL_PROGRESS_STEPS,
            );
            const stepName = t(`steps.${clampedStep}`);
            const progressPct = Math.round(
              (clampedStep / TOTAL_PROGRESS_STEPS) * 100,
            );
            const isUpdating = updatingOrderId === item.id;
            const shortId = String(item.id || "")
              .slice(0, 8)
              .toUpperCase();

            return (
              <View key={item.id} style={styles.queueCard}>
                <View style={styles.queueCardTop}>
                  <Text style={styles.queueEyebrow}>
                    {t("tailorDashboard.orderLabel", { id: shortId })}
                  </Text>
                  <View style={styles.statusBadge}>
                    <Text style={styles.statusText} numberOfLines={1}>
                      {stepName}
                    </Text>
                  </View>
                </View>

                <View style={styles.queueBody}>
                  {item.productImageUrl ? (
                    <Image
                      source={{ uri: item.productImageUrl }}
                      style={styles.queueThumb}
                    />
                  ) : (
                    <View style={styles.queueThumbFallback}>
                      <Ionicons
                        name="shirt-outline"
                        size={24}
                        color="#642D40"
                      />
                    </View>
                  )}

                  <View style={styles.queueInfo}>
                    <Text style={styles.orderName} numberOfLines={1}>
                      {item.productName ||
                        item.note ||
                        t("tailorDashboard.bespokeOrder")}
                    </Text>
                    {item.productName && item.note ? (
                      <Text style={styles.orderNoteSub} numberOfLines={1}>
                        {item.note}
                      </Text>
                    ) : null}
                    <Text style={styles.orderPrice}>
                      {formatRupiah(
                        item.total_price,
                        t("tailorDashboard.noPrice"),
                      )}
                    </Text>
                  </View>
                </View>

                <View style={styles.progressWrap}>
                  <View style={styles.progressHeader}>
                    <Text style={styles.progressStepName}>{stepName}</Text>
                    <Text style={styles.progressCounter}>
                      {clampedStep}/{TOTAL_PROGRESS_STEPS}
                    </Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${progressPct}%` },
                      ]}
                    />
                  </View>
                </View>

                <View style={styles.buttonRow}>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.detailBtn]}
                    onPress={() => navigateToOrders("active")}
                    disabled={isUpdating}
                    activeOpacity={0.78}
                  >
                    <Text style={styles.detailBtnText}>
                      {t("tailorDashboard.detailBtn")}
                    </Text>
                  </TouchableOpacity>

                  <View style={{ width: 10 }} />

                  <TouchableOpacity
                    style={[
                      styles.actionBtn,
                      styles.updateBtn,
                      isUpdating && styles.btnDisabled,
                    ]}
                    onPress={() => handleNextStep(item.id, item.current_step)}
                    disabled={isUpdating}
                    activeOpacity={0.82}
                  >
                    {isUpdating ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <Text style={styles.updateBtnText}>
                        {t("tailorDashboard.updateBtn")}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F9F6F6",
    paddingTop: ANDROID_TOP_PADDING,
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
  subtitleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  activeBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E8F5E9",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginRight: 8,
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#2E7D32",
    marginRight: 5,
  },
  activeText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#2E7D32",
  },
  subtitle: {
    fontSize: 12.5,
    color: "#7A6F73",
    flexShrink: 1,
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
  alertTextWrap: {
    flex: 1,
    marginRight: 10,
  },

  // --- HERO CARD UPLOAD KATALOG ---
  heroCard: {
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
  heroTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  heroBadge: {
    backgroundColor: "#F9F6F6",
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  heroBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#642D40",
  },
  heroIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  heroDesc: {
    fontSize: 12.5,
    color: "rgba(255,255,255,0.85)",
    marginTop: 5,
    lineHeight: 18,
  },
  heroCta: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 16,
  },
  heroCtaText: {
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

  // --- RINGKASAN STATUS 4 KOLOM ---
  statsCard: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    paddingVertical: 16,
    marginBottom: 22,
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

  // --- ANTREAN PRODUKSI ---
  loadingCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    paddingVertical: 28,
    alignItems: "center",
  },
  emptyQueueCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 28,
    alignItems: "center",
  },
  emptyQueueTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#642D40",
    marginTop: 10,
    textAlign: "center",
  },
  emptyQueueSubtitle: {
    fontSize: 12,
    color: "#8B7F83",
    marginTop: 4,
    textAlign: "center",
    lineHeight: 17,
  },
  queueCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 15,
    marginBottom: 12,
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  queueCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  queueEyebrow: {
    fontSize: 11,
    fontWeight: "700",
    color: "#8B7F83",
    letterSpacing: 0.3,
  },
  statusBadge: {
    backgroundColor: "#E8F5E9",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    maxWidth: "56%",
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#2E7D32",
  },
  queueBody: {
    flexDirection: "row",
    alignItems: "center",
  },
  queueThumb: {
    width: 54,
    height: 54,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
  },
  queueThumbFallback: {
    width: 54,
    height: 54,
    borderRadius: 12,
    backgroundColor: "#F4ECEF",
    alignItems: "center",
    justifyContent: "center",
  },
  queueInfo: {
    flex: 1,
    marginLeft: 12,
  },
  orderName: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#1F2937",
  },
  orderNoteSub: {
    fontSize: 12,
    color: "#7A6F73",
    marginTop: 1,
  },
  orderPrice: {
    fontSize: 13.5,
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
  buttonRow: {
    flexDirection: "row",
    marginTop: 12,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
  },
  detailBtn: {
    backgroundColor: "#F4ECEF",
  },
  detailBtnText: {
    color: "#642D40",
    fontWeight: "600",
    fontSize: 13,
  },
  updateBtn: {
    backgroundColor: "#642D40",
  },
  updateBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
  },
  btnDisabled: {
    opacity: 0.65,
  },
});
