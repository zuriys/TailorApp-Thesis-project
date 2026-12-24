// import React, { useState, useEffect } from "react";
// import {
//   View,
//   Text,
//   TouchableOpacity,
//   StyleSheet,
//   SafeAreaView,
//   ScrollView,
//   ActivityIndicator,
//   Alert,
// } from "react-native";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import { Ionicons } from "@expo/vector-icons";
// import { supabase } from "../../config/supabase";

// const translations = {
//   en: {
//     dashboard: "Dashboard",
//     active: "Active",
//     welcome: "Welcome back,",
//     commissions: "COMMISSIONS",
//     suitsProgress: "Suits in Progress",
//     aiMatch: "AI DIRECT MATCH",
//     newInquiries: "New Client Inquiries",
//     queueTitle: "Immediate Production Queue",
//     uploadProduct: "+ Upload New Product Catalog",
//     noOrders: "No active production queue right now.",
//     switchLang: "ID / EN",
//     steps: [
//       "Order Received",
//       "Body Measurement",
//       "Design & Material Prep",
//       "Pattern Making",
//       "Fabric Cutting",
//       "Sewing Process",
//       "Garment Fitting",
//       "Quality Control & Finishing",
//       "Ready for Pickup",
//       "Order Completed",
//     ],
//   },
//   id: {
//     dashboard: "Beranda",
//     active: "Aktif",
//     welcome: "Selamat datang,",
//     commissions: "KOMISI",
//     suitsProgress: "Pakaian Dikerjakan",
//     aiMatch: "PENCARIAN AI",
//     newInquiries: "Permintaan Klien Baru",
//     queueTitle: "Antrean Produksi",
//     uploadProduct: "+ Upload Katalog Produk Baru",
//     noOrders: "Belum ada antrean produksi saat ini.",
//     switchLang: "EN / ID",
//     steps: [
//       "Pesanan Diterima",
//       "Pengukuran Badan",
//       "Desain & Persiapan Bahan",
//       "Pembuatan Pola",
//       "Pemotongan Kain",
//       "Proses Penjahitan",
//       "Pengepasan Pakaian",
//       "Kontrol Kualitas & Finishing",
//       "Siap Diambil",
//       "Pesanan Selesai",
//     ],
//   },
// };

// export default function DashboardScreen({ navigation }) {
//   const [userData, setUserData] = useState(null);
//   const [orders, setOrders] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [lang, setLang] = useState("id");
//   const [inquiryCount, setInquiryCount] = useState(0);
//   const [productCount, setProductCount] = useState(0);

//   const t = translations[lang];

//   useEffect(() => {
//     loadUserDataAndOrders();
//   }, []);

//   const loadUserDataAndOrders = async () => {
//     try {
//       const sessionString = await AsyncStorage.getItem("userSession");
//       if (sessionString) {
//         const parsedData = JSON.parse(sessionString);
//         setUserData(parsedData);
//         fetchDashboardData(parsedData.id); // Kita kirim ID ke fungsi bawah
//       }
//     } catch (error) {
//       console.log("Gagal memuat data:", error);
//     }
//   };

//   // Fungsi pengambilan data yang sudah saya perbaiki supaya sinkron
//   const fetchDashboardData = async (tailorId) => {
//     setLoading(true);

//     // 1. Ambil semua pesanan
//     const { data: orderData, error: orderError } = await supabase
//       .from("orders")
//       .select("*")
//       .order("order_date", { ascending: false });

//     if (orderError) {
//       console.log("Error orders:", orderError);
//     } else {
//       // Logic: Tampilkan semua yang belum selesai
//       const activeOrders = orderData
//         ? orderData.filter(
//             (o) => o.status !== "completed" && o.status !== "cancelled",
//           )
//         : [];

//       const pendingOrders = orderData
//         ? orderData.filter((o) => o.status === "pending")
//         : [];

//       setOrders(activeOrders);
//       setInquiryCount(pendingOrders.length);
//     }

//     // 2. Ambil Jumlah Produk
//     const { count, error: countError } = await supabase
//       .from("products")
//       .select("*", { count: "exact", head: true })
//       .eq("id_user", tailorId);

//     if (countError) console.log("Error count:", countError);
//     else setProductCount(count || 0);

//     setLoading(false);
//   };

//   const toggleLanguage = () => {
//     setLang((prev) => (prev === "id" ? "en" : "id"));
//   };

//   const handleNextStep = async (orderId, currentStep) => {
//     const nextStep = (currentStep || 1) + 1;
//     if (nextStep > 10) return Alert.alert("Info", "Pesanan sudah selesai.");

//     await supabase
//       .from("orders")
//       .update({ current_step: nextStep })
//       .eq("id", orderId);
//     if (userData) fetchDashboardData(userData.id);
//   };

//   return (
//     <SafeAreaView style={styles.container}>
//       <ScrollView
//         showsVerticalScrollIndicator={false}
//         contentContainerStyle={{ padding: 20 }}
//       >
//         {/* Top Header Bar */}
//         <View style={styles.topBar}>
//           <View>
//             <Text style={styles.dashboardTitle}>{t.dashboard}</Text>
//             <View style={styles.activeBadgeContainer}>
//               <View style={styles.greenDot} />
//               <Text style={styles.activeText}>{t.active}</Text>
//             </View>
//           </View>

//           {/* Tombol Ganti Bahasa (Multilingual Toggle) */}
//           <View style={{ flexDirection: "row", alignItems: "center" }}>
//             <TouchableOpacity
//               style={styles.langButton}
//               onPress={toggleLanguage}
//             >
//               <Ionicons name="language-outline" size={16} color="#642D40" />
//               <Text style={styles.langText}>{t.switchLang}</Text>
//             </TouchableOpacity>
//           </View>
//         </View>

//         {/* Welcome Message */}
//         <View style={styles.welcomeBox}>
//           <Text style={styles.welcomeSub}>{t.welcome}</Text>
//           <Text style={styles.welcomeName}>
//             {userData ? userData.name : "Master Tailor"}
//           </Text>
//         </View>

//         {/* --- OVERVIEW METRICS (DINAMIS) --- */}
//         <View style={styles.metricsGrid}>
//           <View style={styles.metricCard}>
//             <Text style={styles.metricLabel}>{t.commissions}</Text>
//             <Text style={styles.metricValue}>{orders.length}</Text>
//             <Text style={styles.metricSub}>{t.suitsProgress}</Text>
//           </View>

//           <View style={styles.metricCard}>
//             <Text style={styles.metricLabel}>KATALOG AI</Text>
//             <Text style={styles.metricValue}>{productCount}</Text>
//             <Text style={styles.metricSub}>Produk Terindeks</Text>
//           </View>
//         </View>

//         {/* Tombol Utama: Upload Produk Katalog */}
//         <TouchableOpacity
//           style={styles.uploadButton}
//           onPress={() =>
//             navigation.navigate("UploadProductScreen", { user: userData })
//           }
//         >
//           <Ionicons
//             name="cloud-upload-outline"
//             size={20}
//             color="#FFF"
//             style={{ marginRight: 8 }}
//           />
//           <Text style={styles.uploadButtonText}>{t.uploadProduct}</Text>
//         </TouchableOpacity>

//         {/* Immediate Production Queue (List Pesanan) */}
//         <View style={styles.queueHeader}>
//           <Text style={styles.sectionTitle}>{t.queueTitle}</Text>
//         </View>

//         {loading ? (
//           <ActivityIndicator
//             size="small"
//             color="#642D40"
//             style={{ marginTop: 20 }}
//           />
//         ) : orders.length === 0 ? (
//           <Text style={styles.emptyText}>{t.noOrders}</Text>
//         ) : (
//           orders.map((item, index) => {
//             const stepIndex = (item.current_step || 1) - 1;
//             const stepName = t.steps[stepIndex] || "Dalam Proses";

//             return (
//               <View key={index} style={styles.premiumCard}>
//                 {/* Header Card: ID dan Status */}
//                 <View style={styles.cardHeader}>
//                   <View style={styles.idContainer}>
//                     <Ionicons name="shirt-outline" size={14} color="#642D40" />
//                     <Text style={styles.orderId}>
//                       {" "}
//                       ORDER #{item.id.slice(0, 8)}
//                     </Text>
//                   </View>
//                   <View style={styles.statusBadge}>
//                     <Text style={styles.statusText}>{stepName}</Text>
//                   </View>
//                 </View>

//                 {/* Content: Nama/Catatan dan Harga */}
//                 <Text style={styles.orderName}>
//                   {item.note || "Bespoke Order"}
//                 </Text>
//                 <Text style={styles.orderPrice}>
//                   Rp {item.total_price?.toLocaleString()}
//                 </Text>

//                 {/* Footer: Tombol Aksi */}
//                 <View style={styles.buttonRow}>
//                   <TouchableOpacity
//                     style={[styles.smallButton, { backgroundColor: "#F4F5F7" }]}
//                     onPress={() =>
//                       Alert.alert("Detail", "Fitur detail segera hadir!")
//                     }
//                   >
//                     <Text
//                       style={{
//                         color: "#2E3E5C",
//                         fontWeight: "bold",
//                         fontSize: 12,
//                       }}
//                     >
//                       Detail
//                     </Text>
//                   </TouchableOpacity>

//                   <TouchableOpacity
//                     style={[styles.smallButton, { backgroundColor: "#642D40" }]}
//                     onPress={() => handleNextStep(item.id, item.current_step)}
//                   >
//                     <Text
//                       style={{
//                         color: "#FFF",
//                         fontWeight: "bold",
//                         fontSize: 12,
//                       }}
//                     >
//                       Update Status
//                     </Text>
//                   </TouchableOpacity>
//                 </View>
//               </View>
//             );
//           })
//         )}
//       </ScrollView>
//     </SafeAreaView>
//   );
// }

// const styles = StyleSheet.create({
//   container: { flex: 1, backgroundColor: "#F9F6F6" },
//   topBar: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginBottom: 20,
//     marginTop: 10,
//   },
//   dashboardTitle: { fontSize: 22, fontWeight: "bold", color: "#2E3E5C" },
//   activeBadgeContainer: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F4E8EC",
//     paddingHorizontal: 8,
//     paddingVertical: 3,
//     borderRadius: 10,
//     alignSelf: "flex-start",
//     marginTop: 4,
//   },
//   greenDot: {
//     width: 6,
//     height: 6,
//     borderRadius: 3,
//     backgroundColor: "#0E8744",
//     marginRight: 5,
//   },
//   activeText: { fontSize: 11, fontWeight: "bold", color: "#642D40" },

//   langButton: {
//     flexDirection: "row",
//     backgroundColor: "#FFF",
//     borderWidth: 1,
//     borderColor: "#E5E9F2",
//     paddingHorizontal: 12,
//     paddingVertical: 6,
//     borderRadius: 10,
//     alignItems: "center",
//   },
//   langText: {
//     fontSize: 12,
//     fontWeight: "bold",
//     color: "#642D40",
//     marginLeft: 4,
//   },

//   welcomeBox: { marginBottom: 20 },
//   welcomeSub: { fontSize: 13, color: "#7D8597" },
//   welcomeName: { fontSize: 20, fontWeight: "bold", color: "#642D40" },

//   metricsGrid: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     marginBottom: 20,
//   },
//   metricCard: {
//     width: "48%",
//     backgroundColor: "#FFF",
//     borderRadius: 16,
//     padding: 16,
//     shadowColor: "#000",
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.05,
//     shadowRadius: 8,
//     elevation: 2,
//   },
//   metricLabel: {
//     fontSize: 9,
//     fontWeight: "bold",
//     color: "#7D8597",
//     letterSpacing: 1,
//     marginBottom: 8,
//   },
//   metricValue: {
//     fontSize: 26,
//     fontWeight: "bold",
//     color: "#2E3E5C",
//     marginBottom: 2,
//   },
//   metricSub: { fontSize: 11, color: "#A02040" },

//   uploadButton: {
//     backgroundColor: "#642D40",
//     height: 52,
//     borderRadius: 14,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     marginBottom: 25,
//     shadowColor: "#642D40",
//     shadowOffset: { width: 0, height: 4 },
//     shadowOpacity: 0.3,
//     shadowRadius: 8,
//     elevation: 4,
//   },
//   uploadButtonText: { color: "#FFF", fontSize: 15, fontWeight: "bold" },

//   queueHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginBottom: 15,
//   },
//   sectionTitle: { fontSize: 15, fontWeight: "bold", color: "#2E3E5C" },

//   orderCard: {
//     backgroundColor: "#FFF",
//     borderRadius: 14,
//     padding: 16,
//     marginBottom: 12,
//     borderWidth: 1,
//     borderColor: "#E5E9F2",
//   },
//   orderHeaderRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginBottom: 8,
//   },
//   orderId: { fontSize: 12, fontWeight: "bold", color: "#7D8597" },
//   statusBadge: {
//     backgroundColor: "#F4E8EC",
//     paddingHorizontal: 8,
//     paddingVertical: 4,
//     borderRadius: 6,
//   },
//   statusText: { fontSize: 10, fontWeight: "bold", color: "#642D40" },
//   orderNote: { fontSize: 14, color: "#2E3E5C", marginBottom: 4 },
//   orderPrice: { fontSize: 13, color: "#0E8744", fontWeight: "600" },
//   emptyText: {
//     textAlign: "center",
//     color: "#7D8597",
//     marginTop: 20,
//     fontStyle: "italic",
//   },

//   premiumCard: {
//     backgroundColor: "#FFF",
//     borderRadius: 20, // Sudut membulat biar soft
//     padding: 20,
//     marginBottom: 15,
//     borderWidth: 1,
//     borderColor: "#EFEFEF", // Garis sangat tipis, tidak kaku
//     shadowColor: "#000",
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.005,
//     shadowRadius: 15,
//     elevation: 3,
//   },
//   cardHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     marginBottom: 12,
//     alignItems: "center",
//   },
//   idContainer: { flexDirection: "row", alignItems: "center" },
//   orderId: {
//     fontSize: 10,
//     fontWeight: "bold",
//     color: "#642D40",
//     letterSpacing: 1,
//   },
//   statusBadge: {
//     backgroundColor: "#F4E8EC",
//     paddingHorizontal: 10,
//     paddingVertical: 4,
//     borderRadius: 20,
//   },
//   statusText: { fontSize: 9, fontWeight: "bold", color: "#642D40" },
//   orderName: {
//     fontSize: 16,
//     fontWeight: "bold",
//     color: "#2E3E5C",
//     marginBottom: 5,
//   },
//   orderPrice: {
//     fontSize: 14,
//     color: "#0E8744",
//     marginBottom: 15,
//     fontWeight: "500",
//   },
//   buttonRow: { flexDirection: "row", gap: 10 },
//   smallButton: {
//     flex: 1,
//     paddingVertical: 12,
//     borderRadius: 10,
//     alignItems: "center",
//   },
// });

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
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../config/supabase";

const translations = {
  en: {
    dashboard: "Dashboard",
    active: "Active",
    welcome: "Welcome back,",
    commissions: "COMMISSIONS",
    suitsProgress: "Suits in Progress",
    aiCatalog: "AI CATALOG",
    indexedProducts: "Indexed Products",
    newInquiries: "Orders Waiting Approval",
    newInquiriesSub: "Tap to check measurements, confirm price, and approve",
    queueTitle: "Immediate Production Queue",
    uploadProduct: "+ Upload New Product Catalog",
    noOrders: "No approved orders in production right now.",
    noPrice: "Price not confirmed yet",
    detailBtn: "Detail",
    updateBtn: "Update Status",
    switchLang: "ID / EN",
    steps: [
      "Order Received",
      "Body Measurement",
      "Design & Material Prep",
      "Pattern Making",
      "Fabric Cutting",
      "Sewing Process",
      "Garment Fitting",
      "Quality Control & Finishing",
      "Ready for Pickup",
      "Order Completed",
    ],
  },
  id: {
    dashboard: "Beranda",
    active: "Aktif",
    welcome: "Selamat datang,",
    commissions: "KOMISI",
    suitsProgress: "Pakaian Dikerjakan",
    aiCatalog: "KATALOG AI",
    indexedProducts: "Produk Terindeks",
    newInquiries: "Pesanan Menunggu Approval",
    newInquiriesSub: "Ketuk untuk cek ukuran, konfirmasi harga, dan setujui",
    queueTitle: "Antrean Produksi",
    uploadProduct: "+ Upload Katalog Produk Baru",
    noOrders: "Belum ada pesanan disetujui yang sedang dikerjakan.",
    noPrice: "Harga belum dikonfirmasi",
    detailBtn: "Detail",
    updateBtn: "Update Status",
    switchLang: "EN / ID",
    steps: [
      "Pesanan Diterima",
      "Pengukuran Badan",
      "Desain & Persiapan Bahan",
      "Pembuatan Pola",
      "Pemotongan Kain",
      "Proses Penjahitan",
      "Pengepasan Pakaian",
      "Kontrol Kualitas & Finishing",
      "Siap Diambil",
      "Pesanan Selesai",
    ],
  },
};

const ACTIVE_STATUSES = [
  "approved",
  "accepted",
  "diterima",
  "in_progress",
  "processing",
  "diproses",
];

const ANDROID_TOP_PADDING =
  Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0;

const pickProductName = (raw) => {
  if (!raw) return null;
  for (const key of ["name", "product_name", "title", "nama_produk"]) {
    if (raw[key]) return raw[key];
  }
  return null;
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
  const [userData, setUserData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [lang, setLang] = useState("id");
  const [inquiryCount, setInquiryCount] = useState(0);
  const [productCount, setProductCount] = useState(0);

  const skipInitialFocusRef = useRef(true);
  const t = translations[lang];

  const fetchDashboardData = useCallback(
    async (tailorId, isRefresh = false) => {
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
          setInquiryCount(0);
          return;
        }

        const productList = myProducts || [];
        setProductCount(productList.length);

        const productMap = new Map();
        const productIds = [];
        productList.forEach((p) => {
          if (!p.id) return;
          productIds.push(p.id);
          productMap.set(p.id, pickProductName(p));
        });

        if (productIds.length === 0) {
          setOrders([]);
          setInquiryCount(0);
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

        // 3. Pisahkan tegas: pending -> banner approval, approved/in_progress -> antrean produksi
        const pendingOrders = allOrders.filter(
          (o) => String(o.status || "").toLowerCase() === "pending",
        );

        const activeOrders = allOrders
          .filter((o) =>
            ACTIVE_STATUSES.includes(String(o.status || "").toLowerCase()),
          )
          .map((o) => ({
            ...o,
            productName: productMap.get(o.product_id) || null,
          }));

        setInquiryCount(pendingOrders.length);
        setOrders(activeOrders);
      } catch (err) {
        console.log("Gagal fetch dashboard:", err);
      } finally {
        setLoading(false);
        setRefreshing(false);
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

  const toggleLanguage = () => {
    setLang((prev) => (prev === "id" ? "en" : "id"));
  };

  const handleNextStep = async (orderId, currentStep) => {
    if (updatingOrderId) return;

    const safeCurrent = currentStep && currentStep >= 1 ? currentStep : 1;
    const nextStep = safeCurrent + 1;

    if (nextStep > t.steps.length) {
      Alert.alert(
        "Info",
        lang === "id"
          ? "Pesanan sudah selesai."
          : "Order is already completed.",
      );
      return;
    }

    const nextStatus = nextStep >= t.steps.length ? "completed" : "in_progress";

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
        Alert.alert("Gagal Update", error.message);
        return;
      }

      if (nextStep >= t.steps.length) {
        Alert.alert(
          lang === "id" ? "Pesanan Selesai" : "Order Completed",
          lang === "id"
            ? "Pesanan telah selesai dan dipindahkan dari antrean aktif."
            : "This order is completed and removed from the active queue.",
        );
      }

      if (userData?.id) {
        await fetchDashboardData(userData.id, true);
      }
    } catch (err) {
      Alert.alert(
        "Error",
        err?.message ||
          (lang === "id"
            ? "Gagal memperbarui progres pesanan."
            : "Failed to update order progress."),
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleShowDetail = (item, stepName) => {
    const lines = [
      `Order ID: #${item.id.slice(0, 8)}`,
      `Produk: ${item.productName || "Bespoke Order"}`,
      `Tahap: ${stepName}`,
      `Harga: ${formatRupiah(item.total_price, t.noPrice)}`,
      `Catatan: ${item.note || "-"}`,
    ];
    Alert.alert(
      lang === "id" ? "Detail Pesanan" : "Order Details",
      lines.join("\n"),
    );
  };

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
        {/* Top Header Bar */}
        <View style={styles.topBar}>
          <View>
            <Text style={styles.dashboardTitle}>{t.dashboard}</Text>
            <View style={styles.activeBadgeContainer}>
              <View style={styles.greenDot} />
              <Text style={styles.activeText}>{t.active}</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.langButton} onPress={toggleLanguage}>
            <Ionicons name="language-outline" size={16} color="#642D40" />
            <Text style={styles.langText}>{t.switchLang}</Text>
          </TouchableOpacity>
        </View>

        {/* Welcome Message */}
        <View style={styles.welcomeBox}>
          <Text style={styles.welcomeSub}>{t.welcome}</Text>
          <Text style={styles.welcomeName}>
            {userData ? userData.name : "Master Tailor"}
          </Text>
        </View>

        {/* Overview Metrics */}
        <View style={styles.metricsGrid}>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>{t.commissions}</Text>
            <Text style={styles.metricValue}>{orders.length}</Text>
            <Text style={styles.metricSub}>{t.suitsProgress}</Text>
          </View>

          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>{t.aiCatalog}</Text>
            <Text style={styles.metricValue}>{productCount}</Text>
            <Text style={styles.metricSub}>{t.indexedProducts}</Text>
          </View>
        </View>

        {/* Banner Pesanan Menunggu Approval (tidak masuk Antrean Produksi sebelum disetujui) */}
        {inquiryCount > 0 && (
          <TouchableOpacity
            style={styles.pendingBanner}
            activeOpacity={0.8}
            // Sesuaikan "Orders" jika nama route tab/halaman approval di navigator berbeda
            onPress={() =>
              navigation.navigate("Orders", { initialTab: "pending" })
            }
          >
            <View style={styles.pendingIconWrap}>
              <Ionicons name="time-outline" size={20} color="#B26A00" />
            </View>
            <View style={styles.pendingTextWrap}>
              <Text style={styles.pendingBannerTitle}>
                {inquiryCount} {t.newInquiries}
              </Text>
              <Text style={styles.pendingBannerSub}>{t.newInquiriesSub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#642D40" />
          </TouchableOpacity>
        )}

        {/* Tombol Utama: Upload Produk Katalog */}
        <TouchableOpacity
          style={styles.uploadButton}
          onPress={() =>
            navigation.navigate("UploadProductScreen", { user: userData })
          }
        >
          <Ionicons
            name="cloud-upload-outline"
            size={20}
            color="#FFF"
            style={{ marginRight: 8 }}
          />
          <Text style={styles.uploadButtonText}>{t.uploadProduct}</Text>
        </TouchableOpacity>

        {/* Immediate Production Queue (Hanya yang sudah disetujui / dikerjakan) */}
        <View style={styles.queueHeader}>
          <Text style={styles.sectionTitle}>{t.queueTitle}</Text>
        </View>

        {loading ? (
          <ActivityIndicator
            size="small"
            color="#642D40"
            style={{ marginTop: 20 }}
          />
        ) : orders.length === 0 ? (
          <Text style={styles.emptyText}>{t.noOrders}</Text>
        ) : (
          orders.map((item) => {
            const safeStep =
              item.current_step && item.current_step >= 1
                ? item.current_step
                : 1;
            const stepIndex = Math.min(safeStep - 1, t.steps.length - 1);
            const stepName = t.steps[stepIndex];
            const isUpdating = updatingOrderId === item.id;

            return (
              <View key={item.id} style={styles.premiumCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.idContainer}>
                    <Ionicons name="shirt-outline" size={14} color="#642D40" />
                    <Text style={styles.orderId}>
                      {" "}
                      ORDER #{item.id.slice(0, 8)}
                    </Text>
                  </View>
                  <View style={styles.statusBadge}>
                    <Text style={styles.statusText}>{stepName}</Text>
                  </View>
                </View>

                <Text style={styles.orderName}>
                  {item.productName || item.note || "Bespoke Order"}
                </Text>
                {item.productName && item.note ? (
                  <Text style={styles.orderNoteSub} numberOfLines={2}>
                    {item.note}
                  </Text>
                ) : null}
                <Text style={styles.orderPrice}>
                  {formatRupiah(item.total_price, t.noPrice)}
                </Text>

                <View style={styles.buttonRow}>
                  <TouchableOpacity
                    style={[
                      styles.smallButton,
                      styles.detailBtn,
                      { marginRight: 10 },
                    ]}
                    onPress={() => handleShowDetail(item, stepName)}
                    disabled={isUpdating}
                  >
                    <Text style={styles.detailBtnText}>{t.detailBtn}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.smallButton,
                      styles.updateBtn,
                      isUpdating && { opacity: 0.7 },
                    ]}
                    onPress={() => handleNextStep(item.id, item.current_step)}
                    disabled={isUpdating}
                  >
                    {isUpdating ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <Text style={styles.updateBtnText}>{t.updateBtn}</Text>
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
    padding: 20,
    paddingBottom: 100,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
    marginTop: 6,
  },
  dashboardTitle: { fontSize: 22, fontWeight: "bold", color: "#2E3E5C" },
  activeBadgeContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F4E8EC",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    alignSelf: "flex-start",
    marginTop: 4,
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#0E8744",
    marginRight: 5,
  },
  activeText: { fontSize: 11, fontWeight: "bold", color: "#642D40" },
  langButton: {
    flexDirection: "row",
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: "center",
  },
  langText: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#642D40",
    marginLeft: 4,
  },
  welcomeBox: { marginBottom: 20 },
  welcomeSub: { fontSize: 13, color: "#7D8597" },
  welcomeName: { fontSize: 20, fontWeight: "bold", color: "#642D40" },
  metricsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  metricCard: {
    width: "48%",
    backgroundColor: "#FFF",
    borderRadius: 16,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  metricLabel: {
    fontSize: 9,
    fontWeight: "bold",
    color: "#7D8597",
    letterSpacing: 1,
    marginBottom: 8,
  },
  metricValue: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#2E3E5C",
    marginBottom: 2,
  },
  metricSub: { fontSize: 11, color: "#A02040" },
  pendingBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF3E0",
    borderWidth: 1,
    borderColor: "#FFE0B2",
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  pendingIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFE8C2",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  pendingTextWrap: { flex: 1, paddingRight: 8 },
  pendingBannerTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#642D40",
  },
  pendingBannerSub: {
    fontSize: 12,
    color: "#7C4D00",
    marginTop: 2,
    lineHeight: 16,
  },
  uploadButton: {
    backgroundColor: "#642D40",
    height: 52,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 25,
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  uploadButtonText: { color: "#FFF", fontSize: 15, fontWeight: "bold" },
  queueHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },
  sectionTitle: { fontSize: 15, fontWeight: "bold", color: "#2E3E5C" },
  emptyText: {
    textAlign: "center",
    color: "#7D8597",
    marginTop: 20,
    fontStyle: "italic",
  },
  premiumCard: {
    backgroundColor: "#FFF",
    borderRadius: 20,
    padding: 20,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: "#EFEFEF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
    alignItems: "center",
  },
  idContainer: { flexDirection: "row", alignItems: "center" },
  orderId: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#642D40",
    letterSpacing: 1,
  },
  statusBadge: {
    backgroundColor: "#F4E8EC",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    maxWidth: "58%",
  },
  statusText: { fontSize: 9, fontWeight: "bold", color: "#642D40" },
  orderName: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#2E3E5C",
    marginBottom: 4,
  },
  orderNoteSub: {
    fontSize: 12,
    color: "#7D8597",
    marginBottom: 6,
  },
  orderPrice: {
    fontSize: 14,
    color: "#0E8744",
    marginBottom: 15,
    fontWeight: "500",
  },
  buttonRow: { flexDirection: "row" },
  smallButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 42,
  },
  detailBtn: { backgroundColor: "#F4F5F7" },
  detailBtnText: { color: "#2E3E5C", fontWeight: "bold", fontSize: 12 },
  updateBtn: { backgroundColor: "#642D40" },
  updateBtnText: { color: "#FFF", fontWeight: "bold", fontSize: 12 },
});
