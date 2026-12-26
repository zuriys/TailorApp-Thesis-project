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
import { supabase } from "../../config/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLanguage } from "../../context/LanguageContext";

const PRODUCT_TAILOR_FK = "id_user"; // FK pemilik tailor di public.products -> profiles.id

const WAITING_CUSTOMER_STATUS = "waiting_customer";
const WAITING_CUSTOMER_STEP = 0; // belum masuk Antrean Produksi sebelum disetujui customer
const REJECTED_ORDER_STATUS = "rejected";
const TOTAL_PROGRESS_STEPS = 10;

const ORDER_COLUMNS =
  "id, customer_id, product_id, reference_image_url, status, total_price, note, tailor_note, order_date, current_step";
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
  if (value === null || value === undefined || value === "") {
    return fallback;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.round(num);
  return `Rp ${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
};

const toIntegerPriceString = (value) => {
  if (value === null || value === undefined || value === "") return "";
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return "";
  return String(Math.round(num));
};

const formatDateTimeShort = (isoString, language = "id") => {
  if (!isoString) return "-";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "-";
  const day = date.getDate();
  const months = MONTHS[language] || MONTHS.id;
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${day} ${month} ${year}, ${hh}:${mm}`;
};

const getInitials = (name) => {
  if (!name || name === "-") return "C";
  const parts = name.trim().split(/\s+/);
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

const getSafeStep = (step) => {
  const num = Number(step);
  if (!Number.isFinite(num) || num < 1) return 1;
  return Math.min(Math.round(num), TOTAL_PROGRESS_STEPS);
};

// Sinkron dengan CHECK constraint orders_status_check di Supabase
const getStatusForStep = (step) => {
  if (step <= 1) return "approved";
  if (step >= TOTAL_PROGRESS_STEPS) return "completed";
  return "in_progress";
};

const getStatusMeta = (status, t) => {
  const s = String(status || "").toLowerCase();
  if (s === "pending") {
    return {
      label: t("orderApproval.statusPending"),
      bg: "#FFF3E0",
      color: "#B26A00",
      group: "pending",
    };
  }
  if (s === "waiting_customer") {
    return {
      label: t("orderApproval.statusWaitingCustomer"),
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
      label: t("orderApproval.statusCancelledByCustomer"),
      bg: "#F3F4F6",
      color: "#6B7280",
      group: "rejected",
    };
  }
  if (["rejected", "declined", "ditolak"].includes(s)) {
    return {
      label: t("status.rejected"),
      bg: "#FDECEE",
      color: "#B22031",
      group: "rejected",
    };
  }
  return {
    label: status
      ? String(status)
          .replace(/_/g, " ")
          .replace(/\b\w/g, (ch) => ch.toUpperCase())
      : "-",
    bg: "#F3EBEF",
    color: "#642D40",
    group: "other",
  };
};

export default function OrderApprovalScreen({ navigation, route }) {
  const { language, t, tc } = useLanguage();
  const tRef = useRef(t);
  tRef.current = t;

  const [userData, setUserData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [activeTab, setActiveTab] = useState(
    route?.params?.initialTab || "pending",
  );
  const [searchQuery, setSearchQuery] = useState("");

  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal Detail, Penawaran/Revisi Harga & Update Progres 10 Tahap
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [priceInput, setPriceInput] = useState("");
  const [tailorNote, setTailorNote] = useState("");
  const [loadingMeasurement, setLoadingMeasurement] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(null); // "offer" | "revise" | "reject" | "step" | "note" | null

  const activeOrderIdRef = useRef(null);
  const skipInitialFocusRef = useRef(true);
  const canGoBack =
    navigation?.getState?.()?.type === "stack" &&
    Boolean(navigation?.canGoBack?.());

  const tabs = useMemo(
    () => [
      { key: "pending", label: t("orderApproval.tabPending") },
      { key: "waiting_customer", label: t("orderApproval.tabWaitingCustomer") },
      { key: "active", label: t("orderApproval.tabActive") },
      { key: "completed", label: t("orderApproval.tabCompleted") },
      { key: "rejected", label: t("orderApproval.tabRejected") },
      { key: "all", label: t("common.all") },
    ],
    [t],
  );

  useEffect(() => {
    if (route?.params?.initialTab) {
      setActiveTab(route.params.initialTab);
    }
  }, [route?.params?.initialTab]);

  const loadOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setInitialLoading(true);

    try {
      const sessionRaw = await AsyncStorage.getItem("userSession");
      if (!sessionRaw) {
        setUserData(null);
        setOrders([]);
        return;
      }

      const session = JSON.parse(sessionRaw);
      setUserData(session);
      if (!session?.id) {
        setOrders([]);
        return;
      }

      // 1. Ambil seluruh produk milik tailor yang login (profiles.id -> products.id_user)
      const { data: myProducts, error: productsError } = await supabase
        .from("products")
        .select("*")
        .eq(PRODUCT_TAILOR_FK, session.id);

      if (productsError) throw productsError;

      const productMap = new Map();
      const productIds = [];
      (myProducts || []).forEach((rawProd) => {
        const normalized = normalizeProduct(rawProd);
        if (!normalized.id) return;
        productMap.set(normalized.id, normalized);
        productIds.push(normalized.id);
      });

      if (productIds.length === 0) {
        setOrders([]);
        return;
      }

      // 2. Ambil semua pesanan untuk produk milik tailor ini
      const { data: ordersData, error: ordersError } = await supabase
        .from("orders")
        .select(ORDER_COLUMNS)
        .in("product_id", productIds)
        .order("order_date", { ascending: false });

      if (ordersError) throw ordersError;

      if (!ordersData || ordersData.length === 0) {
        setOrders([]);
        return;
      }

      // 3. Ambil profil (tanpa kolom password) & ukuran tubuh customer secara paralel
      const customerIds = Array.from(
        new Set(ordersData.map((o) => o.customer_id).filter(Boolean)),
      );

      const profileMap = new Map();
      const measurementMap = new Map();

      if (customerIds.length > 0) {
        const [profilesRes, measurementsRes] = await Promise.all([
          supabase
            .from("profiles")
            .select(PROFILE_COLUMNS)
            .in("id", customerIds),
          supabase
            .from("measurements")
            .select(MEASUREMENT_COLUMNS)
            .in("user_id", customerIds),
        ]);

        if (profilesRes.error) {
          console.warn(
            "Load customer profiles warning:",
            profilesRes.error.message,
          );
        } else {
          (profilesRes.data || []).forEach((p) => {
            profileMap.set(p.id, p);
          });
        }

        if (measurementsRes.error) {
          console.warn(
            "Load customer measurements warning:",
            measurementsRes.error.message,
          );
        } else {
          (measurementsRes.data || []).forEach((m) => {
            if (!measurementMap.has(m.user_id)) {
              measurementMap.set(m.user_id, m);
            }
          });
        }
      }

      // 4. Gabungkan menjadi daftar antrean lengkap
      const merged = ordersData.map((order) => ({
        ...order,
        product: productMap.get(order.product_id) || null,
        customer: profileMap.get(order.customer_id) || {
          id: order.customer_id,
          name: "",
          email: "-",
          phone_number: "",
          avatar_url: null,
        },
        measurement: measurementMap.get(order.customer_id) || null,
      }));

      setOrders(merged);

      setSelectedOrder((prev) => {
        if (!prev) return null;
        return merged.find((item) => item.id === prev.id) || prev;
      });
    } catch (err) {
      const msg = err?.message || tRef.current("orderApproval.loadErrorDesc");
      const isColumnError =
        msg.toLowerCase().includes("does not exist") ||
        msg.toLowerCase().includes("could not find");
      Alert.alert(
        tRef.current("orderApproval.loadErrorTitle"),
        isColumnError
          ? tRef.current("orderApproval.loadErrorColumnHint", { msg })
          : msg,
      );
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders(false);
  }, [loadOrders]);

  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    const unsubscribe = navigation.addListener("focus", () => {
      if (skipInitialFocusRef.current) {
        skipInitialFocusRef.current = false;
        return;
      }
      loadOrders(true);
    });
    return unsubscribe;
  }, [navigation, loadOrders]);

  const tabCounts = useMemo(() => {
    const counts = {
      pending: 0,
      waiting_customer: 0,
      active: 0,
      completed: 0,
      rejected: 0,
      all: orders.length,
    };
    orders.forEach((order) => {
      const group = getStatusMeta(order.status, t).group;
      if (counts[group] !== undefined) counts[group] += 1;
    });
    return counts;
  }, [orders, t]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (activeTab !== "all") {
        const group = getStatusMeta(order.status, t).group;
        if (group !== activeTab) return false;
      }
      if (!q) return true;
      const customerName = (order.customer?.name || "").toLowerCase();
      const customerPhone = (order.customer?.phone_number || "").toLowerCase();
      const productName = (order.product?.name || "").toLowerCase();
      const noteText = (order.note || "").toLowerCase();
      const tailorNoteText = (order.tailor_note || "").toLowerCase();
      return (
        customerName.includes(q) ||
        customerPhone.includes(q) ||
        productName.includes(q) ||
        noteText.includes(q) ||
        tailorNoteText.includes(q)
      );
    });
  }, [orders, activeTab, searchQuery, t]);

  const handleOpenReview = async (order) => {
    activeOrderIdRef.current = order.id;
    setSelectedOrder(order);
    const defaultPrice =
      order.total_price !== null && order.total_price !== undefined
        ? order.total_price
        : order.product?.price;
    setPriceInput(toIntegerPriceString(defaultPrice));
    setTailorNote(order.tailor_note || "");
    setSubmittingAction(null);
    setModalVisible(true);

    if (!order.customer_id) return;

    // Muat ulang ukuran terbaru supaya sinkron jika customer baru mengedit profil
    setLoadingMeasurement(true);
    try {
      const { data, error } = await supabase
        .from("measurements")
        .select(MEASUREMENT_COLUMNS)
        .eq("user_id", order.customer_id)
        .limit(1);

      if (error) {
        console.warn("Refresh measurement error:", error.message);
        return;
      }

      const freshMeasurement =
        Array.isArray(data) && data.length > 0 ? data[0] : null;

      if (activeOrderIdRef.current === order.id) {
        setSelectedOrder((prev) =>
          prev && prev.id === order.id
            ? { ...prev, measurement: freshMeasurement }
            : prev,
        );
      }

      setOrders((prev) =>
        prev.map((item) =>
          item.customer_id === order.customer_id
            ? { ...item, measurement: freshMeasurement }
            : item,
        ),
      );
    } catch (_) {
      // Tetap gunakan data ukuran dari cache list jika refresh gagal
    } finally {
      if (activeOrderIdRef.current === order.id) {
        setLoadingMeasurement(false);
      }
    }
  };

  const handleCloseModal = () => {
    if (submittingAction) return;
    activeOrderIdRef.current = null;
    setModalVisible(false);
    setSelectedOrder(null);
    setPriceInput("");
    setTailorNote("");
    setLoadingMeasurement(false);
  };

  // --- AKSI 1: KIRIM PENAWARAN HARGA (pending -> waiting_customer) ---
  const executeSendOffer = async (order, confirmedPrice, trimmedNote) => {
    setSubmittingAction("offer");
    try {
      const updatePayload = {
        status: WAITING_CUSTOMER_STATUS,
        total_price: confirmedPrice,
        current_step: WAITING_CUSTOMER_STEP,
        tailor_note: trimmedNote || null,
      };

      const { data, error } = await supabase
        .from("orders")
        .update(updatePayload)
        .eq("id", order.id)
        .ilike("status", "pending")
        .select(ORDER_COLUMNS);

      if (error) throw error;

      if (!data || data.length === 0) {
        Alert.alert(
          t("orderApproval.statusChangedTitle"),
          t("orderApproval.statusChangedDesc"),
        );
        handleCloseModal();
        loadOrders(true);
        return;
      }

      const updatedRow = data[0];
      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id
            ? {
                ...item,
                status: updatedRow.status,
                total_price: updatedRow.total_price,
                current_step: updatedRow.current_step,
                tailor_note: updatedRow.tailor_note,
              }
            : item,
        ),
      );

      activeOrderIdRef.current = null;
      setModalVisible(false);
      setSelectedOrder(null);
      setPriceInput("");
      setTailorNote("");

      Alert.alert(
        t("orderApproval.offerSentTitle"),
        t("orderApproval.offerSentBody", {
          price: formatRupiah(confirmedPrice, t("orderApproval.priceUnset")),
          product: order.product?.name || t("common.defaultProduct"),
          customer: order.customer?.name || t("orderApproval.defaultCustomer"),
        }),
      );
    } catch (err) {
      Alert.alert(
        t("orderApproval.offerFailTitle"),
        err?.message || t("orderApproval.offerFailDesc"),
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleSendOfferPress = () => {
    if (!selectedOrder || submittingAction) return;
    Keyboard.dismiss();

    const cleaned = priceInput.replace(/[^0-9]/g, "");
    const parsedPrice = cleaned ? Number(cleaned) : 0;

    if (!cleaned || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      Alert.alert(
        t("orderApproval.offerPriceRequiredTitle"),
        t("orderApproval.offerPriceRequiredDesc"),
      );
      return;
    }

    const trimmedNote = tailorNote.trim();
    const notePreview = trimmedNote
      ? t("orderApproval.offerNotePreview", { note: trimmedNote })
      : "";

    const measCount = countFilledMeasurements(selectedOrder.measurement);
    const measWarning =
      measCount === 0
        ? t("orderApproval.offerMeasEmptyWarning")
        : measCount < MEASUREMENT_KEYS.length
          ? t("orderApproval.offerMeasPartialWarning", {
              filled: measCount,
              total: MEASUREMENT_KEYS.length,
            })
          : "";

    Alert.alert(
      t("orderApproval.offerConfirmTitle"),
      t("orderApproval.offerConfirmBody", {
        product: selectedOrder.product?.name || t("common.defaultProduct"),
        customer:
          selectedOrder.customer?.name || t("orderApproval.defaultCustomer"),
        price: formatRupiah(parsedPrice, t("orderApproval.priceUnset")),
        notePreview,
        measWarning,
      }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("orderApproval.sendOfferBtn"),
          onPress: () =>
            executeSendOffer(selectedOrder, parsedPrice, trimmedNote),
        },
      ],
    );
  };

  // --- AKSI 1B: REVISI HARGA HASIL NEGO WA (tetap di waiting_customer) ---
  const executeReviseOffer = async (order, revisedPrice, trimmedNote) => {
    setSubmittingAction("revise");
    try {
      const { data, error } = await supabase
        .from("orders")
        .update({
          total_price: revisedPrice,
          tailor_note: trimmedNote || null,
          current_step: WAITING_CUSTOMER_STEP,
        })
        .eq("id", order.id)
        .ilike("status", WAITING_CUSTOMER_STATUS)
        .select(ORDER_COLUMNS);

      if (error) throw error;

      if (!data || data.length === 0) {
        Alert.alert(
          t("orderApproval.statusChangedTitle"),
          t("orderApproval.statusChangedReviseDesc"),
        );
        handleCloseModal();
        loadOrders(true);
        return;
      }

      const updatedRow = data[0];
      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id
            ? {
                ...item,
                status: updatedRow.status,
                total_price: updatedRow.total_price,
                current_step: updatedRow.current_step,
                tailor_note: updatedRow.tailor_note,
              }
            : item,
        ),
      );

      activeOrderIdRef.current = null;
      setModalVisible(false);
      setSelectedOrder(null);
      setPriceInput("");
      setTailorNote("");

      Alert.alert(
        t("orderApproval.reviseSavedTitle"),
        t("orderApproval.reviseSavedBody", {
          product: order.product?.name || t("common.defaultProduct"),
          price: formatRupiah(revisedPrice, t("orderApproval.priceUnset")),
          customer: order.customer?.name || t("orderApproval.defaultCustomer"),
        }),
      );
    } catch (err) {
      Alert.alert(
        t("orderApproval.reviseFailTitle"),
        err?.message || t("orderApproval.reviseFailDesc"),
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleReviseOfferPress = () => {
    if (!selectedOrder || submittingAction) return;
    Keyboard.dismiss();

    const cleaned = priceInput.replace(/[^0-9]/g, "");
    const parsedPrice = cleaned ? Number(cleaned) : 0;

    if (!cleaned || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      Alert.alert(
        t("orderApproval.invalidPriceTitle"),
        t("orderApproval.invalidPriceDesc"),
      );
      return;
    }

    const trimmedNote = tailorNote.trim();
    const oldPrice =
      selectedOrder.total_price !== null &&
      selectedOrder.total_price !== undefined
        ? Math.round(Number(selectedOrder.total_price))
        : null;
    const oldNote = (selectedOrder.tailor_note || "").trim();

    if (oldPrice === parsedPrice && oldNote === trimmedNote) {
      Alert.alert(
        t("orderApproval.noChangeTitle"),
        t("orderApproval.noChangeDesc"),
      );
      return;
    }

    const priceChange =
      oldPrice !== null && oldPrice !== parsedPrice
        ? t("orderApproval.priceChangeDiff", {
            oldPrice: formatRupiah(oldPrice, t("orderApproval.priceUnset")),
            newPrice: formatRupiah(parsedPrice, t("orderApproval.priceUnset")),
          })
        : t("orderApproval.priceChangeSame", {
            price: formatRupiah(parsedPrice, t("orderApproval.priceUnset")),
          });
    const notePreview = trimmedNote
      ? t("orderApproval.offerNotePreview", { note: trimmedNote })
      : "";

    Alert.alert(
      t("orderApproval.reviseConfirmTitle"),
      t("orderApproval.reviseConfirmBody", {
        product: selectedOrder.product?.name || t("common.defaultProduct"),
        customer:
          selectedOrder.customer?.name || t("orderApproval.defaultCustomer"),
        priceChange,
        notePreview,
      }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("orderApproval.reviseConfirmYes"),
          onPress: () =>
            executeReviseOffer(selectedOrder, parsedPrice, trimmedNote),
        },
      ],
    );
  };

  // --- AKSI 2: TOLAK ORDER (pending / waiting_customer -> rejected, alasan wajib) ---
  const executeReject = async (order, reason) => {
    setSubmittingAction("reject");
    try {
      const { data, error } = await supabase
        .from("orders")
        .update({
          status: REJECTED_ORDER_STATUS,
          current_step: 0,
          tailor_note: reason,
        })
        .eq("id", order.id)
        .in("status", ["pending", WAITING_CUSTOMER_STATUS])
        .select(ORDER_COLUMNS);

      if (error) throw error;

      if (!data || data.length === 0) {
        Alert.alert(
          t("orderApproval.statusChangedTitle"),
          t("orderApproval.statusChangedDesc"),
        );
        handleCloseModal();
        loadOrders(true);
        return;
      }

      const updatedRow = data[0];
      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id
            ? {
                ...item,
                status: updatedRow.status,
                current_step: updatedRow.current_step,
                tailor_note: updatedRow.tailor_note,
              }
            : item,
        ),
      );

      activeOrderIdRef.current = null;
      setModalVisible(false);
      setSelectedOrder(null);
      setPriceInput("");
      setTailorNote("");

      Alert.alert(
        t("orderApproval.rejectSuccessTitle"),
        t("orderApproval.rejectSuccessBody", {
          product: order.product?.name || t("common.defaultProduct"),
          customer: order.customer?.name || t("orderApproval.defaultCustomer"),
        }),
      );
    } catch (err) {
      Alert.alert(
        t("orderApproval.rejectFailTitle"),
        err?.message || t("orderApproval.rejectFailDesc"),
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleRejectPress = () => {
    if (!selectedOrder || submittingAction) return;
    Keyboard.dismiss();

    const trimmedReason = tailorNote.trim();
    if (!trimmedReason) {
      Alert.alert(
        t("orderApproval.rejectReasonRequiredTitle"),
        t("orderApproval.rejectReasonRequiredDesc"),
      );
      return;
    }

    Alert.alert(
      t("orderApproval.rejectConfirmTitle"),
      t("orderApproval.rejectConfirmBody", {
        product: selectedOrder.product?.name || t("common.defaultProduct"),
        customer:
          selectedOrder.customer?.name || t("orderApproval.defaultCustomer"),
        reason: trimmedReason,
      }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("orderApproval.rejectConfirmYes"),
          style: "destructive",
          onPress: () => executeReject(selectedOrder, trimmedReason),
        },
      ],
    );
  };

  // --- AKSI 3: UPDATE TAHAP PRODUKSI (Step 1–10 untuk pesanan Dikerjakan) ---
  const executeUpdateStep = async (order, targetStep) => {
    setSubmittingAction("step");
    Keyboard.dismiss();
    try {
      const nextStatus = getStatusForStep(targetStep);
      const trimmedNote = tailorNote.trim();

      const { data, error } = await supabase
        .from("orders")
        .update({
          current_step: targetStep,
          status: nextStatus,
          tailor_note: trimmedNote || null,
        })
        .eq("id", order.id)
        .in("status", ["approved", "in_progress"])
        .select(ORDER_COLUMNS);

      if (error) throw error;

      if (!data || data.length === 0) {
        Alert.alert(
          t("orderApproval.statusChangedTitle"),
          t("orderApproval.statusChangedStepDesc"),
        );
        handleCloseModal();
        loadOrders(true);
        return;
      }

      const updatedRow = data[0];

      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id
            ? {
                ...item,
                status: updatedRow.status,
                current_step: updatedRow.current_step,
                tailor_note: updatedRow.tailor_note,
              }
            : item,
        ),
      );

      setSelectedOrder((prev) =>
        prev && prev.id === order.id
          ? {
              ...prev,
              status: updatedRow.status,
              current_step: updatedRow.current_step,
              tailor_note: updatedRow.tailor_note,
            }
          : prev,
      );

      setTailorNote(updatedRow.tailor_note || "");

      const stepLabel = t(`steps.${targetStep}`);
      if (targetStep >= TOTAL_PROGRESS_STEPS) {
        Alert.alert(
          t("orderApproval.orderCompletedTitle"),
          t("orderApproval.orderCompletedBody", {
            product: order.product?.name || t("common.defaultProduct"),
            step: stepLabel,
          }),
        );
      } else {
        Alert.alert(
          t("orderApproval.stepUpdatedTitle"),
          t("orderApproval.stepUpdatedBody", {
            current: targetStep,
            total: TOTAL_PROGRESS_STEPS,
            step: stepLabel,
          }),
        );
      }
    } catch (err) {
      Alert.alert(
        t("orderApproval.stepFailTitle"),
        err?.message || t("orderApproval.stepFailDesc"),
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleSelectStep = (targetStep) => {
    if (!selectedOrder || submittingAction) return;
    const currentStep = getSafeStep(selectedOrder.current_step);
    if (targetStep === currentStep) return;

    const targetLabel = t(`steps.${targetStep}`);
    const currentLabel = t(`steps.${currentStep}`);
    const isCompleting = targetStep >= TOTAL_PROGRESS_STEPS;
    const isReverting = targetStep < currentStep;

    const title = isCompleting
      ? t("orderApproval.completeConfirmTitle")
      : isReverting
        ? t("orderApproval.revertConfirmTitle")
        : t("orderApproval.updateStepConfirmTitle");

    const message = isCompleting
      ? t("orderApproval.completeConfirmBody", {
          product: selectedOrder.product?.name || t("common.defaultProduct"),
          target: targetStep,
          total: TOTAL_PROGRESS_STEPS,
          targetLabel,
        })
      : t("orderApproval.updateStepConfirmBody", {
          current: currentStep,
          currentLabel,
          target: targetStep,
          targetLabel,
        });

    Alert.alert(title, message, [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: isCompleting
          ? t("orderApproval.completeConfirmYes")
          : t("orderApproval.updateStepConfirmYes"),
        onPress: () => executeUpdateStep(selectedOrder, targetStep),
      },
    ]);
  };

  // --- AKSI 4: SIMPAN CATATAN PROGRES SAJA (tanpa mengubah step) ---
  const handleSaveProgressNoteOnly = async () => {
    if (!selectedOrder || submittingAction) return;
    Keyboard.dismiss();
    const trimmedNote = tailorNote.trim();

    setSubmittingAction("note");
    try {
      const { data, error } = await supabase
        .from("orders")
        .update({ tailor_note: trimmedNote || null })
        .eq("id", selectedOrder.id)
        .in("status", ["approved", "in_progress"])
        .select(ORDER_COLUMNS);

      if (error) throw error;

      if (!data || data.length === 0) {
        Alert.alert(
          t("orderApproval.statusChangedTitle"),
          t("orderApproval.statusChangedSimpleDesc"),
        );
        handleCloseModal();
        loadOrders(true);
        return;
      }

      const updatedRow = data[0];
      setOrders((prev) =>
        prev.map((item) =>
          item.id === selectedOrder.id
            ? { ...item, tailor_note: updatedRow.tailor_note }
            : item,
        ),
      );
      setSelectedOrder((prev) =>
        prev && prev.id === selectedOrder.id
          ? { ...prev, tailor_note: updatedRow.tailor_note }
          : prev,
      );
      setTailorNote(updatedRow.tailor_note || "");
      Alert.alert(
        t("orderApproval.noteSavedTitle"),
        t("orderApproval.noteSavedDesc"),
      );
    } catch (err) {
      Alert.alert(
        t("orderApproval.noteFailTitle"),
        err?.message || t("orderApproval.noteFailDesc"),
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleCallCustomer = async (phoneNumber) => {
    const cleaned = (phoneNumber || "").replace(/[^0-9+]/g, "");
    if (!cleaned) return;
    try {
      await Linking.openURL(`tel:${cleaned}`);
    } catch (_) {
      Alert.alert(
        t("orderApproval.customerContactTitle"),
        t("common.phoneLabel", { phone: phoneNumber }),
      );
    }
  };

  const renderOrderCard = ({ item }) => {
    const statusMeta = getStatusMeta(item.status, t);
    const isPending = statusMeta.group === "pending";
    const isWaitingCustomer = statusMeta.group === "waiting_customer";
    const isActive = statusMeta.group === "active";
    const isCompleted = statusMeta.group === "completed";
    const isRejected = ["rejected", "declined", "ditolak"].includes(
      String(item.status || "").toLowerCase(),
    );
    const filledCount = countFilledMeasurements(item.measurement);
    const totalMeas = MEASUREMENT_KEYS.length;
    const isMeasComplete = filledCount === totalMeas;

    const safeStep = getSafeStep(item.current_step);
    const stepLabel = t(`steps.${safeStep}`);
    const progressPercent = Math.round((safeStep / TOTAL_PROGRESS_STEPS) * 100);

    const previewSizes = item.measurement
      ? MEASUREMENT_KEYS.slice(0, 3)
          .filter((key) => {
            const v = item.measurement[key];
            return v !== null && v !== undefined && String(v).trim() !== "";
          })
          .map(
            (key) =>
              `${t(`orderApproval.measShortLabels.${key}`)} ${item.measurement[key]}`,
          )
      : [];

    const hasOrderPrice =
      item.total_price !== null && item.total_price !== undefined;
    const displayPrice = hasOrderPrice
      ? formatRupiah(item.total_price, t("orderApproval.priceUnset"))
      : item.product?.price !== null && item.product?.price !== undefined
        ? formatRupiah(item.product.price, t("orderApproval.priceUnset"))
        : t("orderApproval.priceNeedConfirm");

    const customerDisplayName =
      item.customer?.name || t("orderApproval.defaultCustomer");

    return (
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View
            style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}
          >
            <Text style={[styles.statusText, { color: statusMeta.color }]}>
              {statusMeta.label}
            </Text>
          </View>

          <Text style={styles.dateText}>
            {formatDateTimeShort(item.order_date, language)}
          </Text>
        </View>

        <View style={styles.productRow}>
          {item.product?.imageUrl ? (
            <Image
              source={{ uri: item.product.imageUrl }}
              style={styles.productThumb}
            />
          ) : (
            <View style={styles.productThumbFallback}>
              <Ionicons name="shirt-outline" size={26} color="#642D40" />
            </View>
          )}

          <View style={styles.productInfo}>
            {item.product?.category ? (
              <Text style={styles.productCategory} numberOfLines={1}>
                {tc(item.product.category)}
              </Text>
            ) : null}
            <Text style={styles.productName} numberOfLines={2}>
              {item.product?.name || t("common.defaultProduct")}
            </Text>
            <View style={styles.priceLine}>
              <Text style={styles.productPrice}>{displayPrice}</Text>
              {!hasOrderPrice && item.product?.price != null ? (
                <Text style={styles.priceHintTag}>
                  {t("orderApproval.catalogTag")}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.customerRow}>
          {item.customer?.avatar_url ? (
            <Image
              source={{ uri: item.customer.avatar_url }}
              style={styles.customerAvatar}
            />
          ) : (
            <View style={styles.customerAvatarFallback}>
              <Text style={styles.customerInitials}>
                {getInitials(customerDisplayName)}
              </Text>
            </View>
          )}

          <View style={styles.customerInfo}>
            <Text style={styles.customerName} numberOfLines={1}>
              {customerDisplayName}
            </Text>
            <Text style={styles.customerContact} numberOfLines={1}>
              {item.customer?.phone_number || item.customer?.email || "-"}
            </Text>
          </View>

          <View
            style={[
              styles.measBadge,
              isMeasComplete
                ? styles.measCompleteBg
                : filledCount > 0
                  ? styles.measPartialBg
                  : styles.measEmptyBg,
            ]}
          >
            <Text
              style={[
                styles.measBadgeText,
                isMeasComplete
                  ? styles.measCompleteText
                  : filledCount > 0
                    ? styles.measPartialText
                    : styles.measEmptyText,
              ]}
            >
              {isMeasComplete
                ? t("orderApproval.measComplete")
                : filledCount > 0
                  ? t("orderApproval.measPartial", {
                      filled: filledCount,
                      total: totalMeas,
                    })
                  : t("orderApproval.measEmpty")}
            </Text>
          </View>
        </View>

        {/* Progress Bar langsung terlihat pada kartu Dikerjakan & Selesai */}
        {(isActive || isCompleted) && (
          <View style={styles.cardProgressWrap}>
            <View style={styles.cardProgressHeader}>
              <Text style={styles.cardProgressStep}>{stepLabel}</Text>
              <Text style={styles.cardProgressCounter}>
                {t("orderApproval.stepCounter", {
                  current: safeStep,
                  total: TOTAL_PROGRESS_STEPS,
                })}
              </Text>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[styles.progressFill, { width: `${progressPercent}%` }]}
              />
            </View>
          </View>
        )}

        {previewSizes.length > 0 && (
          <View style={styles.sizePreviewRow}>
            <Ionicons
              name="resize-outline"
              size={14}
              color="#642D40"
              style={styles.inlineIcon}
            />
            <Text style={styles.sizePreviewText} numberOfLines={1}>
              {previewSizes.join("  •  ")} cm
            </Text>
          </View>
        )}

        {item.note ? (
          <View style={styles.notePreviewBox}>
            <Text style={styles.notePreviewText} numberOfLines={2}>
              {t("orderApproval.customerNote", { note: item.note })}
            </Text>
          </View>
        ) : null}

        {item.tailor_note ? (
          <View style={styles.notePreviewBox}>
            <Text
              style={[
                styles.tailorPreviewText,
                isRejected && { color: "#B22031" },
              ]}
              numberOfLines={2}
            >
              {isRejected
                ? t("orderApproval.rejectPrefix", { note: item.tailor_note })
                : t("orderApproval.tailorNotePrefix", {
                    note: item.tailor_note,
                  })}
            </Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[
            styles.cardActionBtn,
            !isPending && !isActive && styles.cardActionBtnSecondary,
          ]}
          onPress={() => handleOpenReview(item)}
          activeOpacity={0.8}
        >
          <Ionicons
            name={
              isPending
                ? "pricetag-outline"
                : isActive
                  ? "construct-outline"
                  : isWaitingCustomer
                    ? "create-outline"
                    : "eye-outline"
            }
            size={16}
            color={isPending || isActive ? "#FFF" : "#642D40"}
            style={styles.inlineIcon}
          />
          <Text
            style={[
              styles.cardActionText,
              !isPending && !isActive && styles.cardActionTextSecondary,
            ]}
          >
            {isPending
              ? t("orderApproval.actionPending")
              : isActive
                ? t("orderApproval.actionActive")
                : isWaitingCustomer
                  ? t("orderApproval.actionWaiting")
                  : t("orderApproval.actionDefault")}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderEmptyState = () => {
    if (searchQuery.trim() !== "") {
      return (
        <View style={styles.emptyState}>
          <Ionicons name="search-outline" size={52} color="#9CA3AF" />
          <Text style={styles.emptyTitle}>
            {t("orderApproval.searchEmptyTitle")}
          </Text>
          <Text style={styles.emptySubtitle}>
            {t("orderApproval.searchEmptySubtitle", { query: searchQuery })}
          </Text>
        </View>
      );
    }

    const emptyCopy = {
      pending: {
        icon: "time-outline",
        title: t("orderApproval.emptyPendingTitle"),
        subtitle: t("orderApproval.emptyPendingSub"),
      },
      waiting_customer: {
        icon: "hourglass-outline",
        title: t("orderApproval.emptyWaitingTitle"),
        subtitle: t("orderApproval.emptyWaitingSub"),
      },
      active: {
        icon: "cut-outline",
        title: t("orderApproval.emptyActiveTitle"),
        subtitle: t("orderApproval.emptyActiveSub"),
      },
      completed: {
        icon: "checkmark-done-circle-outline",
        title: t("orderApproval.emptyCompletedTitle"),
        subtitle: t("orderApproval.emptyCompletedSub"),
      },
      rejected: {
        icon: "close-circle-outline",
        title: t("orderApproval.emptyRejectedTitle"),
        subtitle: t("orderApproval.emptyRejectedSub"),
      },
      all: {
        icon: "receipt-outline",
        title: t("orderApproval.emptyAllTitle"),
        subtitle: t("orderApproval.emptyAllSub"),
      },
    };
    const info = emptyCopy[activeTab] || emptyCopy.all;

    return (
      <View style={styles.emptyState}>
        <Ionicons name={info.icon} size={56} color="#642D40" />
        <Text style={styles.emptyTitle}>{info.title}</Text>
        <Text style={styles.emptySubtitle}>{info.subtitle}</Text>
      </View>
    );
  };

  if (initialLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#642D40" />
          <Text style={styles.loadingText}>
            {t("orderApproval.loadingText")}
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
            {t("orderApproval.sessionMissingDesc")}
          </Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => loadOrders(false)}
            activeOpacity={0.8}
          >
            <Text style={styles.cardActionText}>
              {t("orderApproval.retryBtn")}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const selectedStatusMeta = selectedOrder
    ? getStatusMeta(selectedOrder.status, t)
    : null;
  const selectedIsPending = selectedStatusMeta?.group === "pending";
  const selectedIsWaitingCustomer =
    selectedStatusMeta?.group === "waiting_customer";
  const selectedIsActive = selectedStatusMeta?.group === "active";
  const selectedIsCompleted = selectedStatusMeta?.group === "completed";
  const selectedIsRejected = ["rejected", "declined", "ditolak"].includes(
    String(selectedOrder?.status || "").toLowerCase(),
  );
  const selectedFilledCount = countFilledMeasurements(
    selectedOrder?.measurement,
  );
  const parsedPreviewPrice = priceInput.replace(/[^0-9]/g, "");
  const catalogPrice = selectedOrder?.product?.price;

  const currentSafeStep = selectedOrder
    ? getSafeStep(selectedOrder.current_step)
    : 1;
  const nextStepNumber =
    currentSafeStep < TOTAL_PROGRESS_STEPS ? currentSafeStep + 1 : null;
  const hasNoteChanged =
    selectedOrder &&
    tailorNote.trim() !== (selectedOrder.tailor_note || "").trim();
  const selectedCustomerName =
    selectedOrder?.customer?.name || t("orderApproval.defaultCustomer");

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />

      <View style={styles.header}>
        <View style={styles.titleRow}>
          {canGoBack && (
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => navigation.goBack()}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-back" size={22} color="#642D40" />
            </TouchableOpacity>
          )}
          <Text style={styles.title}>{t("orderApproval.title")}</Text>
        </View>
        <Text style={styles.subtitle}>{t("orderApproval.subtitle")}</Text>

        {/* Tabs Filter Status */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            const count = tabCounts[tab.key] || 0;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => setActiveTab(tab.key)}
                activeOpacity={0.75}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {tab.label}
                </Text>
                <View
                  style={[
                    styles.tabCountBadge,
                    active && styles.tabCountBadgeActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.tabCountText,
                      active && styles.tabCountTextActive,
                    ]}
                  >
                    {count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {orders.length > 0 && (
          <View style={styles.searchWrap}>
            <Ionicons
              name="search-outline"
              size={18}
              color="#6B7280"
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              placeholder={t("orderApproval.searchPlaceholder")}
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
        data={filteredOrders}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderOrderCard}
        contentContainerStyle={[
          styles.listContent,
          filteredOrders.length === 0 && styles.listEmptyGrow,
        ]}
        ListEmptyComponent={renderEmptyState}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadOrders(true)}
            colors={["#642D40"]}
            tintColor="#642D40"
          />
        }
      />

      {/* Modal Detail, Penawaran/Revisi Harga & Update Progres 10 Tahap */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={handleCloseModal}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {selectedIsActive
                  ? t("orderApproval.modalTitleActive")
                  : selectedIsWaitingCustomer
                    ? t("orderApproval.modalTitleWaiting")
                    : t("orderApproval.modalTitleDefault")}
              </Text>
              <TouchableOpacity
                onPress={handleCloseModal}
                disabled={Boolean(submittingAction)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {selectedOrder && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.modalScroll}
              >
                <View style={styles.modalMetaBar}>
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: selectedStatusMeta.bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: selectedStatusMeta.color },
                      ]}
                    >
                      {selectedStatusMeta.label}
                    </Text>
                  </View>

                  <Text style={styles.dateText}>
                    {formatDateTimeShort(selectedOrder.order_date, language)}
                  </Text>
                </View>

                {/* SECTION PROGRES 10 TAHAP (khusus Dikerjakan & Selesai) */}
                {(selectedIsActive || selectedIsCompleted) && (
                  <View style={styles.sectionCard}>
                    <View style={styles.progressTitleRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sectionTitle}>
                          {t("orderApproval.progressTitle")}
                        </Text>
                        <Text style={styles.sectionCaption}>
                          {selectedIsCompleted
                            ? t("orderApproval.progressDoneSubtitle")
                            : t("orderApproval.progressActiveSubtitle")}
                        </Text>
                      </View>
                      <View style={styles.stepPill}>
                        <Text style={styles.stepPillText}>
                          {currentSafeStep}/{TOTAL_PROGRESS_STEPS}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.progressTrackModal}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${Math.round(
                              (currentSafeStep / TOTAL_PROGRESS_STEPS) * 100,
                            )}%`,
                          },
                        ]}
                      />
                    </View>

                    {/* Timeline 10 Tahap */}
                    <View style={styles.timelineWrap}>
                      {Array.from(
                        { length: TOTAL_PROGRESS_STEPS },
                        (_, index) => {
                          const stepNum = index + 1;
                          const label = t(`steps.${stepNum}`);
                          const isDone =
                            selectedIsCompleted || stepNum < currentSafeStep;
                          const isCurrent =
                            !selectedIsCompleted && stepNum === currentSafeStep;
                          const isLast = index === TOTAL_PROGRESS_STEPS - 1;

                          const RowWrapper = selectedIsActive
                            ? TouchableOpacity
                            : View;

                          return (
                            <RowWrapper
                              key={stepNum}
                              style={styles.timelineRow}
                              {...(selectedIsActive
                                ? {
                                    activeOpacity: 0.7,
                                    disabled:
                                      Boolean(submittingAction) || isCurrent,
                                    onPress: () => handleSelectStep(stepNum),
                                  }
                                : {})}
                            >
                              <View style={styles.timelineAxis}>
                                <View
                                  style={[
                                    styles.timelineDot,
                                    isDone && styles.timelineDotDone,
                                    isCurrent && styles.timelineDotCurrent,
                                  ]}
                                >
                                  {isDone ? (
                                    <Ionicons
                                      name="checkmark"
                                      size={13}
                                      color="#FFF"
                                    />
                                  ) : (
                                    <Text
                                      style={[
                                        styles.timelineDotNum,
                                        isCurrent &&
                                          styles.timelineDotNumCurrent,
                                      ]}
                                    >
                                      {stepNum}
                                    </Text>
                                  )}
                                </View>
                                {!isLast && (
                                  <View
                                    style={[
                                      styles.timelineLine,
                                      stepNum < currentSafeStep ||
                                      selectedIsCompleted
                                        ? styles.timelineLineDone
                                        : null,
                                    ]}
                                  />
                                )}
                              </View>

                              <View
                                style={[
                                  styles.timelineContent,
                                  isCurrent && styles.timelineContentCurrent,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.timelineLabel,
                                    isDone && styles.timelineLabelDone,
                                    isCurrent && styles.timelineLabelCurrent,
                                  ]}
                                >
                                  {label}
                                </Text>
                                {isCurrent ? (
                                  <Text style={styles.timelineHintCurrent}>
                                    {t("orderApproval.timelineCurrentHint")}
                                  </Text>
                                ) : selectedIsActive && !isDone ? (
                                  <Text style={styles.timelineHintTap}>
                                    {t("orderApproval.timelineTapJumpHint")}
                                  </Text>
                                ) : selectedIsActive && isDone ? (
                                  <Text style={styles.timelineHintTap}>
                                    {t("orderApproval.timelineTapCorrectHint")}
                                  </Text>
                                ) : null}
                              </View>
                            </RowWrapper>
                          );
                        },
                      )}
                    </View>

                    {/* Catatan Progres & Tombol Lanjut Tahap (hanya selama Dikerjakan) */}
                    {selectedIsActive && (
                      <View style={styles.progressActionBlock}>
                        <Text style={styles.tailorNoteLabel}>
                          {t("orderApproval.progressNoteLabel")}{" "}
                          <Text style={styles.requiredMark}>
                            {t("orderApproval.optionalTag")}
                          </Text>
                        </Text>
                        <TextInput
                          style={styles.tailorNoteInput}
                          placeholder={t(
                            "orderApproval.progressNotePlaceholder",
                          )}
                          placeholderTextColor="#9CA3AF"
                          value={tailorNote}
                          onChangeText={setTailorNote}
                          multiline
                          numberOfLines={2}
                          textAlignVertical="top"
                          editable={!submittingAction}
                        />

                        {hasNoteChanged && (
                          <TouchableOpacity
                            style={[
                              styles.saveNoteOnlyBtn,
                              submittingAction && styles.btnDisabled,
                            ]}
                            onPress={handleSaveProgressNoteOnly}
                            disabled={Boolean(submittingAction)}
                            activeOpacity={0.8}
                          >
                            {submittingAction === "note" ? (
                              <ActivityIndicator size="small" color="#642D40" />
                            ) : (
                              <Text style={styles.saveNoteOnlyText}>
                                {t("orderApproval.saveNoteOnlyBtn")}
                              </Text>
                            )}
                          </TouchableOpacity>
                        )}

                        {nextStepNumber && (
                          <TouchableOpacity
                            style={[
                              styles.nextStepBtn,
                              submittingAction && styles.btnDisabled,
                            ]}
                            onPress={() => handleSelectStep(nextStepNumber)}
                            disabled={Boolean(submittingAction)}
                            activeOpacity={0.8}
                          >
                            {submittingAction === "step" ? (
                              <ActivityIndicator size="small" color="#FFF" />
                            ) : (
                              <>
                                <Ionicons
                                  name="arrow-forward-circle-outline"
                                  size={18}
                                  color="#FFF"
                                  style={styles.inlineIcon}
                                />
                                <Text
                                  style={styles.nextStepBtnText}
                                  numberOfLines={1}
                                >
                                  {t("orderApproval.nextStepBtn", {
                                    step: t(`steps.${nextStepNumber}`),
                                  })}
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                )}

                {/* Produk Katalog */}
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>
                    {t("orderApproval.productSectionTitle")}
                  </Text>
                  <View style={styles.modalProductRow}>
                    {selectedOrder.product?.imageUrl ? (
                      <Image
                        source={{ uri: selectedOrder.product.imageUrl }}
                        style={styles.modalProductImg}
                      />
                    ) : (
                      <View style={styles.modalProductImgFallback}>
                        <Ionicons
                          name="shirt-outline"
                          size={32}
                          color="#642D40"
                        />
                      </View>
                    )}

                    <View style={styles.productInfo}>
                      {selectedOrder.product?.category ? (
                        <Text style={styles.productCategory}>
                          {tc(selectedOrder.product.category)}
                        </Text>
                      ) : null}
                      <Text style={styles.modalProductName}>
                        {selectedOrder.product?.name ||
                          t("common.defaultProduct")}
                      </Text>
                      <Text style={styles.catalogPriceLabel}>
                        {t("orderApproval.catalogPriceLabel")}
                        <Text style={styles.catalogPriceValue}>
                          {selectedOrder.product?.price != null
                            ? formatRupiah(
                                selectedOrder.product.price,
                                t("orderApproval.priceUnset"),
                              )
                            : t("orderApproval.priceUnset")}
                        </Text>
                      </Text>
                    </View>
                  </View>

                  {selectedOrder.product?.description ? (
                    <Text style={styles.productDesc}>
                      {selectedOrder.product.description}
                    </Text>
                  ) : null}

                  {selectedOrder.reference_image_url ? (
                    <View style={styles.legacyRefWrap}>
                      <Text style={styles.subLabel}>
                        {t("orderApproval.refPhotoLabel")}
                      </Text>
                      <Image
                        source={{ uri: selectedOrder.reference_image_url }}
                        style={styles.legacyRefImg}
                      />
                    </View>
                  ) : null}
                </View>

                {/* Info Customer & Catatan */}
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>
                    {t("orderApproval.customerSectionTitle")}
                  </Text>

                  <View style={styles.modalCustomerRow}>
                    {selectedOrder.customer?.avatar_url ? (
                      <Image
                        source={{ uri: selectedOrder.customer.avatar_url }}
                        style={styles.modalAvatar}
                      />
                    ) : (
                      <View style={styles.modalAvatarFallback}>
                        <Text style={styles.modalAvatarInitials}>
                          {getInitials(selectedCustomerName)}
                        </Text>
                      </View>
                    )}

                    <View style={styles.customerInfo}>
                      <Text style={styles.modalCustomerName}>
                        {selectedCustomerName}
                      </Text>
                      <Text style={styles.customerContact}>
                        {selectedOrder.customer?.email || "-"}
                      </Text>
                      <Text style={styles.customerContact}>
                        {selectedOrder.customer?.phone_number ||
                          t("orderApproval.phoneMissing")}
                      </Text>
                    </View>
                  </View>

                  {selectedOrder.customer?.phone_number ? (
                    <TouchableOpacity
                      style={styles.callButton}
                      onPress={() =>
                        handleCallCustomer(selectedOrder.customer.phone_number)
                      }
                      activeOpacity={0.75}
                    >
                      <Ionicons
                        name="call"
                        size={14}
                        color="#642D40"
                        style={styles.inlineIcon}
                      />
                      <Text style={styles.callButtonText}>
                        {t("orderApproval.callCustomerBtn")}
                      </Text>
                    </TouchableOpacity>
                  ) : null}

                  <View style={styles.orderNoteBox}>
                    <Text style={styles.subLabel}>
                      {t("orderApproval.orderNoteLabel")}
                    </Text>
                    <Text
                      style={
                        selectedOrder.note
                          ? styles.orderNoteText
                          : styles.emptyItalic
                      }
                    >
                      {selectedOrder.note || t("orderApproval.noCustomerNote")}
                    </Text>
                  </View>
                </View>

                {/* Ukuran Tubuh Customer */}
                <View style={styles.sectionCard}>
                  <View style={styles.measHeaderRow}>
                    <View>
                      <Text style={styles.sectionTitle}>
                        {t("orderApproval.measSectionTitle")}
                      </Text>
                      <Text style={styles.sectionCaption}>
                        {selectedOrder.measurement
                          ? t("orderApproval.measFilledCount", {
                              filled: selectedFilledCount,
                              total: MEASUREMENT_KEYS.length,
                            })
                          : t("orderApproval.measMissingCaption")}
                      </Text>
                    </View>

                    {loadingMeasurement && (
                      <ActivityIndicator size="small" color="#642D40" />
                    )}
                  </View>

                  {selectedOrder.measurement ? (
                    <View>
                      <View style={styles.measurementGrid}>
                        {MEASUREMENT_KEYS.map((key) => {
                          const rawVal = selectedOrder.measurement[key];
                          const hasVal =
                            rawVal !== null &&
                            rawVal !== undefined &&
                            String(rawVal).trim() !== "";
                          return (
                            <View key={key} style={styles.measurementTile}>
                              <Text
                                style={styles.measurementLabel}
                                numberOfLines={1}
                              >
                                {t(`orderApproval.measLabels.${key}`)}
                              </Text>
                              <Text
                                style={
                                  hasVal
                                    ? styles.measurementValue
                                    : styles.emptyItalic
                                }
                              >
                                {hasVal
                                  ? `${rawVal} cm`
                                  : t("orderApproval.notFilled")}
                              </Text>
                            </View>
                          );
                        })}
                      </View>

                      <View style={styles.measNotesBox}>
                        <Text style={styles.subLabel}>
                          {t("orderApproval.measNotesLabel")}
                        </Text>
                        <Text
                          style={
                            selectedOrder.measurement.notes
                              ? styles.orderNoteText
                              : styles.emptyItalic
                          }
                        >
                          {selectedOrder.measurement.notes ||
                            t("orderApproval.noMeasNotes")}
                        </Text>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.noMeasBox}>
                      <Ionicons
                        name="alert-circle-outline"
                        size={30}
                        color="#B26A00"
                      />
                      <Text style={styles.noMeasTitle}>
                        {t("orderApproval.noMeasTitle")}
                      </Text>
                      <Text style={styles.noMeasSubtitle}>
                        {t("orderApproval.noMeasSubtitle")}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Penawaran Harga (Pending), Revisi Harga (Waiting Customer), atau Ringkasan */}
                {selectedIsPending ? (
                  <View style={styles.sectionCard}>
                    <Text style={styles.sectionTitle}>
                      {t("orderApproval.offerSectionTitle")}
                    </Text>
                    <Text style={styles.priceInputHelp}>
                      {t("orderApproval.offerHelp")}
                    </Text>

                    <View style={styles.currencyInputWrap}>
                      <Text style={styles.currencyPrefix}>Rp</Text>
                      <TextInput
                        style={styles.currencyInput}
                        placeholder={t("orderApproval.pricePlaceholder")}
                        placeholderTextColor="#9CA3AF"
                        keyboardType="number-pad"
                        value={priceInput}
                        onChangeText={(v) =>
                          setPriceInput(v.replace(/[^0-9]/g, ""))
                        }
                        editable={!submittingAction}
                      />
                    </View>

                    <Text style={styles.pricePreviewText}>
                      {t("orderApproval.nominalLabel")}
                      <Text style={styles.pricePreviewBold}>
                        {parsedPreviewPrice
                          ? formatRupiah(
                              Number(parsedPreviewPrice),
                              t("orderApproval.priceUnset"),
                            )
                          : t("orderApproval.notFilled")}
                      </Text>
                    </Text>

                    {catalogPrice != null &&
                      toIntegerPriceString(catalogPrice) !== priceInput && (
                        <TouchableOpacity
                          style={styles.quickFillChip}
                          onPress={() =>
                            setPriceInput(toIntegerPriceString(catalogPrice))
                          }
                          disabled={Boolean(submittingAction)}
                        >
                          <Text style={styles.quickFillText}>
                            {t("orderApproval.useCatalogPrice", {
                              price: formatRupiah(
                                catalogPrice,
                                t("orderApproval.priceUnset"),
                              ),
                            })}
                          </Text>
                        </TouchableOpacity>
                      )}

                    <Text style={styles.tailorNoteLabel}>
                      {t("orderApproval.noteReasonLabel")}{" "}
                      <Text style={styles.requiredMark}>
                        {t("orderApproval.noteReasonRuleOffer")}
                      </Text>
                    </Text>
                    <TextInput
                      style={styles.tailorNoteInput}
                      placeholder={t(
                        "orderApproval.noteReasonPlaceholderOffer",
                      )}
                      placeholderTextColor="#9CA3AF"
                      value={tailorNote}
                      onChangeText={setTailorNote}
                      multiline
                      numberOfLines={3}
                      textAlignVertical="top"
                      editable={!submittingAction}
                    />

                    <View style={styles.decisionRow}>
                      <TouchableOpacity
                        style={[
                          styles.rejectButton,
                          submittingAction && styles.btnDisabled,
                        ]}
                        onPress={handleRejectPress}
                        disabled={Boolean(submittingAction)}
                        activeOpacity={0.8}
                      >
                        {submittingAction === "reject" ? (
                          <ActivityIndicator size="small" color="#B22031" />
                        ) : (
                          <>
                            <Ionicons
                              name="close-circle-outline"
                              size={18}
                              color="#B22031"
                              style={styles.inlineIcon}
                            />
                            <Text style={styles.rejectButtonText}>
                              {t("orderApproval.rejectBtn")}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.approveButton,
                          submittingAction && styles.btnDisabled,
                        ]}
                        onPress={handleSendOfferPress}
                        disabled={Boolean(submittingAction)}
                        activeOpacity={0.8}
                      >
                        {submittingAction === "offer" ? (
                          <ActivityIndicator size="small" color="#FFF" />
                        ) : (
                          <>
                            <Ionicons
                              name="send-outline"
                              size={16}
                              color="#FFF"
                              style={styles.inlineIcon}
                            />
                            <Text style={styles.approveButtonText}>
                              {t("orderApproval.sendOfferBtn")}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : selectedIsWaitingCustomer ? (
                  <View style={styles.sectionCard}>
                    <Text style={styles.sectionTitle}>
                      {t("orderApproval.reviseSectionTitle")}
                    </Text>

                    <View style={styles.reviseInfoBox}>
                      <View style={styles.reviseCurrentPriceRow}>
                        <Text style={styles.reviseCurrentPriceLabel}>
                          {t("orderApproval.reviseCurrentLabel")}
                        </Text>
                        <Text style={styles.reviseCurrentPriceValue}>
                          {formatRupiah(
                            selectedOrder.total_price,
                            t("orderApproval.priceUnset"),
                          )}
                        </Text>
                      </View>
                      <Text style={styles.reviseInfoText}>
                        {t("orderApproval.reviseInfo")}
                      </Text>
                    </View>

                    <View style={styles.currencyInputWrap}>
                      <Text style={styles.currencyPrefix}>Rp</Text>
                      <TextInput
                        style={styles.currencyInput}
                        placeholder={t("orderApproval.revisePricePlaceholder")}
                        placeholderTextColor="#9CA3AF"
                        keyboardType="number-pad"
                        value={priceInput}
                        onChangeText={(v) =>
                          setPriceInput(v.replace(/[^0-9]/g, ""))
                        }
                        editable={!submittingAction}
                      />
                    </View>

                    <Text style={styles.pricePreviewText}>
                      {t("orderApproval.newNominalLabel")}
                      <Text style={styles.pricePreviewBold}>
                        {parsedPreviewPrice
                          ? formatRupiah(
                              Number(parsedPreviewPrice),
                              t("orderApproval.priceUnset"),
                            )
                          : t("orderApproval.notFilled")}
                      </Text>
                    </Text>

                    {catalogPrice != null &&
                      toIntegerPriceString(catalogPrice) !== priceInput && (
                        <TouchableOpacity
                          style={styles.quickFillChip}
                          onPress={() =>
                            setPriceInput(toIntegerPriceString(catalogPrice))
                          }
                          disabled={Boolean(submittingAction)}
                        >
                          <Text style={styles.quickFillText}>
                            {t("orderApproval.useCatalogPrice", {
                              price: formatRupiah(
                                catalogPrice,
                                t("orderApproval.priceUnset"),
                              ),
                            })}
                          </Text>
                        </TouchableOpacity>
                      )}

                    <Text style={styles.tailorNoteLabel}>
                      {t("orderApproval.noteReasonLabel")}{" "}
                      <Text style={styles.requiredMark}>
                        {t("orderApproval.noteReasonRuleRevise")}
                      </Text>
                    </Text>
                    <TextInput
                      style={styles.tailorNoteInput}
                      placeholder={t(
                        "orderApproval.noteReasonPlaceholderRevise",
                      )}
                      placeholderTextColor="#9CA3AF"
                      value={tailorNote}
                      onChangeText={setTailorNote}
                      multiline
                      numberOfLines={3}
                      textAlignVertical="top"
                      editable={!submittingAction}
                    />

                    <View style={styles.decisionRow}>
                      <TouchableOpacity
                        style={[
                          styles.rejectButton,
                          submittingAction && styles.btnDisabled,
                        ]}
                        onPress={handleRejectPress}
                        disabled={Boolean(submittingAction)}
                        activeOpacity={0.8}
                      >
                        {submittingAction === "reject" ? (
                          <ActivityIndicator size="small" color="#B22031" />
                        ) : (
                          <>
                            <Ionicons
                              name="close-circle-outline"
                              size={18}
                              color="#B22031"
                              style={styles.inlineIcon}
                            />
                            <Text style={styles.rejectButtonText}>
                              {t("orderApproval.rejectBtn")}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.approveButton,
                          submittingAction && styles.btnDisabled,
                        ]}
                        onPress={handleReviseOfferPress}
                        disabled={Boolean(submittingAction)}
                        activeOpacity={0.8}
                      >
                        {submittingAction === "revise" ? (
                          <ActivityIndicator size="small" color="#FFF" />
                        ) : (
                          <>
                            <Ionicons
                              name="checkmark-circle-outline"
                              size={18}
                              color="#FFF"
                              style={styles.inlineIcon}
                            />
                            <Text style={styles.approveButtonText}>
                              {t("orderApproval.saveReviseBtn")}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <View style={styles.sectionCard}>
                    <View style={styles.finalPriceRow}>
                      <Text style={styles.finalPriceLabel}>
                        {selectedIsActive || selectedIsCompleted
                          ? t("orderApproval.agreedPriceLabel")
                          : t("orderApproval.recordedPriceLabel")}
                      </Text>
                      <Text style={styles.finalPriceValue}>
                        {formatRupiah(
                          selectedOrder.total_price,
                          t("orderApproval.priceUnset"),
                        )}
                      </Text>
                    </View>

                    {!selectedIsActive && selectedOrder.tailor_note ? (
                      <View
                        style={
                          selectedIsRejected
                            ? styles.rejectReasonCard
                            : styles.orderNoteBox
                        }
                      >
                        <Text
                          style={
                            selectedIsRejected
                              ? styles.rejectReasonTitle
                              : styles.subLabel
                          }
                        >
                          {selectedIsRejected
                            ? t("orderApproval.rejectionReasonTitle")
                            : t("orderApproval.tailorNoteTitle")}
                        </Text>
                        <Text
                          style={
                            selectedIsRejected
                              ? styles.rejectReasonText
                              : styles.orderNoteText
                          }
                        >
                          {selectedOrder.tailor_note}
                        </Text>
                      </View>
                    ) : null}

                    <TouchableOpacity
                      style={styles.closeDoneBtn}
                      onPress={handleCloseModal}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.approveButtonText}>
                        {t("orderApproval.closeBtn")}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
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
    paddingTop: 14,
    paddingBottom: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F3EBEF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#642D40",
  },
  subtitle: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 4,
    lineHeight: 18,
    paddingHorizontal: 18,
  },
  tabsRow: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 4,
  },
  tabPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 7,
    marginRight: 8,
  },
  tabPillActive: {
    backgroundColor: "#642D40",
    borderColor: "#642D40",
  },
  tabText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#4B5563",
  },
  tabTextActive: {
    color: "#FFF",
  },
  tabCountBadge: {
    backgroundColor: "#F3EBEF",
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginLeft: 6,
    minWidth: 20,
    alignItems: "center",
  },
  tabCountBadgeActive: {
    backgroundColor: "rgba(255,255,255,0.22)",
  },
  tabCountText: {
    fontSize: 11,
    fontWeight: "bold",
    color: "#642D40",
  },
  tabCountTextActive: {
    color: "#FFF",
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 12,
    marginTop: 10,
    marginHorizontal: 18,
    paddingHorizontal: 12,
  },
  searchIcon: { marginRight: 8 },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    color: "#1F2937",
  },
  clearBtn: { paddingLeft: 8, paddingVertical: 6 },
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 8,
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
    padding: 15,
    marginBottom: 13,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "bold",
  },
  dateText: {
    fontSize: 11,
    color: "#6B7280",
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  productThumb: {
    width: 66,
    height: 66,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
  },
  productThumbFallback: {
    width: 66,
    height: 66,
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
    fontSize: 10,
    fontWeight: "700",
    color: "#642D40",
    textTransform: "uppercase",
    marginBottom: 2,
  },
  productName: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#1F2937",
  },
  priceLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: 4,
  },
  productPrice: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#642D40",
  },
  priceHintTag: {
    fontSize: 11,
    color: "#6B7280",
    marginLeft: 6,
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F3F6",
    marginVertical: 12,
  },
  customerRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  customerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#642D40",
  },
  customerAvatarFallback: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#F3EBEF",
    justifyContent: "center",
    alignItems: "center",
  },
  customerInitials: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#642D40",
  },
  customerInfo: {
    flex: 1,
    marginLeft: 10,
    marginRight: 8,
  },
  customerName: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1F2937",
  },
  customerContact: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 1,
  },
  measBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  measCompleteBg: { backgroundColor: "#E8F5E9" },
  measPartialBg: { backgroundColor: "#FFF3E0" },
  measEmptyBg: { backgroundColor: "#F3F4F6" },
  measBadgeText: { fontSize: 11, fontWeight: "600" },
  measCompleteText: { color: "#2E7D32" },
  measPartialText: { color: "#B26A00" },
  measEmptyText: { color: "#6B7280" },
  cardProgressWrap: {
    marginTop: 12,
    backgroundColor: "#F5FBF5",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#DCEDD9",
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  cardProgressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  cardProgressStep: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#2E7D32",
    flex: 1,
    paddingRight: 8,
  },
  cardProgressCounter: {
    fontSize: 11,
    fontWeight: "600",
    color: "#4B5563",
  },
  progressTrack: {
    height: 7,
    backgroundColor: "#DCEFE0",
    borderRadius: 4,
    overflow: "hidden",
  },
  progressTrackModal: {
    height: 8,
    backgroundColor: "#E8F5E9",
    borderRadius: 4,
    overflow: "hidden",
    marginTop: 12,
    marginBottom: 14,
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#2E7D32",
    borderRadius: 4,
  },
  sizePreviewRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9F6F6",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 10,
  },
  sizePreviewText: {
    flex: 1,
    fontSize: 12,
    color: "#374151",
    fontWeight: "500",
  },
  notePreviewBox: {
    marginTop: 8,
  },
  notePreviewText: {
    fontSize: 12,
    color: "#4B5563",
    fontStyle: "italic",
    lineHeight: 17,
  },
  tailorPreviewText: {
    fontSize: 12,
    color: "#1565C0",
    fontWeight: "500",
    lineHeight: 17,
  },
  inlineIcon: {
    marginRight: 6,
  },
  cardActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#642D40",
    borderRadius: 11,
    paddingVertical: 11,
    marginTop: 12,
  },
  cardActionBtnSecondary: {
    backgroundColor: "#F3EBEF",
  },
  cardActionText: {
    color: "#FFF",
    fontWeight: "bold",
    fontSize: 13,
  },
  cardActionTextSecondary: {
    color: "#642D40",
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
  modalSheet: {
    backgroundColor: "#F9F6F6",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    height: "92%",
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFF",
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E9F2",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#642D40",
  },
  modalCloseBtn: {
    padding: 2,
  },
  modalScroll: {
    padding: 16,
    paddingBottom: 38,
  },
  modalMetaBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionCard: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E9F2",
    padding: 15,
    marginBottom: 13,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#642D40",
  },
  sectionCaption: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 2,
  },
  progressTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  stepPill: {
    backgroundColor: "#F3EBEF",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginLeft: 10,
  },
  stepPillText: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#642D40",
  },
  timelineWrap: {
    marginTop: 2,
  },
  timelineRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  timelineAxis: {
    width: 28,
    alignItems: "center",
    marginRight: 10,
  },
  timelineDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  timelineDotDone: {
    backgroundColor: "#2E7D32",
  },
  timelineDotCurrent: {
    backgroundColor: "#642D40",
  },
  timelineDotNum: {
    fontSize: 11,
    fontWeight: "bold",
    color: "#6B7280",
  },
  timelineDotNumCurrent: {
    color: "#FFF",
  },
  timelineLine: {
    width: 2,
    flex: 1,
    minHeight: 16,
    backgroundColor: "#E5E7EB",
    marginVertical: 2,
  },
  timelineLineDone: {
    backgroundColor: "#2E7D32",
  },
  timelineContent: {
    flex: 1,
    paddingTop: 2,
    paddingBottom: 14,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  timelineContentCurrent: {
    backgroundColor: "#F9F2F5",
    paddingVertical: 6,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#EBD6DE",
  },
  timelineLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#6B7280",
  },
  timelineLabelDone: {
    color: "#1F2937",
  },
  timelineLabelCurrent: {
    color: "#642D40",
    fontWeight: "bold",
  },
  timelineHintCurrent: {
    fontSize: 11,
    color: "#642D40",
    marginTop: 2,
  },
  timelineHintTap: {
    fontSize: 11,
    color: "#9CA3AF",
    marginTop: 1,
  },
  progressActionBlock: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F1F3F6",
  },
  saveNoteOnlyBtn: {
    alignSelf: "flex-start",
    backgroundColor: "#F3EBEF",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginTop: 10,
    minHeight: 36,
    justifyContent: "center",
  },
  saveNoteOnlyText: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#642D40",
  },
  nextStepBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2E7D32",
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginTop: 12,
    minHeight: 48,
  },
  nextStepBtnText: {
    color: "#FFF",
    fontWeight: "bold",
    fontSize: 14,
    flexShrink: 1,
  },
  modalProductRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },
  modalProductImg: {
    width: 78,
    height: 78,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
  },
  modalProductImgFallback: {
    width: 78,
    height: 78,
    borderRadius: 12,
    backgroundColor: "#F3EBEF",
    justifyContent: "center",
    alignItems: "center",
  },
  modalProductName: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#1F2937",
  },
  catalogPriceLabel: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 4,
  },
  catalogPriceValue: {
    color: "#642D40",
    fontWeight: "bold",
  },
  productDesc: {
    fontSize: 12,
    color: "#4B5563",
    lineHeight: 18,
    marginTop: 10,
  },
  legacyRefWrap: {
    marginTop: 12,
  },
  legacyRefImg: {
    width: "100%",
    height: 160,
    borderRadius: 10,
    backgroundColor: "#F3F4F6",
    marginTop: 6,
  },
  modalCustomerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },
  modalAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1.5,
    borderColor: "#642D40",
  },
  modalAvatarFallback: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#F3EBEF",
    justifyContent: "center",
    alignItems: "center",
  },
  modalAvatarInitials: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#642D40",
  },
  modalCustomerName: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#1F2937",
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
  callButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#642D40",
  },
  orderNoteBox: {
    backgroundColor: "#F9F6F6",
    borderRadius: 10,
    padding: 11,
    marginTop: 12,
  },
  rejectReasonCard: {
    backgroundColor: "#FDECEE",
    borderRadius: 10,
    padding: 11,
    marginTop: 12,
  },
  rejectReasonTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: "#B22031",
    marginBottom: 4,
  },
  rejectReasonText: {
    fontSize: 13,
    color: "#7A1622",
    lineHeight: 19,
  },
  subLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#642D40",
    marginBottom: 4,
  },
  orderNoteText: {
    fontSize: 13,
    color: "#374151",
    lineHeight: 19,
  },
  emptyItalic: {
    fontSize: 13,
    color: "#9CA3AF",
    fontStyle: "italic",
  },
  measHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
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
    padding: 11,
    marginBottom: 10,
  },
  measurementLabel: {
    fontSize: 11,
    color: "#6B7280",
    marginBottom: 3,
  },
  measurementValue: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#1F2937",
  },
  measNotesBox: {
    backgroundColor: "#F9F6F6",
    borderRadius: 10,
    padding: 11,
    marginTop: 2,
  },
  noMeasBox: {
    backgroundColor: "#FFF8EE",
    borderWidth: 1,
    borderColor: "#FFE0B2",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
  },
  noMeasTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#B26A00",
    marginTop: 6,
  },
  noMeasSubtitle: {
    fontSize: 12,
    color: "#7C4D00",
    textAlign: "center",
    marginTop: 4,
    lineHeight: 18,
  },
  priceInputHelp: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 4,
    marginBottom: 10,
    lineHeight: 18,
  },
  reviseInfoBox: {
    backgroundColor: "#F0F7FF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#BBDEFB",
    padding: 12,
    marginTop: 8,
    marginBottom: 12,
  },
  reviseCurrentPriceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  reviseCurrentPriceLabel: {
    fontSize: 12,
    color: "#1565C0",
    fontWeight: "600",
  },
  reviseCurrentPriceValue: {
    fontSize: 14,
    color: "#1565C0",
    fontWeight: "bold",
  },
  reviseInfoText: {
    fontSize: 12,
    color: "#1E3A5F",
    lineHeight: 17,
  },
  currencyInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  currencyPrefix: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#642D40",
    marginRight: 8,
  },
  currencyInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: "600",
    color: "#1F2937",
  },
  pricePreviewText: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 6,
  },
  pricePreviewBold: {
    color: "#642D40",
    fontWeight: "bold",
  },
  quickFillChip: {
    alignSelf: "flex-start",
    backgroundColor: "#F3EBEF",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 10,
  },
  quickFillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#642D40",
  },
  tailorNoteLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
    marginTop: 10,
    marginBottom: 6,
  },
  requiredMark: {
    fontSize: 11,
    fontWeight: "400",
    color: "#6B7280",
  },
  tailorNoteInput: {
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13,
    color: "#1F2937",
    minHeight: 74,
  },
  decisionRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 16,
  },
  rejectButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF",
    borderWidth: 1.5,
    borderColor: "#B22031",
    borderRadius: 12,
    paddingVertical: 13,
    marginRight: 10,
    minHeight: 48,
  },
  rejectButtonText: {
    color: "#B22031",
    fontWeight: "bold",
    fontSize: 14,
  },
  approveButton: {
    flex: 1.4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#642D40",
    borderRadius: 12,
    paddingVertical: 13,
    minHeight: 48,
  },
  approveButtonText: {
    color: "#FFF",
    fontWeight: "bold",
    fontSize: 14,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  finalPriceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  finalPriceLabel: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "500",
  },
  finalPriceValue: {
    fontSize: 16,
    color: "#642D40",
    fontWeight: "bold",
  },
  stepInfoText: {
    fontSize: 12,
    color: "#4B5563",
    marginTop: 8,
    lineHeight: 18,
  },
  closeDoneBtn: {
    backgroundColor: "#642D40",
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 14,
  },
});
