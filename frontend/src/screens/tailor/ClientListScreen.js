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

const PRODUCT_TAILOR_FK = "id_user"; // nama kolom pemilik tailor di tabel products
const TAILOR_FK_POINTS_TO = "user_id"; // "user_id" (profiles.id) atau "tailor_profile" (tailor_profiles.id)

const ORDER_COLUMNS =
  "id, customer_id, product_id, status, order_date, current_step, note";
const PROFILE_COLUMNS = "id, name, email, phone_number, avatar_url";
const MEASUREMENT_KEYS = [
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
  ...MEASUREMENT_KEYS,
  "notes",
].join(", ");

const MONTHS = {
  id: [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ],
  en: [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ],
};

const ANDROID_TOP_PADDING =
  Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0;

const formatShortDate = (isoString, language = "id") => {
  if (!isoString) return "-";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "-";
  const months = MONTHS[language] || MONTHS.id;
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
};

const getStatusLabel = (status, t) => {
  if (!status) return "";
  const s = String(status).toLowerCase();
  if (s === "pending") return t("status.pending");
  if (s === "waiting_customer") return t("status.waiting_customer");
  if (["approved", "accepted", "diterima"].includes(s)) {
    return t("status.approved");
  }
  if (["in_progress", "processing", "diproses"].includes(s)) {
    return t("status.in_progress");
  }
  if (["completed", "done", "selesai"].includes(s)) {
    return t("status.completed");
  }
  if (s === "cancelled" || s === "canceled") return t("status.cancelled");
  if (["rejected", "declined", "ditolak"].includes(s)) {
    return t("status.rejected");
  }
  return String(status)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
};

const getInitials = (name) => {
  if (!name || name === "-") return "C";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
};

const countFilledMeasurements = (measurement) => {
  if (!measurement) return 0;
  return MEASUREMENT_KEYS.filter((key) => {
    const val = measurement[key];
    return val !== null && val !== undefined && String(val).trim() !== "";
  }).length;
};

export default function ClientsScreen({ navigation }) {
  const { language, t } = useLanguage();
  const tRef = useRef(t);
  tRef.current = t;

  const [userData, setUserData] = useState(null);
  const [clients, setClients] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [missingTailorProfile, setMissingTailorProfile] = useState(false);

  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal Detail Klien & Measurement
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedClient, setSelectedClient] = useState(null);
  const [loadingDetailMeasurement, setLoadingDetailMeasurement] =
    useState(false);

  const activeClientIdRef = useRef(null);
  const skipInitialFocusRef = useRef(true);

  const loadClients = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setInitialLoading(true);

    setMissingTailorProfile(false);

    try {
      const sessionRaw = await AsyncStorage.getItem("userSession");
      if (!sessionRaw) {
        setUserData(null);
        setClients([]);
        return;
      }

      const session = JSON.parse(sessionRaw);
      setUserData(session);
      if (!session?.id) {
        setClients([]);
        return;
      }

      // 1. Tentukan nilai FK tailor (profiles.id atau tailor_profiles.id)
      let tailorMatchValue = session.id;
      if (TAILOR_FK_POINTS_TO === "tailor_profile") {
        const { data: tailorProf, error: tailorProfError } = await supabase
          .from("tailor_profiles")
          .select("id")
          .eq("id_user", session.id)
          .maybeSingle();

        if (tailorProfError) throw tailorProfError;

        if (!tailorProf?.id) {
          setMissingTailorProfile(true);
          setClients([]);
          return;
        }
        tailorMatchValue = tailorProf.id;
      }

      // 2. Ambil semua ID produk milik tailor ini
      const { data: myProducts, error: productsError } = await supabase
        .from("products")
        .select("id")
        .eq(PRODUCT_TAILOR_FK, tailorMatchValue);

      if (productsError) throw productsError;

      const productIds = (myProducts || []).map((p) => p.id).filter(Boolean);
      if (productIds.length === 0) {
        setClients([]);
        return;
      }

      // 3. Ambil semua order yang memakai produk-produk tersebut
      const { data: ordersData, error: ordersError } = await supabase
        .from("orders")
        .select(ORDER_COLUMNS)
        .in("product_id", productIds);

      if (ordersError) throw ordersError;

      // 4. Kelompokkan order berdasarkan customer_id yang unik
      const clientMap = new Map();
      (ordersData || []).forEach((order) => {
        const customerId = order.customer_id;
        if (!customerId) return;

        const parsedTime = order.order_date
          ? new Date(order.order_date).getTime()
          : 0;
        const validTime = Number.isNaN(parsedTime) ? 0 : parsedTime;

        const existing = clientMap.get(customerId);
        if (!existing) {
          clientMap.set(customerId, {
            customerId,
            orderCount: 1,
            lastOrderDate: order.order_date || null,
            lastOrderTime: validTime,
            lastOrderStatus: order.status || null,
            lastOrderStep:
              order.current_step !== null && order.current_step !== undefined
                ? order.current_step
                : null,
            lastOrderNote: order.note || null,
          });
        } else {
          existing.orderCount += 1;
          if (validTime > existing.lastOrderTime) {
            existing.lastOrderTime = validTime;
            existing.lastOrderDate = order.order_date || null;
            existing.lastOrderStatus = order.status || null;
            existing.lastOrderStep =
              order.current_step !== null && order.current_step !== undefined
                ? order.current_step
                : null;
            existing.lastOrderNote = order.note || null;
          }
        }
      });

      const customerIds = Array.from(clientMap.keys());
      if (customerIds.length === 0) {
        setClients([]);
        return;
      }

      // 5. Ambil profil customer & ukuran tubuh secara paralel (tanpa kolom password)
      const [profilesRes, measurementsRes] = await Promise.all([
        supabase.from("profiles").select(PROFILE_COLUMNS).in("id", customerIds),
        supabase
          .from("measurements")
          .select(MEASUREMENT_COLUMNS)
          .in("user_id", customerIds),
      ]);

      if (profilesRes.error) {
        console.warn("Load profiles warning:", profilesRes.error.message);
      }
      if (measurementsRes.error) {
        console.warn(
          "Load measurements warning:",
          measurementsRes.error.message,
        );
      }

      const profileMap = new Map();
      (profilesRes.data || []).forEach((p) => {
        profileMap.set(p.id, p);
      });

      const measurementMap = new Map();
      (measurementsRes.data || []).forEach((m) => {
        if (!measurementMap.has(m.user_id)) {
          measurementMap.set(m.user_id, m);
        }
      });

      const combined = customerIds.map((customerId) => {
        const orderInfo = clientMap.get(customerId);
        const profile = profileMap.get(customerId) || null;
        const measurement = measurementMap.get(customerId) || null;

        return {
          id: customerId,
          name: profile?.name || "",
          email: profile?.email || "-",
          phone_number: profile?.phone_number || "",
          avatar_url: profile?.avatar_url || null,
          orderCount: orderInfo.orderCount,
          lastOrderDate: orderInfo.lastOrderDate,
          lastOrderTime: orderInfo.lastOrderTime,
          lastOrderStatus: orderInfo.lastOrderStatus,
          lastOrderStep: orderInfo.lastOrderStep,
          lastOrderNote: orderInfo.lastOrderNote,
          measurement,
        };
      });

      combined.sort((a, b) => {
        if (b.lastOrderTime !== a.lastOrderTime) {
          return b.lastOrderTime - a.lastOrderTime;
        }
        return (a.name || "").localeCompare(b.name || "");
      });

      setClients(combined);
      setSelectedClient((prev) => {
        if (!prev) return null;
        return combined.find((item) => item.id === prev.id) || prev;
      });
    } catch (err) {
      const msg = err?.message || tRef.current("clients.loadErrorDesc");
      const isColumnError =
        msg.toLowerCase().includes("does not exist") ||
        msg.toLowerCase().includes("could not find");
      Alert.alert(
        tRef.current("clients.loadErrorTitle"),
        isColumnError
          ? tRef.current("clients.loadErrorColumnHint", { msg })
          : msg,
      );
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadClients(false);
  }, [loadClients]);

  // Auto-refresh saat kembali dari tab Order / layar lain
  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    const unsubscribe = navigation.addListener("focus", () => {
      if (skipInitialFocusRef.current) {
        skipInitialFocusRef.current = false;
        return;
      }
      loadClients(true);
    });
    return unsubscribe;
  }, [navigation, loadClients]);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        (c.name || "").toLowerCase().includes(q) ||
        (c.email || "").toLowerCase().includes(q) ||
        (c.phone_number || "").toLowerCase().includes(q),
    );
  }, [clients, searchQuery]);

  const handleOpenClientDetail = async (client) => {
    activeClientIdRef.current = client.id;
    setSelectedClient(client);
    setDetailModalVisible(true);
    setLoadingDetailMeasurement(true);

    try {
      // Ambil ulang data ukuran terbaru supaya sinkron jika customer baru mengedit
      const { data, error } = await supabase
        .from("measurements")
        .select(MEASUREMENT_COLUMNS)
        .eq("user_id", client.id)
        .limit(1);

      if (error) {
        console.warn("Refresh measurement error:", error.message);
        return;
      }

      const freshMeasurement =
        Array.isArray(data) && data.length > 0 ? data[0] : null;

      if (activeClientIdRef.current === client.id) {
        setSelectedClient((prev) =>
          prev && prev.id === client.id
            ? { ...prev, measurement: freshMeasurement }
            : prev,
        );
      }

      setClients((prev) =>
        prev.map((item) =>
          item.id === client.id
            ? { ...item, measurement: freshMeasurement }
            : item,
        ),
      );
    } catch (_) {
      // Tetap gunakan data ukuran dari list jika refresh gagal
    } finally {
      if (activeClientIdRef.current === client.id) {
        setLoadingDetailMeasurement(false);
      }
    }
  };

  const handleCloseDetailModal = () => {
    activeClientIdRef.current = null;
    setDetailModalVisible(false);
    setLoadingDetailMeasurement(false);
  };

  const handleCallClient = async (phoneNumber) => {
    const cleaned = String(phoneNumber || "").replace(/[^0-9+]/g, "");
    if (!cleaned) return;
    try {
      await Linking.openURL(`tel:${cleaned}`);
    } catch (_) {
      Alert.alert(
        t("clients.cannotCallTitle"),
        t("clients.cannotCallDesc", { phone: phoneNumber }),
      );
    }
  };

  const formatOrderCount = (count) =>
    count === 1
      ? t("clients.orderCountOne")
      : t("clients.orderCountOther", { count });

  const renderClientCard = ({ item }) => {
    const filledCount = countFilledMeasurements(item.measurement);
    const totalCount = MEASUREMENT_KEYS.length;
    const isComplete = filledCount === totalCount;
    const hasAnyMeasurement = filledCount > 0;
    const displayName = item.name || t("clients.defaultClient");

    return (
      <View style={styles.card}>
        <View style={styles.cardTopRow}>
          {item.avatar_url ? (
            <Image source={{ uri: item.avatar_url }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitials}>
                {getInitials(displayName)}
              </Text>
            </View>
          )}

          <View style={styles.clientInfo}>
            <Text style={styles.clientName} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.clientSubtext} numberOfLines={1}>
              {item.phone_number || item.email}
            </Text>

            <View style={styles.badgeRow}>
              <View style={styles.orderBadge}>
                <Ionicons name="bag-handle-outline" size={12} color="#642D40" />
                <Text style={styles.orderBadgeText}>
                  {formatOrderCount(item.orderCount)}
                </Text>
              </View>

              <View
                style={[
                  styles.measurementBadge,
                  isComplete
                    ? styles.badgeComplete
                    : hasAnyMeasurement
                      ? styles.badgePartial
                      : styles.badgeEmpty,
                ]}
              >
                <Text
                  style={[
                    styles.measurementBadgeText,
                    isComplete
                      ? styles.textComplete
                      : hasAnyMeasurement
                        ? styles.textPartial
                        : styles.textEmpty,
                  ]}
                >
                  {isComplete
                    ? t("clients.measComplete")
                    : hasAnyMeasurement
                      ? t("clients.measPartial", {
                          filled: filledCount,
                          total: totalCount,
                        })
                      : t("clients.measEmpty")}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {(item.lastOrderDate || item.lastOrderStatus) && (
          <View style={styles.metaRow}>
            <View style={styles.metaLeft}>
              <Ionicons name="calendar-outline" size={14} color="#7A6F73" />
              <Text style={styles.metaText} numberOfLines={1}>
                {t("clients.lastOrderPrefix", {
                  date: formatShortDate(item.lastOrderDate, language),
                })}
              </Text>
            </View>

            {item.lastOrderStatus ? (
              <View style={styles.statusPill}>
                <Text style={styles.statusPillText}>
                  {getStatusLabel(item.lastOrderStatus, t)}
                </Text>
              </View>
            ) : null}
          </View>
        )}

        <TouchableOpacity
          style={styles.detailButton}
          onPress={() => handleOpenClientDetail(item)}
          activeOpacity={0.82}
        >
          <Ionicons
            name="resize-outline"
            size={16}
            color="#FFF"
            style={styles.detailButtonIcon}
          />
          <Text style={styles.detailButtonText}>
            {t("clients.viewDetailBtn")}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderEmptyState = () => {
    if (missingTailorProfile) {
      return (
        <View style={styles.emptyCard}>
          <Ionicons name="storefront-outline" size={50} color="#642D40" />
          <Text style={styles.emptyTitle}>
            {t("clients.emptyNoProfileTitle")}
          </Text>
          <Text style={styles.emptySubtitle}>
            {t("clients.emptyNoProfileSub")}
          </Text>
        </View>
      );
    }

    if (searchQuery.trim() !== "") {
      return (
        <View style={styles.emptyCard}>
          <Ionicons name="search-outline" size={48} color="#9CA3AF" />
          <Text style={styles.emptyTitle}>{t("clients.emptySearchTitle")}</Text>
          <Text style={styles.emptySubtitle}>
            {t("clients.emptySearchSub", { query: searchQuery })}
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.emptyCard}>
        <Ionicons name="people-outline" size={50} color="#642D40" />
        <Text style={styles.emptyTitle}>{t("clients.emptyTitle")}</Text>
        <Text style={styles.emptySubtitle}>{t("clients.emptySub")}</Text>
      </View>
    );
  };

  if (initialLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#642D40" />
          <Text style={styles.loadingText}>{t("clients.loadingText")}</Text>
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
            {t("clients.sessionMissingDesc")}
          </Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => loadClients(false)}
            activeOpacity={0.8}
          >
            <Text style={styles.detailButtonText}>
              {t("clients.reloadBtn")}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const selectedFilledCount = countFilledMeasurements(
    selectedClient?.measurement,
  );
  const selectedTotalCount = MEASUREMENT_KEYS.length;
  const selectedDisplayName =
    selectedClient?.name || t("clients.defaultClient");
  const subtitleText =
    clients.length === 1
      ? t("clients.subtitleCountOne")
      : clients.length > 1
        ? t("clients.subtitleCountOther", { count: clients.length })
        : t("clients.subtitleEmpty");

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />

      <View style={styles.header}>
        <Text style={styles.title}>{t("clients.title")}</Text>
        <Text style={styles.subtitle}>{subtitleText}</Text>

        {clients.length > 0 && (
          <View style={styles.searchWrap}>
            <Ionicons
              name="search-outline"
              size={18}
              color="#7A6F73"
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              placeholder={t("clients.searchPlaceholder")}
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
        data={filteredClients}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderClientCard}
        contentContainerStyle={[
          styles.listContent,
          filteredClients.length === 0 && styles.listEmptyGrow,
        ]}
        ListEmptyComponent={renderEmptyState}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadClients(true)}
            colors={["#642D40"]}
            tintColor="#642D40"
          />
        }
      />

      {/* Modal Detail Klien & Measurement */}
      <Modal
        visible={detailModalVisible}
        transparent
        animationType="slide"
        onRequestClose={handleCloseDetailModal}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={styles.modalOverlayTouch}
            activeOpacity={1}
            onPress={handleCloseDetailModal}
          />

          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t("clients.modalTitle")}</Text>
              <TouchableOpacity
                onPress={handleCloseDetailModal}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={24} color="#7A6F73" />
              </TouchableOpacity>
            </View>

            {selectedClient && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.modalScrollContent}
              >
                {/* Identitas Customer */}
                <View style={styles.modalProfileBox}>
                  {selectedClient.avatar_url ? (
                    <Image
                      source={{ uri: selectedClient.avatar_url }}
                      style={styles.modalAvatar}
                    />
                  ) : (
                    <View style={styles.modalAvatarFallback}>
                      <Text style={styles.modalAvatarInitials}>
                        {getInitials(selectedDisplayName)}
                      </Text>
                    </View>
                  )}

                  <View style={styles.modalProfileText}>
                    <Text style={styles.modalClientName}>
                      {selectedDisplayName}
                    </Text>
                    <Text style={styles.modalOrderSummary}>
                      {formatOrderCount(selectedClient.orderCount)}
                      {selectedClient.lastOrderDate
                        ? t("clients.modalLastOrderSuffix", {
                            date: formatShortDate(
                              selectedClient.lastOrderDate,
                              language,
                            ),
                          })
                        : ""}
                    </Text>
                  </View>
                </View>

                {/* Info Kontak */}
                <View style={styles.contactCard}>
                  <View style={styles.contactRow}>
                    <Ionicons name="mail-outline" size={16} color="#642D40" />
                    <Text style={styles.contactLabel}>
                      {t("clients.emailLabel")}
                    </Text>
                    <Text style={styles.contactValue} numberOfLines={1}>
                      {selectedClient.email}
                    </Text>
                  </View>

                  <View style={[styles.contactRow, styles.noMarginBottom]}>
                    <Ionicons name="call-outline" size={16} color="#642D40" />
                    <Text style={styles.contactLabel}>
                      {t("clients.phoneLabel")}
                    </Text>
                    <Text
                      style={[
                        styles.contactValue,
                        !selectedClient.phone_number && styles.emptyItalic,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedClient.phone_number || t("clients.notFilled")}
                    </Text>
                  </View>

                  {selectedClient.phone_number ? (
                    <TouchableOpacity
                      style={styles.callButton}
                      onPress={() =>
                        handleCallClient(selectedClient.phone_number)
                      }
                      activeOpacity={0.75}
                    >
                      <Ionicons
                        name="call"
                        size={14}
                        color="#642D40"
                        style={styles.callIcon}
                      />
                      <Text style={styles.callButtonText}>
                        {t("clients.callClientBtn")}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {/* Ringkasan Order Terakhir */}
                {(selectedClient.lastOrderStatus ||
                  selectedClient.lastOrderStep !== null ||
                  selectedClient.lastOrderNote) && (
                  <View style={styles.latestOrderBox}>
                    <View style={styles.latestOrderHeader}>
                      <Text style={styles.latestOrderTitle}>
                        {t("clients.latestOrderTitle")}
                      </Text>
                      {selectedClient.lastOrderStatus ? (
                        <View style={styles.statusPill}>
                          <Text style={styles.statusPillText}>
                            {getStatusLabel(selectedClient.lastOrderStatus, t)}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <Text style={styles.latestOrderMeta}>
                      {t("clients.latestOrderDate", {
                        date: formatShortDate(
                          selectedClient.lastOrderDate,
                          language,
                        ),
                      })}
                      {selectedClient.lastOrderStep !== null
                        ? t("clients.latestOrderStepSuffix", {
                            step: selectedClient.lastOrderStep,
                          })
                        : ""}
                    </Text>

                    {selectedClient.lastOrderNote ? (
                      <Text style={styles.latestOrderNote}>
                        {t("clients.latestOrderNote", {
                          note: selectedClient.lastOrderNote,
                        })}
                      </Text>
                    ) : null}
                  </View>
                )}

                {/* Data Ukuran Tubuh */}
                <View style={styles.measurementSectionHeader}>
                  <View>
                    <Text style={styles.sectionTitle}>
                      {t("clients.measSectionTitle")}
                    </Text>
                    <Text style={styles.sectionCaption}>
                      {selectedClient.measurement
                        ? t("clients.measFilledCaption", {
                            filled: selectedFilledCount,
                            total: selectedTotalCount,
                          })
                        : t("clients.measEmptyCaption")}
                    </Text>
                  </View>

                  {loadingDetailMeasurement && (
                    <ActivityIndicator size="small" color="#642D40" />
                  )}
                </View>

                {selectedClient.measurement ? (
                  <View>
                    <View style={styles.measurementGrid}>
                      {MEASUREMENT_KEYS.map((key) => {
                        const rawVal = selectedClient.measurement[key];
                        const hasValue =
                          rawVal !== null &&
                          rawVal !== undefined &&
                          String(rawVal).trim() !== "";
                        return (
                          <View key={key} style={styles.measurementTile}>
                            <Text
                              style={styles.measurementLabel}
                              numberOfLines={1}
                            >
                              {t(`clients.measLabels.${key}`)}
                            </Text>
                            <Text
                              style={
                                hasValue
                                  ? styles.measurementValue
                                  : styles.emptyItalic
                              }
                            >
                              {hasValue
                                ? `${rawVal} cm`
                                : t("clients.notFilled")}
                            </Text>
                          </View>
                        );
                      })}
                    </View>

                    <View style={styles.notesBox}>
                      <View style={styles.notesHeader}>
                        <Ionicons
                          name="document-text-outline"
                          size={15}
                          color="#642D40"
                          style={styles.notesIcon}
                        />
                        <Text style={styles.measurementLabel}>
                          {t("clients.measNotesLabel")}
                        </Text>
                      </View>
                      <Text
                        style={
                          selectedClient.measurement.notes
                            ? styles.notesValue
                            : styles.emptyItalic
                        }
                      >
                        {selectedClient.measurement.notes ||
                          t("clients.noNotes")}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.noMeasurementBox}>
                    <Ionicons
                      name="alert-circle-outline"
                      size={32}
                      color="#9CA3AF"
                    />
                    <Text style={styles.noMeasurementTitle}>
                      {t("clients.noMeasBoxTitle")}
                    </Text>
                    <Text style={styles.noMeasurementSubtitle}>
                      {t("clients.noMeasBoxSub")}
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  style={styles.modalDoneButton}
                  onPress={handleCloseDetailModal}
                  activeOpacity={0.82}
                >
                  <Text style={styles.detailButtonText}>
                    {t("clients.closeBtn")}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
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
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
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
    marginTop: 3,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 14,
    marginTop: 12,
    paddingHorizontal: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 14,
    color: "#1F2937",
  },
  clearBtn: {
    paddingLeft: 8,
    paddingVertical: 6,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 112,
  },
  listEmptyGrow: {
    flexGrow: 1,
    justifyContent: "center",
  },
  card: {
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
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderColor: "#642D40",
  },
  avatarFallback: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#F4ECEF",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E8DFE2",
  },
  avatarInitials: {
    fontSize: 19,
    fontWeight: "700",
    color: "#642D40",
  },
  clientInfo: {
    flex: 1,
    marginLeft: 12,
  },
  clientName: {
    fontSize: 15.5,
    fontWeight: "700",
    color: "#1F2937",
    marginBottom: 2,
  },
  clientSubtext: {
    fontSize: 12.5,
    color: "#7A6F73",
    marginBottom: 7,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
  },
  orderBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F4ECEF",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
    marginRight: 6,
    marginBottom: 4,
  },
  orderBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#642D40",
    marginLeft: 4,
  },
  measurementBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
    marginBottom: 4,
  },
  badgeComplete: {
    backgroundColor: "#E8F5E9",
  },
  badgePartial: {
    backgroundColor: "#FFF3E0",
  },
  badgeEmpty: {
    backgroundColor: "#F3F4F6",
  },
  measurementBadgeText: {
    fontSize: 11,
    fontWeight: "600",
  },
  textComplete: {
    color: "#2E7D32",
  },
  textPartial: {
    color: "#B26A00",
  },
  textEmpty: {
    color: "#6B7280",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3ECEF",
  },
  metaLeft: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    marginRight: 8,
  },
  metaText: {
    fontSize: 12,
    color: "#7A6F73",
    marginLeft: 6,
  },
  statusPill: {
    backgroundColor: "#F4ECEF",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#642D40",
  },
  detailButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#642D40",
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 12,
  },
  detailButtonIcon: {
    marginRight: 7,
  },
  detailButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13.5,
  },
  retryButton: {
    backgroundColor: "#642D40",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 26,
    marginTop: 16,
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    alignItems: "center",
    paddingHorizontal: 28,
    paddingVertical: 34,
  },
  emptyTitle: {
    fontSize: 16.5,
    fontWeight: "700",
    color: "#642D40",
    marginTop: 12,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#7A6F73",
    marginTop: 6,
    textAlign: "center",
    lineHeight: 19,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalOverlayTouch: {
    flex: 1,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "88%",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 30 : 20,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D1D5DB",
    alignSelf: "center",
    marginBottom: 10,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#642D40",
  },
  modalCloseBtn: {
    padding: 2,
  },
  modalScrollContent: {
    paddingBottom: 10,
  },
  modalProfileBox: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  modalAvatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    borderColor: "#642D40",
  },
  modalAvatarFallback: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#F4ECEF",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E8DFE2",
  },
  modalAvatarInitials: {
    fontSize: 21,
    fontWeight: "700",
    color: "#642D40",
  },
  modalProfileText: {
    flex: 1,
    marginLeft: 12,
  },
  modalClientName: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1F2937",
  },
  modalOrderSummary: {
    fontSize: 13,
    color: "#7A6F73",
    marginTop: 3,
  },
  contactCard: {
    backgroundColor: "#F9F6F6",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 13,
    marginBottom: 14,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  noMarginBottom: {
    marginBottom: 0,
  },
  contactLabel: {
    fontSize: 13,
    color: "#7A6F73",
    marginLeft: 8,
    width: 68,
  },
  contactValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
    color: "#1F2937",
    textAlign: "right",
  },
  callButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F4ECEF",
    borderRadius: 11,
    paddingVertical: 10,
    marginTop: 12,
  },
  callIcon: {
    marginRight: 6,
  },
  callButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#642D40",
  },
  latestOrderBox: {
    backgroundColor: "#F9F6F6",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 13,
    marginBottom: 16,
  },
  latestOrderHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  latestOrderTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#642D40",
  },
  latestOrderMeta: {
    fontSize: 12,
    color: "#5C5256",
  },
  latestOrderNote: {
    fontSize: 12,
    color: "#374151",
    marginTop: 6,
    lineHeight: 18,
  },
  measurementSectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#642D40",
  },
  sectionCaption: {
    fontSize: 12,
    color: "#7A6F73",
    marginTop: 2,
  },
  measurementGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  measurementTile: {
    width: "48%",
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  measurementLabel: {
    fontSize: 12,
    color: "#7A6F73",
    marginBottom: 4,
  },
  measurementValue: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1F2937",
  },
  emptyItalic: {
    fontSize: 13,
    color: "#9CA3AF",
    fontStyle: "italic",
    fontWeight: "400",
  },
  notesBox: {
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 12,
    padding: 12,
    marginTop: 2,
  },
  notesHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  notesIcon: {
    marginRight: 6,
  },
  notesValue: {
    fontSize: 14,
    color: "#1F2937",
    lineHeight: 20,
  },
  noMeasurementBox: {
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
  },
  noMeasurementTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#374151",
    marginTop: 8,
  },
  noMeasurementSubtitle: {
    fontSize: 12,
    color: "#7A6F73",
    marginTop: 4,
    textAlign: "center",
    lineHeight: 18,
  },
  modalDoneButton: {
    backgroundColor: "#642D40",
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 18,
  },
});
