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

// ============================================================
// SESUAIKAN 2 BARIS INI DENGAN TABEL `public.products`
// ============================================================
const PRODUCT_TAILOR_FK = "id_user"; // nama kolom pemilik tailor di tabel products
const TAILOR_FK_POINTS_TO = "user_id"; // "user_id" (profiles.id) atau "tailor_profile" (tailor_profiles.id)

// ============================================================
// KOLOM TERKONFIRMASI DARI SUPABASE
// ============================================================
const ORDER_COLUMNS =
  "id, customer_id, product_id, status, order_date, current_step, note";
const PROFILE_COLUMNS = "id, name, email, phone_number, avatar_url";
const MEASUREMENT_FIELDS = [
  { key: "chest_size", label: "Lingkar Dada" },
  { key: "waist_size", label: "Lingkar Pinggang" },
  { key: "hip_size", label: "Lingkar Pinggul" },
  { key: "shoulder_width", label: "Lebar Bahu" },
  { key: "arm_length", label: "Panjang Lengan" },
  { key: "body_length", label: "Panjang Badan" },
];
const MEASUREMENT_COLUMNS = [
  "id",
  "user_id",
  ...MEASUREMENT_FIELDS.map((f) => f.key),
  "notes",
].join(", ");

const MONTHS_ID = [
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
];

const ANDROID_TOP_PADDING =
  Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0;

const formatShortDate = (isoString) => {
  if (!isoString) return "-";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "-";
  return `${date.getDate()} ${MONTHS_ID[date.getMonth()]} ${date.getFullYear()}`;
};

const formatStatusLabel = (status) => {
  if (!status) return "";
  return String(status)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
};

const getInitials = (name) => {
  if (!name || name === "-") return "C";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
};

const countFilledMeasurements = (measurement) => {
  if (!measurement) return 0;
  return MEASUREMENT_FIELDS.filter((f) => {
    const val = measurement[f.key];
    return val !== null && val !== undefined && String(val).trim() !== "";
  }).length;
};

export default function ClientsScreen() {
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
          name: profile?.name || "Pelanggan",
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
        return a.name.localeCompare(b.name);
      });

      setClients(combined);
    } catch (err) {
      const msg = err?.message || "Gagal memuat daftar klien.";
      const isColumnError =
        msg.toLowerCase().includes("does not exist") ||
        msg.toLowerCase().includes("could not find");
      Alert.alert(
        "Gagal Memuat Klien",
        isColumnError
          ? `${msg}\n\nCek nilai PRODUCT_TAILOR_FK atau kolom tabel terkait di bagian atas ClientsScreen.js.`
          : msg,
      );
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone_number.toLowerCase().includes(q),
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
    const cleaned = (phoneNumber || "").replace(/[^0-9+]/g, "");
    if (!cleaned) return;
    try {
      await Linking.openURL(`tel:${cleaned}`);
    } catch (_) {
      Alert.alert(
        "Tidak Dapat Membuka Telepon",
        `Nomor telepon klien: ${phoneNumber}`,
      );
    }
  };

  const renderClientCard = ({ item }) => {
    const filledCount = countFilledMeasurements(item.measurement);
    const totalCount = MEASUREMENT_FIELDS.length;
    const isComplete = filledCount === totalCount;
    const hasAnyMeasurement = filledCount > 0;

    return (
      <View style={styles.card}>
        <View style={styles.cardTopRow}>
          {item.avatar_url ? (
            <Image source={{ uri: item.avatar_url }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitials}>
                {getInitials(item.name)}
              </Text>
            </View>
          )}

          <View style={styles.clientInfo}>
            <Text style={styles.clientName} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={styles.clientSubtext} numberOfLines={1}>
              {item.phone_number || item.email}
            </Text>

            <View style={styles.badgeRow}>
              <View style={styles.orderBadge}>
                <Ionicons name="bag-handle-outline" size={12} color="#642D40" />
                <Text style={styles.orderBadgeText}>
                  {item.orderCount} pesanan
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
                    ? "Ukuran lengkap"
                    : hasAnyMeasurement
                      ? `${filledCount}/${totalCount} ukuran`
                      : "Belum ada ukuran"}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {(item.lastOrderDate || item.lastOrderStatus) && (
          <View style={styles.metaRow}>
            <View style={styles.metaLeft}>
              <Ionicons name="calendar-outline" size={14} color="#6B7280" />
              <Text style={styles.metaText}>
                Order terakhir: {formatShortDate(item.lastOrderDate)}
              </Text>
            </View>

            {item.lastOrderStatus ? (
              <View style={styles.statusPill}>
                <Text style={styles.statusPillText}>
                  {formatStatusLabel(item.lastOrderStatus)}
                </Text>
              </View>
            ) : null}
          </View>
        )}

        <TouchableOpacity
          style={styles.detailButton}
          onPress={() => handleOpenClientDetail(item)}
          activeOpacity={0.8}
        >
          <Ionicons
            name="resize-outline"
            size={16}
            color="#FFF"
            style={styles.detailButtonIcon}
          />
          <Text style={styles.detailButtonText}>Lihat Detail & Ukuran</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderEmptyState = () => {
    if (missingTailorProfile) {
      return (
        <View style={styles.emptyState}>
          <Ionicons name="storefront-outline" size={58} color="#642D40" />
          <Text style={styles.emptyTitle}>Profil Usaha Belum Lengkap</Text>
          <Text style={styles.emptySubtitle}>
            Lengkapi Atelier Details di menu Profil terlebih dahulu agar daftar
            klien dapat dimuat.
          </Text>
        </View>
      );
    }

    if (searchQuery.trim() !== "") {
      return (
        <View style={styles.emptyState}>
          <Ionicons name="search-outline" size={54} color="#9CA3AF" />
          <Text style={styles.emptyTitle}>Klien Tidak Ditemukan</Text>
          <Text style={styles.emptySubtitle}>
            Tidak ada klien yang cocok dengan kata kunci &quot;{searchQuery}
            &quot;.
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.emptyState}>
        <Ionicons name="people-outline" size={58} color="#642D40" />
        <Text style={styles.emptyTitle}>Belum Ada Klien</Text>
        <Text style={styles.emptySubtitle}>
          Klien yang pernah memesan produk kamu akan muncul otomatis di sini.
        </Text>
      </View>
    );
  };

  if (initialLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#642D40" />
          <Text style={styles.loadingText}>Memuat daftar klien...</Text>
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
          <Text style={styles.emptyTitle}>Sesi tidak ditemukan</Text>
          <Text style={styles.emptySubtitle}>
            Silakan login kembali untuk melihat daftar klien kamu.
          </Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => loadClients()}
            activeOpacity={0.8}
          >
            <Text style={styles.detailButtonText}>Muat Ulang</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const selectedFilledCount = countFilledMeasurements(
    selectedClient?.measurement,
  );
  const selectedTotalCount = MEASUREMENT_FIELDS.length;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />

      <View style={styles.header}>
        <Text style={styles.title}>Clients</Text>
        <Text style={styles.subtitle}>
          {clients.length > 0
            ? `${clients.length} klien pernah memesan di atelier kamu`
            : "Daftar pelanggan dan data ukuran tubuh"}
        </Text>

        {clients.length > 0 && (
          <View style={styles.searchWrap}>
            <Ionicons
              name="search-outline"
              size={18}
              color="#6B7280"
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              placeholder="Cari nama, email, atau no. telepon..."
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
              <Text style={styles.modalTitle}>Detail Klien</Text>
              <TouchableOpacity
                onPress={handleCloseDetailModal}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={24} color="#6B7280" />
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
                        {getInitials(selectedClient.name)}
                      </Text>
                    </View>
                  )}

                  <View style={styles.modalProfileText}>
                    <Text style={styles.modalClientName}>
                      {selectedClient.name}
                    </Text>
                    <Text style={styles.modalOrderSummary}>
                      {selectedClient.orderCount} pesanan
                      {selectedClient.lastOrderDate
                        ? ` • Terakhir ${formatShortDate(selectedClient.lastOrderDate)}`
                        : ""}
                    </Text>
                  </View>
                </View>

                {/* Info Kontak */}
                <View style={styles.contactCard}>
                  <View style={styles.contactRow}>
                    <Ionicons name="mail-outline" size={16} color="#642D40" />
                    <Text style={styles.contactLabel}>Email</Text>
                    <Text style={styles.contactValue} numberOfLines={1}>
                      {selectedClient.email}
                    </Text>
                  </View>

                  <View style={[styles.contactRow, styles.noMarginBottom]}>
                    <Ionicons name="call-outline" size={16} color="#642D40" />
                    <Text style={styles.contactLabel}>Telepon</Text>
                    <Text
                      style={[
                        styles.contactValue,
                        !selectedClient.phone_number && styles.emptyItalic,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedClient.phone_number || "Belum diisi"}
                    </Text>
                  </View>

                  {selectedClient.phone_number ? (
                    <TouchableOpacity
                      style={styles.callButton}
                      onPress={() =>
                        handleCallClient(selectedClient.phone_number)
                      }
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name="call"
                        size={14}
                        color="#642D40"
                        style={styles.callIcon}
                      />
                      <Text style={styles.callButtonText}>Hubungi Klien</Text>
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
                        Order Terakhir
                      </Text>
                      {selectedClient.lastOrderStatus ? (
                        <View style={styles.statusPill}>
                          <Text style={styles.statusPillText}>
                            {formatStatusLabel(selectedClient.lastOrderStatus)}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <Text style={styles.latestOrderMeta}>
                      Tanggal: {formatShortDate(selectedClient.lastOrderDate)}
                      {selectedClient.lastOrderStep !== null
                        ? `  •  Tahap ${selectedClient.lastOrderStep}`
                        : ""}
                    </Text>

                    {selectedClient.lastOrderNote ? (
                      <Text style={styles.latestOrderNote}>
                        Catatan order: {selectedClient.lastOrderNote}
                      </Text>
                    ) : null}
                  </View>
                )}

                {/* Data Ukuran Tubuh */}
                <View style={styles.measurementSectionHeader}>
                  <View>
                    <Text style={styles.sectionTitle}>Data Ukuran Tubuh</Text>
                    <Text style={styles.sectionCaption}>
                      {selectedClient.measurement
                        ? `${selectedFilledCount} dari ${selectedTotalCount} ukuran terisi (cm)`
                        : "Klien belum menyimpan data ukuran"}
                    </Text>
                  </View>

                  {loadingDetailMeasurement && (
                    <ActivityIndicator size="small" color="#642D40" />
                  )}
                </View>

                {selectedClient.measurement ? (
                  <View>
                    <View style={styles.measurementGrid}>
                      {MEASUREMENT_FIELDS.map((field) => {
                        const rawVal = selectedClient.measurement[field.key];
                        const hasValue =
                          rawVal !== null &&
                          rawVal !== undefined &&
                          String(rawVal).trim() !== "";
                        return (
                          <View key={field.key} style={styles.measurementTile}>
                            <Text
                              style={styles.measurementLabel}
                              numberOfLines={1}
                            >
                              {field.label}
                            </Text>
                            <Text
                              style={
                                hasValue
                                  ? styles.measurementValue
                                  : styles.emptyItalic
                              }
                            >
                              {hasValue ? `${rawVal} cm` : "Belum diisi"}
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
                          Catatan Ukuran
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
                          "Belum ada catatan"}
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
                      Data Ukuran Belum Tersedia
                    </Text>
                    <Text style={styles.noMeasurementSubtitle}>
                      Klien ini belum melengkapi ukuran tubuh di halaman profil
                      mereka.
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  style={styles.modalDoneButton}
                  onPress={handleCloseDetailModal}
                  activeOpacity={0.8}
                >
                  <Text style={styles.detailButtonText}>Tutup</Text>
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
    marginBottom: 12,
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
    backgroundColor: "#F3EBEF",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E9F2",
  },
  avatarInitials: {
    fontSize: 19,
    fontWeight: "bold",
    color: "#642D40",
  },
  clientInfo: {
    flex: 1,
    marginLeft: 12,
  },
  clientName: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#1F2937",
    marginBottom: 2,
  },
  clientSubtext: {
    fontSize: 13,
    color: "#6B7280",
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
    backgroundColor: "#F3EBEF",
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
    borderTopColor: "#F3F4F6",
  },
  metaLeft: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    marginRight: 8,
  },
  metaText: {
    fontSize: 12,
    color: "#6B7280",
    marginLeft: 6,
  },
  statusPill: {
    backgroundColor: "#F3EBEF",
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
    color: "#FFF",
    fontWeight: "bold",
    fontSize: 14,
  },
  retryButton: {
    backgroundColor: "#642D40",
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 26,
    marginTop: 16,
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
  modalOverlayTouch: {
    flex: 1,
  },
  modalCard: {
    backgroundColor: "#FFF",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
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
    fontWeight: "bold",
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
    backgroundColor: "#F3EBEF",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E9F2",
  },
  modalAvatarInitials: {
    fontSize: 21,
    fontWeight: "bold",
    color: "#642D40",
  },
  modalProfileText: {
    flex: 1,
    marginLeft: 12,
  },
  modalClientName: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#1F2937",
  },
  modalOrderSummary: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 3,
  },
  contactCard: {
    backgroundColor: "#F9F6F6",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E9F2",
    padding: 12,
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
    color: "#6B7280",
    marginLeft: 8,
    width: 62,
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
    backgroundColor: "#F3EBEF",
    borderRadius: 10,
    paddingVertical: 9,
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
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E9F2",
    padding: 12,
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
    fontWeight: "bold",
    color: "#642D40",
  },
  latestOrderMeta: {
    fontSize: 12,
    color: "#4B5563",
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
    fontWeight: "bold",
    color: "#642D40",
  },
  sectionCaption: {
    fontSize: 12,
    color: "#6B7280",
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
    borderColor: "#E5E9F2",
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  measurementLabel: {
    fontSize: 12,
    color: "#6B7280",
    marginBottom: 4,
  },
  measurementValue: {
    fontSize: 15,
    fontWeight: "bold",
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
    borderColor: "#E5E9F2",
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
    borderColor: "#E5E9F2",
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
  },
  noMeasurementTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#374151",
    marginTop: 8,
  },
  noMeasurementSubtitle: {
    fontSize: 12,
    color: "#6B7280",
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
