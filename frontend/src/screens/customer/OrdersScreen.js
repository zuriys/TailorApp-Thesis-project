// import React, {
//   useState,
//   useEffect,
//   useCallback,
//   useMemo,
//   useRef,
// } from "react";
// import {
//   View,
//   Text,
//   TouchableOpacity,
//   StyleSheet,
//   SafeAreaView,
//   FlatList,
//   ScrollView,
//   Platform,
//   StatusBar,
//   Alert,
//   ActivityIndicator,
//   Image,
//   RefreshControl,
//   Linking,
// } from "react-native";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import { supabase } from "../../config/supabase";
// import { Ionicons } from "@expo/vector-icons";

// const ORDER_COLUMNS =
//   "id, customer_id, product_id, status, total_price, note, tailor_note, order_date, current_step";
// const TAILOR_PROFILE_COLUMNS = "id, name, phone_number, avatar_url";
// const ATELIER_COLUMNS = "id_user, atelier_name, address";

// // Selaras dengan urutan step 1–10 di DashboardScreen.js tailor
// const PROGRESS_STEPS = [
//   "Pesanan Diterima",
//   "Pengukuran Badan",
//   "Desain & Persiapan Bahan",
//   "Pembuatan Pola",
//   "Pemotongan Kain",
//   "Proses Penjahitan",
//   "Pengepasan Pakaian",
//   "Kontrol Kualitas & Finishing",
//   "Siap Diambil",
//   "Pesanan Selesai",
// ];

// const TABS = [
//   { key: "all", label: "Semua" },
//   { key: "waiting_customer", label: "Konfirmasi Harga" },
//   { key: "pending", label: "Menunggu Tailor" },
//   { key: "active", label: "Dikerjakan" },
//   { key: "closed", label: "Selesai/Batal" },
// ];

// const MONTHS_ID = [
//   "Jan",
//   "Feb",
//   "Mar",
//   "Apr",
//   "Mei",
//   "Jun",
//   "Jul",
//   "Agu",
//   "Sep",
//   "Okt",
//   "Nov",
//   "Des",
// ];

// const ANDROID_TOP_PADDING =
//   Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0;

// const pickField = (obj, candidates) => {
//   if (!obj) return null;
//   for (const key of candidates) {
//     if (obj[key] !== undefined && obj[key] !== null && obj[key] !== "") {
//       return obj[key];
//     }
//   }
//   return null;
// };

// const normalizeProduct = (raw) => {
//   const rawPrice = pickField(raw, ["price", "base_price", "harga"]);
//   const parsed = rawPrice !== null && rawPrice !== "" ? Number(rawPrice) : null;
//   return {
//     id: raw.id,
//     tailorUserId: raw.id_user || null,
//     name:
//       pickField(raw, ["name", "product_name", "title", "nama_produk"]) ||
//       "Produk Jahit",
//     price: parsed !== null && Number.isFinite(parsed) ? parsed : null,
//     category: pickField(raw, ["category", "kategori", "type"]) || "",
//     imageUrl: pickField(raw, [
//       "image_url",
//       "photo_url",
//       "image",
//       "thumbnail_url",
//       "foto_url",
//     ]),
//   };
// };

// const formatRupiah = (value, fallback = "Menunggu penawaran tailor") => {
//   if (value === null || value === undefined || value === "") return fallback;
//   const num = Number(value);
//   if (!Number.isFinite(num)) return fallback;
//   return `Rp ${Math.round(num)
//     .toString()
//     .replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
// };

// const formatDateShort = (isoString) => {
//   if (!isoString) return "-";
//   const date = new Date(isoString);
//   if (Number.isNaN(date.getTime())) return "-";
//   return `${date.getDate()} ${MONTHS_ID[date.getMonth()]} ${date.getFullYear()}`;
// };

// const getStatusMeta = (status) => {
//   const s = String(status || "").toLowerCase();
//   if (s === "pending") {
//     return {
//       label: "Menunggu Tailor",
//       bg: "#FFF3E0",
//       color: "#B26A00",
//       group: "pending",
//     };
//   }
//   if (s === "waiting_customer") {
//     return {
//       label: "Konfirmasi Harga",
//       bg: "#E3F2FD",
//       color: "#1565C0",
//       group: "waiting_customer",
//     };
//   }
//   if (
//     [
//       "approved",
//       "accepted",
//       "diterima",
//       "in_progress",
//       "processing",
//       "diproses",
//     ].includes(s)
//   ) {
//     return {
//       label:
//         s === "approved" || s === "accepted" || s === "diterima"
//           ? "Disetujui"
//           : "Dikerjakan",
//       bg: "#E8F5E9",
//       color: "#2E7D32",
//       group: "active",
//     };
//   }
//   if (["completed", "done", "selesai"].includes(s)) {
//     return {
//       label: "Selesai",
//       bg: "#E8F5E9",
//       color: "#1B5E20",
//       group: "closed",
//     };
//   }
//   if (s === "cancelled" || s === "canceled") {
//     return {
//       label: "Dibatalkan",
//       bg: "#F3F4F6",
//       color: "#6B7280",
//       group: "closed",
//     };
//   }
//   if (s === "rejected" || s === "declined" || s === "ditolak") {
//     return {
//       label: "Ditolak Tailor",
//       bg: "#FDECEE",
//       color: "#B22031",
//       group: "closed",
//     };
//   }
//   return {
//     label: status ? String(status) : "-",
//     bg: "#F3EBEF",
//     color: "#642D40",
//     group: "all",
//   };
// };

// export default function CustomerOrdersScreen({ navigation }) {
//   const [userData, setUserData] = useState(null);
//   const [orders, setOrders] = useState([]);
//   const [activeTab, setActiveTab] = useState("all");

//   const [initialLoading, setInitialLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);
//   const [processingId, setProcessingId] = useState(null);

//   const skipInitialFocusRef = useRef(true);
//   const canGoBack = Boolean(navigation?.canGoBack?.());

//   const loadOrders = useCallback(async (isRefresh = false) => {
//     if (isRefresh) setRefreshing(true);
//     else setInitialLoading(true);

//     try {
//       const sessionRaw = await AsyncStorage.getItem("userSession");
//       if (!sessionRaw) {
//         setUserData(null);
//         setOrders([]);
//         return;
//       }

//       const session = JSON.parse(sessionRaw);
//       setUserData(session);
//       if (!session?.id) {
//         setOrders([]);
//         return;
//       }

//       // 1. Ambil semua pesanan milik customer ini
//       const { data: orderRows, error: ordersError } = await supabase
//         .from("orders")
//         .select(ORDER_COLUMNS)
//         .eq("customer_id", session.id)
//         .order("order_date", { ascending: false });

//       if (ordersError) throw ordersError;

//       if (!orderRows || orderRows.length === 0) {
//         setOrders([]);
//         return;
//       }

//       // 2. Ambil data produk
//       const productIds = Array.from(
//         new Set(orderRows.map((o) => o.product_id).filter(Boolean)),
//       );

//       const productMap = new Map();
//       const tailorIdsSet = new Set();

//       if (productIds.length > 0) {
//         const { data: prodRows, error: prodError } = await supabase
//           .from("products")
//           .select("*")
//           .in("id", productIds);

//         if (prodError) {
//           console.warn("Load products warning:", prodError.message);
//         } else {
//           (prodRows || []).forEach((raw) => {
//             const norm = normalizeProduct(raw);
//             productMap.set(norm.id, norm);
//             if (norm.tailorUserId) tailorIdsSet.add(norm.tailorUserId);
//           });
//         }
//       }

//       // 3. Ambil nama atelier & kontak tailor (tanpa menarik kolom password)
//       const tailorIds = Array.from(tailorIdsSet);
//       const profileMap = new Map();
//       const atelierMap = new Map();

//       if (tailorIds.length > 0) {
//         const [profRes, atelierRes] = await Promise.all([
//           supabase
//             .from("profiles")
//             .select(TAILOR_PROFILE_COLUMNS)
//             .in("id", tailorIds),
//           supabase
//             .from("tailor_profiles")
//             .select(ATELIER_COLUMNS)
//             .in("id_user", tailorIds),
//         ]);

//         if (!profRes.error) {
//           (profRes.data || []).forEach((p) => profileMap.set(p.id, p));
//         }
//         if (!atelierRes.error) {
//           (atelierRes.data || []).forEach((a) => atelierMap.set(a.id_user, a));
//         }
//       }

//       const merged = orderRows.map((order) => {
//         const product = productMap.get(order.product_id) || null;
//         const tailorId = product?.tailorUserId || null;
//         const prof = tailorId ? profileMap.get(tailorId) : null;
//         const atelier = tailorId ? atelierMap.get(tailorId) : null;

//         return {
//           ...order,
//           product,
//           tailor: {
//             id: tailorId,
//             atelierName: atelier?.atelier_name || prof?.name || "Tailor",
//             phoneNumber: prof?.phone_number || "",
//           },
//         };
//       });

//       setOrders(merged);
//     } catch (err) {
//       Alert.alert(
//         "Gagal Memuat Pesanan",
//         err?.message || "Periksa koneksi internet dan coba lagi.",
//       );
//     } finally {
//       setInitialLoading(false);
//       setRefreshing(false);
//     }
//   }, []);

//   useEffect(() => {
//     loadOrders(false);
//   }, [loadOrders]);

//   useEffect(() => {
//     if (!navigation?.addListener) return undefined;
//     const unsubscribe = navigation.addListener("focus", () => {
//       if (skipInitialFocusRef.current) {
//         skipInitialFocusRef.current = false;
//         return;
//       }
//       loadOrders(true);
//     });
//     return unsubscribe;
//   }, [navigation, loadOrders]);

//   const tabCounts = useMemo(() => {
//     const counts = {
//       all: orders.length,
//       waiting_customer: 0,
//       pending: 0,
//       active: 0,
//       closed: 0,
//     };
//     orders.forEach((o) => {
//       const grp = getStatusMeta(o.status).group;
//       if (counts[grp] !== undefined) counts[grp] += 1;
//     });
//     return counts;
//   }, [orders]);

//   const filteredOrders = useMemo(() => {
//     if (activeTab === "all") return orders;
//     return orders.filter((o) => getStatusMeta(o.status).group === activeTab);
//   }, [orders, activeTab]);

//   const executeAcceptPrice = async (order) => {
//     if (!userData?.id) return;
//     setProcessingId(order.id);
//     try {
//       const { data, error } = await supabase
//         .from("orders")
//         .update({
//           status: "approved",
//           current_step: 1,
//         })
//         .eq("id", order.id)
//         .eq("customer_id", userData.id)
//         .ilike("status", "waiting_customer")
//         .select(ORDER_COLUMNS);

//       if (error) throw error;

//       if (!data || data.length === 0) {
//         Alert.alert(
//           "Status Berubah",
//           "Pesanan ini sudah diperbarui sebelumnya. Daftar pesanan dimuat ulang.",
//         );
//         loadOrders(true);
//         return;
//       }

//       const updated = data[0];
//       setOrders((prev) =>
//         prev.map((item) =>
//           item.id === order.id
//             ? {
//                 ...item,
//                 status: updated.status,
//                 current_step: updated.current_step,
//               }
//             : item,
//         ),
//       );

//       Alert.alert(
//         "Harga Disetujui",
//         `Pesanan "${order.product?.name || "Produk"}" di ${order.tailor.atelierName} telah dikonfirmasi dengan harga ${formatRupiah(order.total_price)} dan masuk ke antrean produksi tailor.`,
//       );
//     } catch (err) {
//       Alert.alert(
//         "Gagal Menyetujui",
//         err?.message || "Tidak dapat mengonfirmasi pesanan ini.",
//       );
//     } finally {
//       setProcessingId(null);
//     }
//   };

//   const formatPhoneForWA = (rawPhone) => {
//     if (!rawPhone) return "";
//     let digits = String(rawPhone).replace(/[^0-9]/g, "");
//     if (digits.startsWith("0")) {
//       digits = "62" + digits.slice(1);
//     } else if (digits.startsWith("8")) {
//       digits = "62" + digits;
//     }
//     return digits;
//   };

//   const handleNegoWA = async (order) => {
//     console.log("DEBUG ORDER WA:", JSON.stringify(order, null, 2)); // <-- taruh di sini

//     const rawPhone =
//       order?.tailor?.phone_number ||
//       order?.product?.tailor?.phone_number ||
//       order?.tailor_phone;

//     const waNumber = formatPhoneForWA(rawPhone);
//     if (!waNumber) {
//       Alert.alert(
//         "Nomor Belum Tersedia",
//         "Nomor WhatsApp tailor belum dilengkapi di profilnya.",
//       );
//       return;
//     }

//     const productName =
//       order?.product?.name || order?.product_name || "Pesanan Jahit";
//     const atelierName =
//       order?.tailor?.atelier_name || order?.atelier_name || "Tailor";
//     const shortId = order?.id
//       ? String(order.id).slice(0, 8).toUpperCase()
//       : "-";
//     const priceText = order?.total_price
//       ? `Rp ${Math.round(Number(order.total_price))
//           .toString()
//           .replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`
//       : "belum ditentukan";

//     const message = [
//       `Halo ${atelierName},`,
//       `Saya ingin mendiskusikan penawaran harga pesanan saya:`,
//       `- Kode Order: #${shortId}`,
//       `- Produk: ${productName}`,
//       `- Harga Penawaran: ${priceText}`,
//       ``,
//       `Apakah bisa menyesuaikan harga atau detail pengerjaannya? Terima kasih.`,
//     ].join("\n");

//     const waUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;

//     try {
//       await Linking.openURL(waUrl);
//     } catch (_) {
//       Alert.alert(
//         "Gagal Membuka WhatsApp",
//         `Pastikan WhatsApp terpasang di HP, atau hubungi manual: ${rawPhone}`,
//       );
//     }
//   };

//   const handleConfirmPricePress = (order) => {
//     if (processingId) return;
//     const noteInfo = order.tailor_note
//       ? `\nCatatan Tailor: ${order.tailor_note}`
//       : "";

//     Alert.alert(
//       "Setujui Harga?",
//       `Tailor: ${order.tailor.atelierName}\nProduk: ${order.product?.name || "Produk Jahit"}\nTotal Harga: ${formatRupiah(order.total_price)}${noteInfo}\n\nSetelah disetujui, pesanan masuk ke antrean pengerjaan tailor.`,
//       [
//         { text: "Cek Lagi", style: "cancel" },
//         {
//           text: "Ya, Setuju",
//           onPress: () => executeAcceptPrice(order),
//         },
//       ],
//     );
//   };

//   const executeCancelOrder = async (order) => {
//     if (!userData?.id) return;
//     setProcessingId(order.id);
//     try {
//       const { data, error } = await supabase
//         .from("orders")
//         .update({
//           status: "cancelled",
//           current_step: 0,
//         })
//         .eq("id", order.id)
//         .eq("customer_id", userData.id)
//         .in("status", ["pending", "waiting_customer"])
//         .select(ORDER_COLUMNS);

//       if (error) throw error;

//       if (!data || data.length === 0) {
//         Alert.alert(
//           "Tidak Bisa Dibatalkan",
//           "Pesanan ini mungkin sudah diproses atau dibatalkan sebelumnya.",
//         );
//         loadOrders(true);
//         return;
//       }

//       const updated = data[0];
//       setOrders((prev) =>
//         prev.map((item) =>
//           item.id === order.id
//             ? {
//                 ...item,
//                 status: updated.status,
//                 current_step: updated.current_step,
//               }
//             : item,
//         ),
//       );

//       Alert.alert(
//         "Pesanan Dibatalkan",
//         `Pesanan "${order.product?.name || "Produk"}" berhasil dibatalkan.`,
//       );
//     } catch (err) {
//       Alert.alert(
//         "Gagal Membatalkan",
//         err?.message || "Tidak dapat membatalkan pesanan ini.",
//       );
//     } finally {
//       setProcessingId(null);
//     }
//   };

//   const handleCancelPress = (order) => {
//     if (processingId) return;
//     const isPriceOffer =
//       String(order.status || "").toLowerCase() === "waiting_customer";
//     Alert.alert(
//       isPriceOffer ? "Tolak Harga & Batalkan?" : "Batalkan Pesanan?",
//       isPriceOffer
//         ? `Jika harga ${formatRupiah(order.total_price)} kurang sesuai, pesanan "${order.product?.name || "Produk"}" akan dibatalkan.`
//         : `Pesanan "${order.product?.name || "Produk"}" yang masih menunggu tailor akan dibatalkan.`,
//       [
//         { text: "Tidak", style: "cancel" },
//         {
//           text: "Ya, Batalkan",
//           style: "destructive",
//           onPress: () => executeCancelOrder(order),
//         },
//       ],
//     );
//   };

//   const handleCallTailor = async (phoneNumber) => {
//     const cleaned = (phoneNumber || "").replace(/[^0-9+]/g, "");
//     if (!cleaned) return;
//     try {
//       await Linking.openURL(`tel:${cleaned}`);
//     } catch (_) {
//       Alert.alert("Kontak Tailor", `Nomor telepon: ${phoneNumber}`);
//     }
//   };

//   const renderOrderCard = ({ item }) => {
//     const statusLower = String(item.status || "").toLowerCase();
//     const meta = getStatusMeta(item.status);
//     const isWaitingCustomer = meta.group === "waiting_customer";
//     const isPending = meta.group === "pending";
//     const isActive = meta.group === "active";
//     const isCompleted = statusLower === "completed";
//     const isRejected = statusLower === "rejected";
//     const isBusy = processingId === item.id;

//     const safeStep = Math.min(
//       Math.max(item.current_step || 1, 1),
//       PROGRESS_STEPS.length,
//     );
//     const stepLabel = PROGRESS_STEPS[safeStep - 1];
//     const progressPercent = Math.round(
//       (safeStep / PROGRESS_STEPS.length) * 100,
//     );

//     return (
//       <View
//         style={[styles.card, isWaitingCustomer && styles.cardHighlightBlue]}
//       >
//         <View style={styles.cardHeader}>
//           <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
//             <Text style={[styles.statusText, { color: meta.color }]}>
//               {meta.label}
//             </Text>
//           </View>
//           <Text style={styles.dateText}>
//             {formatDateShort(item.order_date)}
//           </Text>
//         </View>

//         <View style={styles.productRow}>
//           {item.product?.imageUrl ? (
//             <Image
//               source={{ uri: item.product.imageUrl }}
//               style={styles.productThumb}
//             />
//           ) : (
//             <View style={styles.productThumbFallback}>
//               <Ionicons name="shirt-outline" size={26} color="#642D40" />
//             </View>
//           )}

//           <View style={styles.productInfo}>
//             <Text style={styles.atelierText} numberOfLines={1}>
//               {item.tailor.atelierName}
//             </Text>
//             <Text style={styles.productName} numberOfLines={2}>
//               {item.product?.name || "Produk Jahit"}
//             </Text>
//             <Text style={styles.priceText}>
//               {formatRupiah(item.total_price)}
//             </Text>
//           </View>
//         </View>

//         {item.note ? (
//           <Text style={styles.noteText} numberOfLines={2}>
//             Catatan kamu: {item.note}
//           </Text>
//         ) : null}

//         {/* Alasan Penolakan dari Tailor */}
//         {isRejected && item.tailor_note ? (
//           <View style={styles.rejectReasonBox}>
//             <Text style={styles.rejectReasonLabel}>
//               Alasan penolakan tailor:
//             </Text>
//             <Text style={styles.rejectReasonText}>{item.tailor_note}</Text>
//           </View>
//         ) : null}

//         {/* Box Penawaran Harga — Customer Setujui atau Tolak/Batalkan */}
//         {isWaitingCustomer && (
//           <View style={styles.offerBox}>
//             <View style={styles.offerHeader}>
//               <Ionicons
//                 name="pricetag-outline"
//                 size={16}
//                 color="#1565C0"
//                 style={styles.inlineIcon}
//               />
//               <Text style={styles.offerTitle}>
//                 Konfirmasi Harga dari Tailor
//               </Text>
//             </View>
//             <Text style={styles.offerDesc}>
//               Tailor menawarkan total biaya{" "}
//               <Text style={styles.boldText}>
//                 {formatRupiah(item.total_price)}
//               </Text>
//               . Setujui untuk mulai dikerjakan, atau batalkan jika tidak sesuai.
//             </Text>

//             {item.tailor_note ? (
//               <View style={styles.tailorNoteBadge}>
//                 <Text style={styles.tailorNoteBadgeLabel}>Catatan tailor:</Text>
//                 <Text style={styles.tailorNoteBadgeText}>
//                   {item.tailor_note}
//                 </Text>
//               </View>
//             ) : null}

//             <View style={styles.actionRow}>
//               <TouchableOpacity
//                 style={[styles.cancelBtn, isBusy && styles.btnDisabled]}
//                 onPress={() => handleCancelPress(item)}
//                 disabled={Boolean(processingId)}
//                 activeOpacity={0.8}
//               >
//                 <Text style={styles.cancelBtnText}>Tolak / Batal</Text>
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={[styles.acceptBtn, isBusy && styles.btnDisabled]}
//                 onPress={() => handleConfirmPricePress(item)}
//                 disabled={Boolean(processingId)}
//                 activeOpacity={0.8}
//               >
//                 {isBusy ? (
//                   <ActivityIndicator size="small" color="#FFF" />
//                 ) : (
//                   <Text style={styles.acceptBtnText}>Setujui Harga</Text>
//                 )}
//               </TouchableOpacity>
//             </View>

//             {item.tailor.phoneNumber ? (
//               <TouchableOpacity
//                 style={styles.callLinkBtn}
//                 onPress={() => handleCallTailor(item.tailor.phoneNumber)}
//                 disabled={Boolean(processingId)}
//               >
//                 <Ionicons
//                   name="call-outline"
//                   size={14}
//                   color="#1565C0"
//                   style={styles.inlineIcon}
//                 />
//                 <Text style={styles.callLinkText}>
//                   Diskusi harga via telepon tailor
//                 </Text>
//               </TouchableOpacity>
//             ) : null}
//           </View>
//         )}

//         {/* Masih menunggu tailor (customer tetap boleh batal) */}
//         {isPending && (
//           <View style={styles.pendingFooter}>
//             <Text style={styles.pendingInfoText}>
//               Menunggu tailor mengecek ukuran &amp; mengirim penawaran harga.
//             </Text>
//             <TouchableOpacity
//               style={[styles.smallCancelBtn, isBusy && styles.btnDisabled]}
//               onPress={() => handleCancelPress(item)}
//               disabled={Boolean(processingId)}
//               activeOpacity={0.8}
//             >
//               {isBusy ? (
//                 <ActivityIndicator size="small" color="#B22031" />
//               ) : (
//                 <Text style={styles.smallCancelText}>Batalkan Pesanan</Text>
//               )}
//             </TouchableOpacity>
//           </View>
//         )}

//         {/* Di dalam renderItem / .map card pesanan */}
//         {item.status === "waiting_customer" && (
//           <View style={styles.actionWrapper}>
//             {/* Baris tombol yang sudah ada sebelumnya */}
//             <View style={styles.actionRow}>
//               <TouchableOpacity
//                 style={styles.rejectBtn}
//                 onPress={() => handleCancelOrder(item)} // biarkan sesuai punyamu
//               >
//                 <Text style={styles.rejectBtnText}>Tolak / Batal</Text>
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={styles.approveBtn}
//                 onPress={() => handleApprovePrice(item)} // biarkan sesuai punyamu
//               >
//                 <Text style={styles.approveBtnText}>Setujui Harga</Text>
//               </TouchableOpacity>
//             </View>

//             {/* Tambah tombol Nego via WA di bawahnya */}
//             <TouchableOpacity
//               style={styles.waBtn}
//               onPress={() => handleNegoWA(item)}
//               activeOpacity={0.8}
//             >
//               <Ionicons
//                 name="logo-whatsapp"
//                 size={16}
//                 color="#1B7A3E"
//                 style={{ marginRight: 6 }}
//               />
//               <Text style={styles.waBtnText}>Nego Harga via WA</Text>
//             </TouchableOpacity>
//           </View>
//         )}

//         {/* Progres pengerjaan setelah harga disetujui customer */}
//         {(isActive || isCompleted) && (
//           <View style={styles.progressBox}>
//             <View style={styles.progressHeader}>
//               <Text style={styles.progressStepName}>{stepLabel}</Text>
//               <Text style={styles.progressCounter}>
//                 Step {safeStep}/{PROGRESS_STEPS.length}
//               </Text>
//             </View>
//             <View style={styles.progressTrack}>
//               <View
//                 style={[styles.progressFill, { width: `${progressPercent}%` }]}
//               />
//             </View>

//             {item.tailor_note ? (
//               <View style={styles.savedTailorNoteBox}>
//                 <Text style={styles.savedTailorNoteLabel}>Catatan tailor:</Text>
//                 <Text style={styles.savedTailorNoteText}>
//                   {item.tailor_note}
//                 </Text>
//               </View>
//             ) : null}
//           </View>
//         )}
//       </View>
//     );
//   };

//   if (initialLoading) {
//     return (
//       <SafeAreaView style={styles.container}>
//         <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
//         <View style={styles.centered}>
//           <ActivityIndicator size="large" color="#642D40" />
//           <Text style={styles.loadingText}>Memuat pesanan kamu...</Text>
//         </View>
//       </SafeAreaView>
//     );
//   }

//   if (!userData) {
//     return (
//       <SafeAreaView style={styles.container}>
//         <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
//         <View style={styles.centered}>
//           <Ionicons name="person-circle-outline" size={64} color="#642D40" />
//           <Text style={styles.emptyTitle}>Sesi tidak ditemukan</Text>
//           <Text style={styles.emptySubtitle}>
//             Silakan login kembali untuk melihat status pesanan kamu.
//           </Text>
//         </View>
//       </SafeAreaView>
//     );
//   }

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />

//       <View style={styles.header}>
//         <View style={styles.titleRow}>
//           {canGoBack && (
//             <TouchableOpacity
//               style={styles.backBtn}
//               onPress={() => navigation.goBack()}
//               activeOpacity={0.7}
//             >
//               <Ionicons name="arrow-back" size={22} color="#642D40" />
//             </TouchableOpacity>
//           )}
//           <Text style={styles.title}>Pesanan Saya</Text>
//         </View>
//         <Text style={styles.subtitle}>
//           Pantau penawaran harga, konfirmasi pesanan, dan progres jahit
//         </Text>

//         <ScrollView
//           horizontal
//           showsHorizontalScrollIndicator={false}
//           contentContainerStyle={styles.tabsRow}
//         >
//           {TABS.map((tab) => {
//             const active = activeTab === tab.key;
//             const count = tabCounts[tab.key] || 0;
//             return (
//               <TouchableOpacity
//                 key={tab.key}
//                 style={[styles.tabPill, active && styles.tabPillActive]}
//                 onPress={() => setActiveTab(tab.key)}
//                 activeOpacity={0.75}
//               >
//                 <Text style={[styles.tabText, active && styles.tabTextActive]}>
//                   {tab.label}
//                 </Text>
//                 <View
//                   style={[
//                     styles.tabCountBadge,
//                     active && styles.tabCountBadgeActive,
//                   ]}
//                 >
//                   <Text
//                     style={[
//                       styles.tabCountText,
//                       active && styles.tabCountTextActive,
//                     ]}
//                   >
//                     {count}
//                   </Text>
//                 </View>
//               </TouchableOpacity>
//             );
//           })}
//         </ScrollView>
//       </View>

//       <FlatList
//         data={filteredOrders}
//         keyExtractor={(item) => String(item.id)}
//         renderItem={renderOrderCard}
//         contentContainerStyle={[
//           styles.listContent,
//           filteredOrders.length === 0 && styles.listEmptyGrow,
//         ]}
//         showsVerticalScrollIndicator={false}
//         refreshControl={
//           <RefreshControl
//             refreshing={refreshing}
//             onRefresh={() => loadOrders(true)}
//             colors={["#642D40"]}
//             tintColor="#642D40"
//           />
//         }
//         ListEmptyComponent={
//           <View style={styles.emptyState}>
//             <Ionicons name="receipt-outline" size={56} color="#642D40" />
//             <Text style={styles.emptyTitle}>Belum Ada Pesanan</Text>
//             <Text style={styles.emptySubtitle}>
//               {activeTab === "all"
//                 ? "Pilih tailor dan produk katalog untuk mulai memesan."
//                 : "Tidak ada pesanan pada kategori ini."}
//             </Text>
//           </View>
//         }
//       />
//     </SafeAreaView>
//   );
// }

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F9F6F6",
//     paddingTop: ANDROID_TOP_PADDING,
//   },
//   centered: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     padding: 24,
//   },
//   loadingText: { marginTop: 12, color: "#642D40", fontSize: 14 },
//   header: { paddingTop: 14, paddingBottom: 10 },
//   titleRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingHorizontal: 18,
//   },
//   backBtn: {
//     width: 34,
//     height: 34,
//     borderRadius: 17,
//     backgroundColor: "#F3EBEF",
//     alignItems: "center",
//     justifyContent: "center",
//     marginRight: 10,
//   },
//   title: {
//     fontSize: 24,
//     fontWeight: "bold",
//     color: "#642D40",
//   },
//   subtitle: {
//     fontSize: 13,
//     color: "#6B7280",
//     marginTop: 4,
//     lineHeight: 18,
//     paddingHorizontal: 18,
//   },
//   tabsRow: {
//     paddingHorizontal: 18,
//     paddingTop: 12,
//     paddingBottom: 4,
//   },
//   tabPill: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#FFF",
//     borderWidth: 1,
//     borderColor: "#E5E9F2",
//     borderRadius: 20,
//     paddingHorizontal: 13,
//     paddingVertical: 7,
//     marginRight: 8,
//   },
//   tabPillActive: {
//     backgroundColor: "#642D40",
//     borderColor: "#642D40",
//   },
//   tabText: { fontSize: 13, fontWeight: "600", color: "#4B5563" },
//   tabTextActive: { color: "#FFF" },
//   tabCountBadge: {
//     backgroundColor: "#F3EBEF",
//     borderRadius: 10,
//     paddingHorizontal: 6,
//     paddingVertical: 1,
//     marginLeft: 6,
//     minWidth: 20,
//     alignItems: "center",
//   },
//   tabCountBadgeActive: { backgroundColor: "rgba(255,255,255,0.22)" },
//   tabCountText: { fontSize: 11, fontWeight: "bold", color: "#642D40" },
//   tabCountTextActive: { color: "#FFF" },
//   listContent: {
//     paddingHorizontal: 18,
//     paddingTop: 8,
//     paddingBottom: 100,
//   },
//   listEmptyGrow: { flexGrow: 1, justifyContent: "center" },

//   waBtn: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: "#EBF7EF",
//     borderWidth: 1,
//     borderColor: "#B7E1C4",
//     borderRadius: 11,
//     paddingVertical: 10,
//     marginTop: 8,
//   },
//   waBtnText: {
//     color: "#1B7A3E",
//     fontSize: 13,
//     fontWeight: "600",
//   },

//   card: {
//     backgroundColor: "#FFF",
//     borderRadius: 16,
//     borderWidth: 1,
//     borderColor: "#E5E9F2",
//     padding: 15,
//     marginBottom: 13,
//     shadowColor: "#000",
//     shadowOffset: { width: 0, height: 1 },
//     shadowOpacity: 0.04,
//     shadowRadius: 4,
//     elevation: 2,
//   },
//   cardHighlightBlue: {
//     borderColor: "#90CAF9",
//     borderWidth: 1.5,
//   },
//   cardHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginBottom: 12,
//   },
//   statusBadge: {
//     paddingHorizontal: 10,
//     paddingVertical: 3,
//     borderRadius: 12,
//   },
//   statusText: { fontSize: 11, fontWeight: "bold" },
//   dateText: { fontSize: 11, color: "#6B7280" },
//   productRow: { flexDirection: "row", alignItems: "center" },
//   productThumb: {
//     width: 64,
//     height: 64,
//     borderRadius: 12,
//     backgroundColor: "#F3F4F6",
//   },
//   productThumbFallback: {
//     width: 64,
//     height: 64,
//     borderRadius: 12,
//     backgroundColor: "#F3EBEF",
//     justifyContent: "center",
//     alignItems: "center",
//   },
//   productInfo: { flex: 1, marginLeft: 12 },
//   atelierText: { fontSize: 12, color: "#6B7280", marginBottom: 2 },
//   productName: { fontSize: 15, fontWeight: "bold", color: "#1F2937" },
//   priceText: {
//     fontSize: 14,
//     fontWeight: "bold",
//     color: "#642D40",
//     marginTop: 4,
//   },
//   noteText: {
//     fontSize: 12,
//     color: "#4B5563",
//     fontStyle: "italic",
//     marginTop: 10,
//   },
//   rejectReasonBox: {
//     backgroundColor: "#FDECEE",
//     borderRadius: 10,
//     padding: 10,
//     marginTop: 10,
//   },
//   rejectReasonLabel: { fontSize: 11, fontWeight: "700", color: "#B22031" },
//   rejectReasonText: {
//     fontSize: 12,
//     color: "#7A1622",
//     marginTop: 2,
//     lineHeight: 17,
//   },
//   offerBox: {
//     backgroundColor: "#F0F7FF",
//     borderRadius: 12,
//     borderWidth: 1,
//     borderColor: "#BBDEFB",
//     padding: 12,
//     marginTop: 12,
//   },
//   offerHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginBottom: 4,
//   },
//   offerTitle: { fontSize: 13, fontWeight: "bold", color: "#1565C0" },
//   offerDesc: { fontSize: 12, color: "#1E3A5F", lineHeight: 18 },
//   tailorNoteBadge: {
//     backgroundColor: "#FFF",
//     borderRadius: 8,
//     borderWidth: 1,
//     borderColor: "#BBDEFB",
//     padding: 9,
//     marginTop: 8,
//   },
//   tailorNoteBadgeLabel: { fontSize: 11, fontWeight: "700", color: "#1565C0" },
//   tailorNoteBadgeText: {
//     fontSize: 12,
//     color: "#1E3A5F",
//     marginTop: 2,
//     lineHeight: 17,
//   },
//   boldText: { fontWeight: "bold" },
//   inlineIcon: { marginRight: 6 },
//   actionRow: {
//     flexDirection: "row",
//     marginTop: 12,
//   },
//   cancelBtn: {
//     flex: 1,
//     backgroundColor: "#FFF",
//     borderWidth: 1.5,
//     borderColor: "#B22031",
//     borderRadius: 10,
//     paddingVertical: 11,
//     alignItems: "center",
//     justifyContent: "center",
//     marginRight: 10,
//     minHeight: 44,
//   },
//   cancelBtnText: { color: "#B22031", fontWeight: "bold", fontSize: 13 },
//   acceptBtn: {
//     flex: 1.2,
//     backgroundColor: "#642D40",
//     borderRadius: 10,
//     paddingVertical: 11,
//     alignItems: "center",
//     justifyContent: "center",
//     minHeight: 44,
//   },
//   acceptBtnText: { color: "#FFF", fontWeight: "bold", fontSize: 13 },
//   callLinkBtn: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     marginTop: 10,
//     paddingTop: 6,
//   },
//   callLinkText: { fontSize: 12, color: "#1565C0", fontWeight: "600" },
//   pendingFooter: {
//     marginTop: 12,
//     paddingTop: 10,
//     borderTopWidth: 1,
//     borderTopColor: "#F3F4F6",
//   },
//   pendingInfoText: {
//     fontSize: 12,
//     color: "#6B7280",
//     lineHeight: 17,
//     marginBottom: 10,
//   },
//   smallCancelBtn: {
//     alignSelf: "flex-start",
//     borderWidth: 1,
//     borderColor: "#B22031",
//     borderRadius: 10,
//     paddingHorizontal: 14,
//     paddingVertical: 8,
//     minHeight: 36,
//     justifyContent: "center",
//   },
//   smallCancelText: { color: "#B22031", fontSize: 12, fontWeight: "600" },
//   progressBox: {
//     marginTop: 12,
//     paddingTop: 10,
//     borderTopWidth: 1,
//     borderTopColor: "#F3F4F6",
//   },
//   progressHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginBottom: 6,
//   },
//   progressStepName: { fontSize: 13, fontWeight: "bold", color: "#2E7D32" },
//   progressCounter: { fontSize: 11, fontWeight: "600", color: "#6B7280" },
//   progressTrack: {
//     height: 7,
//     backgroundColor: "#E8F5E9",
//     borderRadius: 4,
//     overflow: "hidden",
//   },
//   progressFill: {
//     height: "100%",
//     backgroundColor: "#2E7D32",
//     borderRadius: 4,
//   },
//   savedTailorNoteBox: {
//     backgroundColor: "#F9F6F6",
//     borderRadius: 8,
//     padding: 9,
//     marginTop: 10,
//   },
//   savedTailorNoteLabel: {
//     fontSize: 11,
//     fontWeight: "700",
//     color: "#642D40",
//   },
//   savedTailorNoteText: {
//     fontSize: 12,
//     color: "#374151",
//     marginTop: 2,
//     lineHeight: 17,
//   },
//   btnDisabled: { opacity: 0.65 },
//   emptyState: {
//     alignItems: "center",
//     paddingHorizontal: 28,
//     paddingVertical: 40,
//   },
//   emptyTitle: {
//     fontSize: 17,
//     fontWeight: "bold",
//     color: "#642D40",
//     marginTop: 12,
//     textAlign: "center",
//   },
//   emptySubtitle: {
//     fontSize: 13,
//     color: "#6B7280",
//     marginTop: 6,
//     textAlign: "center",
//     lineHeight: 20,
//   },
// });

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
  Linking,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../../config/supabase";
import { Ionicons } from "@expo/vector-icons";

const ORDER_COLUMNS =
  "id, customer_id, product_id, status, total_price, note, tailor_note, order_date, current_step";
const TAILOR_PROFILE_COLUMNS = "id, name, phone_number, avatar_url";
const ATELIER_COLUMNS = "id_user, atelier_name, address";

// Selaras dengan urutan step 1–10 di DashboardScreen.js tailor
const PROGRESS_STEPS = [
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
];

const TABS = [
  { key: "all", label: "Semua" },
  { key: "waiting_customer", label: "Konfirmasi Harga" },
  { key: "pending", label: "Menunggu Tailor" },
  { key: "active", label: "Dikerjakan" },
  { key: "closed", label: "Selesai/Batal" },
];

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
      pickField(raw, ["name", "product_name", "title", "nama_produk"]) ||
      "Produk Jahit",
    price: parsed !== null && Number.isFinite(parsed) ? parsed : null,
    category: pickField(raw, ["category", "kategori", "type"]) || "",
    imageUrl: pickField(raw, [
      "image_url",
      "photo_url",
      "image",
      "thumbnail_url",
      "foto_url",
    ]),
  };
};

const formatRupiah = (value, fallback = "Menunggu penawaran tailor") => {
  if (value === null || value === undefined || value === "") return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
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

const formatDateShort = (isoString) => {
  if (!isoString) return "-";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "-";
  return `${date.getDate()} ${MONTHS_ID[date.getMonth()]} ${date.getFullYear()}`;
};

const getStatusMeta = (status) => {
  const s = String(status || "").toLowerCase();
  if (s === "pending") {
    return {
      label: "Menunggu Tailor",
      bg: "#FFF3E0",
      color: "#B26A00",
      group: "pending",
    };
  }
  if (s === "waiting_customer") {
    return {
      label: "Konfirmasi Harga",
      bg: "#E3F2FD",
      color: "#1565C0",
      group: "waiting_customer",
    };
  }
  if (
    [
      "approved",
      "accepted",
      "diterima",
      "in_progress",
      "processing",
      "diproses",
    ].includes(s)
  ) {
    return {
      label:
        s === "approved" || s === "accepted" || s === "diterima"
          ? "Disetujui"
          : "Dikerjakan",
      bg: "#E8F5E9",
      color: "#2E7D32",
      group: "active",
    };
  }
  if (["completed", "done", "selesai"].includes(s)) {
    return {
      label: "Selesai",
      bg: "#E8F5E9",
      color: "#1B5E20",
      group: "closed",
    };
  }
  if (s === "cancelled" || s === "canceled") {
    return {
      label: "Dibatalkan",
      bg: "#F3F4F6",
      color: "#6B7280",
      group: "closed",
    };
  }
  if (s === "rejected" || s === "declined" || s === "ditolak") {
    return {
      label: "Ditolak Tailor",
      bg: "#FDECEE",
      color: "#B22031",
      group: "closed",
    };
  }
  return {
    label: status ? String(status) : "-",
    bg: "#F3EBEF",
    color: "#642D40",
    group: "all",
  };
};

export default function CustomerOrdersScreen({ navigation }) {
  const [userData, setUserData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [activeTab, setActiveTab] = useState("all");

  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState(null);

  const skipInitialFocusRef = useRef(true);
  const canGoBack = Boolean(navigation?.canGoBack?.());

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

      // 1. Ambil semua pesanan milik customer ini
      const { data: orderRows, error: ordersError } = await supabase
        .from("orders")
        .select(ORDER_COLUMNS)
        .eq("customer_id", session.id)
        .order("order_date", { ascending: false });

      if (ordersError) throw ordersError;

      if (!orderRows || orderRows.length === 0) {
        setOrders([]);
        return;
      }

      // 2. Ambil data produk
      const productIds = Array.from(
        new Set(orderRows.map((o) => o.product_id).filter(Boolean)),
      );

      const productMap = new Map();
      const tailorIdsSet = new Set();

      if (productIds.length > 0) {
        const { data: prodRows, error: prodError } = await supabase
          .from("products")
          .select("*")
          .in("id", productIds);

        if (prodError) {
          console.warn("Load products warning:", prodError.message);
        } else {
          (prodRows || []).forEach((raw) => {
            const norm = normalizeProduct(raw);
            productMap.set(norm.id, norm);
            if (norm.tailorUserId) tailorIdsSet.add(norm.tailorUserId);
          });
        }
      }

      // 3. Ambil nama atelier & kontak tailor (tanpa menarik kolom password)
      const tailorIds = Array.from(tailorIdsSet);
      const profileMap = new Map();
      const atelierMap = new Map();

      if (tailorIds.length > 0) {
        const [profRes, atelierRes] = await Promise.all([
          supabase
            .from("profiles")
            .select(TAILOR_PROFILE_COLUMNS)
            .in("id", tailorIds),
          supabase
            .from("tailor_profiles")
            .select(ATELIER_COLUMNS)
            .in("id_user", tailorIds),
        ]);

        if (!profRes.error) {
          (profRes.data || []).forEach((p) => profileMap.set(p.id, p));
        }
        if (!atelierRes.error) {
          (atelierRes.data || []).forEach((a) => atelierMap.set(a.id_user, a));
        }
      }

      const merged = orderRows.map((order) => {
        const product = productMap.get(order.product_id) || null;
        const tailorId = product?.tailorUserId || null;
        const prof = tailorId ? profileMap.get(tailorId) : null;
        const atelier = tailorId ? atelierMap.get(tailorId) : null;

        return {
          ...order,
          product,
          tailor: {
            id: tailorId,
            atelierName: atelier?.atelier_name || prof?.name || "Tailor",
            phoneNumber: prof?.phone_number || "",
          },
        };
      });

      setOrders(merged);
    } catch (err) {
      Alert.alert(
        "Gagal Memuat Pesanan",
        err?.message || "Periksa koneksi internet dan coba lagi.",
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
      all: orders.length,
      waiting_customer: 0,
      pending: 0,
      active: 0,
      closed: 0,
    };
    orders.forEach((o) => {
      const grp = getStatusMeta(o.status).group;
      if (counts[grp] !== undefined) counts[grp] += 1;
    });
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (activeTab === "all") return orders;
    return orders.filter((o) => getStatusMeta(o.status).group === activeTab);
  }, [orders, activeTab]);

  const executeAcceptPrice = async (order) => {
    if (!userData?.id) return;
    setProcessingId(order.id);
    try {
      const { data, error } = await supabase
        .from("orders")
        .update({
          status: "approved",
          current_step: 1,
        })
        .eq("id", order.id)
        .eq("customer_id", userData.id)
        .ilike("status", "waiting_customer")
        .select(ORDER_COLUMNS);

      if (error) throw error;

      if (!data || data.length === 0) {
        Alert.alert(
          "Status Berubah",
          "Pesanan ini sudah diperbarui sebelumnya. Daftar pesanan dimuat ulang.",
        );
        loadOrders(true);
        return;
      }

      const updated = data[0];
      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id
            ? {
                ...item,
                status: updated.status,
                current_step: updated.current_step,
              }
            : item,
        ),
      );

      Alert.alert(
        "Harga Disetujui",
        `Pesanan "${order.product?.name || "Produk"}" di ${order.tailor.atelierName} telah dikonfirmasi dengan harga ${formatRupiah(order.total_price)} dan masuk ke antrean produksi tailor.`,
      );
    } catch (err) {
      Alert.alert(
        "Gagal Menyetujui",
        err?.message || "Tidak dapat mengonfirmasi pesanan ini.",
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleNegoWA = async (order) => {
    const rawPhone = order?.tailor?.phoneNumber || "";
    const waNumber = formatPhoneForWA(rawPhone);

    if (!waNumber) {
      Alert.alert(
        "Nomor Belum Tersedia",
        "Nomor WhatsApp tailor belum dilengkapi di profilnya.",
      );
      return;
    }

    const productName = order?.product?.name || "Pesanan Jahit";
    const atelierName = order?.tailor?.atelierName || "Tailor";
    const shortId = order?.id
      ? String(order.id).slice(0, 8).toUpperCase()
      : "-";
    const priceText = formatRupiah(order?.total_price, "belum ditentukan");

    const message = [
      `Halo ${atelierName},`,
      `Saya ingin mendiskusikan penawaran harga pesanan saya:`,
      `- Kode Order: #${shortId}`,
      `- Produk: ${productName}`,
      `- Harga Penawaran: ${priceText}`,
      ``,
      `Apakah bisa menyesuaikan harga atau detail pengerjaannya? Terima kasih.`,
    ].join("\n");

    const waUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;

    try {
      await Linking.openURL(waUrl);
    } catch (_) {
      Alert.alert(
        "Gagal Membuka WhatsApp",
        `Pastikan WhatsApp terpasang di HP, atau hubungi manual: ${rawPhone}`,
      );
    }
  };

  const handleConfirmPricePress = (order) => {
    if (processingId) return;
    const noteInfo = order.tailor_note
      ? `\nCatatan Tailor: ${order.tailor_note}`
      : "";

    Alert.alert(
      "Setujui Harga?",
      `Tailor: ${order.tailor.atelierName}\nProduk: ${order.product?.name || "Produk Jahit"}\nTotal Harga: ${formatRupiah(order.total_price)}${noteInfo}\n\nSetelah disetujui, pesanan masuk ke antrean pengerjaan tailor.`,
      [
        { text: "Cek Lagi", style: "cancel" },
        {
          text: "Ya, Setuju",
          onPress: () => executeAcceptPrice(order),
        },
      ],
    );
  };

  const executeCancelOrder = async (order) => {
    if (!userData?.id) return;
    setProcessingId(order.id);
    try {
      const { data, error } = await supabase
        .from("orders")
        .update({
          status: "cancelled",
          current_step: 0,
        })
        .eq("id", order.id)
        .eq("customer_id", userData.id)
        .in("status", ["pending", "waiting_customer"])
        .select(ORDER_COLUMNS);

      if (error) throw error;

      if (!data || data.length === 0) {
        Alert.alert(
          "Tidak Bisa Dibatalkan",
          "Pesanan ini mungkin sudah diproses atau dibatalkan sebelumnya.",
        );
        loadOrders(true);
        return;
      }

      const updated = data[0];
      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id
            ? {
                ...item,
                status: updated.status,
                current_step: updated.current_step,
              }
            : item,
        ),
      );

      Alert.alert(
        "Pesanan Dibatalkan",
        `Pesanan "${order.product?.name || "Produk"}" berhasil dibatalkan.`,
      );
    } catch (err) {
      Alert.alert(
        "Gagal Membatalkan",
        err?.message || "Tidak dapat membatalkan pesanan ini.",
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleCancelPress = (order) => {
    if (processingId) return;
    const isPriceOffer =
      String(order.status || "").toLowerCase() === "waiting_customer";
    Alert.alert(
      isPriceOffer ? "Tolak Harga & Batalkan?" : "Batalkan Pesanan?",
      isPriceOffer
        ? `Jika harga ${formatRupiah(order.total_price)} kurang sesuai, pesanan "${order.product?.name || "Produk"}" akan dibatalkan.`
        : `Pesanan "${order.product?.name || "Produk"}" yang masih menunggu tailor akan dibatalkan.`,
      [
        { text: "Tidak", style: "cancel" },
        {
          text: "Ya, Batalkan",
          style: "destructive",
          onPress: () => executeCancelOrder(order),
        },
      ],
    );
  };

  const handleCallTailor = async (phoneNumber) => {
    const cleaned = (phoneNumber || "").replace(/[^0-9+]/g, "");
    if (!cleaned) return;
    try {
      await Linking.openURL(`tel:${cleaned}`);
    } catch (_) {
      Alert.alert("Kontak Tailor", `Nomor telepon: ${phoneNumber}`);
    }
  };

  const renderOrderCard = ({ item }) => {
    const statusLower = String(item.status || "").toLowerCase();
    const meta = getStatusMeta(item.status);
    const isWaitingCustomer = meta.group === "waiting_customer";
    const isPending = meta.group === "pending";
    const isActive = meta.group === "active";
    const isCompleted = statusLower === "completed";
    const isRejected = statusLower === "rejected";
    const isBusy = processingId === item.id;

    const safeStep = Math.min(
      Math.max(item.current_step || 1, 1),
      PROGRESS_STEPS.length,
    );
    const stepLabel = PROGRESS_STEPS[safeStep - 1];
    const progressPercent = Math.round(
      (safeStep / PROGRESS_STEPS.length) * 100,
    );

    return (
      <View
        style={[styles.card, isWaitingCustomer && styles.cardHighlightBlue]}
      >
        <View style={styles.cardHeader}>
          <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
            <Text style={[styles.statusText, { color: meta.color }]}>
              {meta.label}
            </Text>
          </View>
          <Text style={styles.dateText}>
            {formatDateShort(item.order_date)}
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
            <Text style={styles.atelierText} numberOfLines={1}>
              {item.tailor.atelierName}
            </Text>
            <Text style={styles.productName} numberOfLines={2}>
              {item.product?.name || "Produk Jahit"}
            </Text>
            <Text style={styles.priceText}>
              {formatRupiah(item.total_price)}
            </Text>
          </View>
        </View>

        {item.note ? (
          <Text style={styles.noteText} numberOfLines={2}>
            Catatan kamu: {item.note}
          </Text>
        ) : null}

        {/* Alasan Penolakan dari Tailor */}
        {isRejected && item.tailor_note ? (
          <View style={styles.rejectReasonBox}>
            <Text style={styles.rejectReasonLabel}>
              Alasan penolakan tailor:
            </Text>
            <Text style={styles.rejectReasonText}>{item.tailor_note}</Text>
          </View>
        ) : null}

        {/* Box Penawaran Harga — Customer Setujui, Nego WA, atau Tolak/Batalkan */}
        {isWaitingCustomer && (
          <View style={styles.offerBox}>
            <View style={styles.offerHeader}>
              <Ionicons
                name="pricetag-outline"
                size={16}
                color="#1565C0"
                style={styles.inlineIcon}
              />
              <Text style={styles.offerTitle}>
                Konfirmasi Harga dari Tailor
              </Text>
            </View>
            <Text style={styles.offerDesc}>
              Tailor menawarkan total biaya{" "}
              <Text style={styles.boldText}>
                {formatRupiah(item.total_price)}
              </Text>
              . Setujui untuk mulai dikerjakan, nego via WhatsApp, atau batalkan
              jika tidak sesuai.
            </Text>

            {item.tailor_note ? (
              <View style={styles.tailorNoteBadge}>
                <Text style={styles.tailorNoteBadgeLabel}>Catatan tailor:</Text>
                <Text style={styles.tailorNoteBadgeText}>
                  {item.tailor_note}
                </Text>
              </View>
            ) : null}

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.cancelBtn, isBusy && styles.btnDisabled]}
                onPress={() => handleCancelPress(item)}
                disabled={Boolean(processingId)}
                activeOpacity={0.8}
              >
                <Text style={styles.cancelBtnText}>Tolak / Batal</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.acceptBtn, isBusy && styles.btnDisabled]}
                onPress={() => handleConfirmPricePress(item)}
                disabled={Boolean(processingId)}
                activeOpacity={0.8}
              >
                {isBusy ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.acceptBtnText}>Setujui Harga</Text>
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.waBtn, isBusy && styles.btnDisabled]}
              onPress={() => handleNegoWA(item)}
              disabled={Boolean(processingId)}
              activeOpacity={0.8}
            >
              <Ionicons
                name="logo-whatsapp"
                size={16}
                color="#1B7A3E"
                style={styles.inlineIcon}
              />
              <Text style={styles.waBtnText}>Nego Harga via WA</Text>
            </TouchableOpacity>

            {item.tailor.phoneNumber ? (
              <TouchableOpacity
                style={styles.callLinkBtn}
                onPress={() => handleCallTailor(item.tailor.phoneNumber)}
                disabled={Boolean(processingId)}
              >
                <Ionicons
                  name="call-outline"
                  size={14}
                  color="#1565C0"
                  style={styles.inlineIcon}
                />
                <Text style={styles.callLinkText}>
                  Diskusi harga via telepon tailor
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}

        {/* Masih menunggu tailor (customer tetap boleh batal) */}
        {isPending && (
          <View style={styles.pendingFooter}>
            <Text style={styles.pendingInfoText}>
              Menunggu tailor mengecek ukuran &amp; mengirim penawaran harga.
            </Text>
            <TouchableOpacity
              style={[styles.smallCancelBtn, isBusy && styles.btnDisabled]}
              onPress={() => handleCancelPress(item)}
              disabled={Boolean(processingId)}
              activeOpacity={0.8}
            >
              {isBusy ? (
                <ActivityIndicator size="small" color="#B22031" />
              ) : (
                <Text style={styles.smallCancelText}>Batalkan Pesanan</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Progres pengerjaan setelah harga disetujui customer */}
        {(isActive || isCompleted) && (
          <View style={styles.progressBox}>
            <View style={styles.progressHeader}>
              <Text style={styles.progressStepName}>{stepLabel}</Text>
              <Text style={styles.progressCounter}>
                Step {safeStep}/{PROGRESS_STEPS.length}
              </Text>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[styles.progressFill, { width: `${progressPercent}%` }]}
              />
            </View>

            {item.tailor_note ? (
              <View style={styles.savedTailorNoteBox}>
                <Text style={styles.savedTailorNoteLabel}>Catatan tailor:</Text>
                <Text style={styles.savedTailorNoteText}>
                  {item.tailor_note}
                </Text>
              </View>
            ) : null}
          </View>
        )}
      </View>
    );
  };

  if (initialLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#642D40" />
          <Text style={styles.loadingText}>Memuat pesanan kamu...</Text>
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
            Silakan login kembali untuk melihat status pesanan kamu.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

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
          <Text style={styles.title}>Pesanan Saya</Text>
        </View>
        <Text style={styles.subtitle}>
          Pantau penawaran harga, konfirmasi pesanan, dan progres jahit
        </Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {TABS.map((tab) => {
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
      </View>

      <FlatList
        data={filteredOrders}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderOrderCard}
        contentContainerStyle={[
          styles.listContent,
          filteredOrders.length === 0 && styles.listEmptyGrow,
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadOrders(true)}
            colors={["#642D40"]}
            tintColor="#642D40"
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="receipt-outline" size={56} color="#642D40" />
            <Text style={styles.emptyTitle}>Belum Ada Pesanan</Text>
            <Text style={styles.emptySubtitle}>
              {activeTab === "all"
                ? "Pilih tailor dan produk katalog untuk mulai memesan."
                : "Tidak ada pesanan pada kategori ini."}
            </Text>
          </View>
        }
      />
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
  loadingText: { marginTop: 12, color: "#642D40", fontSize: 14 },
  header: { paddingTop: 14, paddingBottom: 10 },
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
  tabText: { fontSize: 13, fontWeight: "600", color: "#4B5563" },
  tabTextActive: { color: "#FFF" },
  tabCountBadge: {
    backgroundColor: "#F3EBEF",
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginLeft: 6,
    minWidth: 20,
    alignItems: "center",
  },
  tabCountBadgeActive: { backgroundColor: "rgba(255,255,255,0.22)" },
  tabCountText: { fontSize: 11, fontWeight: "bold", color: "#642D40" },
  tabCountTextActive: { color: "#FFF" },
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 100,
  },
  listEmptyGrow: { flexGrow: 1, justifyContent: "center" },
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
  cardHighlightBlue: {
    borderColor: "#90CAF9",
    borderWidth: 1.5,
  },
  cardHeader: {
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
  statusText: { fontSize: 11, fontWeight: "bold" },
  dateText: { fontSize: 11, color: "#6B7280" },
  productRow: { flexDirection: "row", alignItems: "center" },
  productThumb: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
  },
  productThumbFallback: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: "#F3EBEF",
    justifyContent: "center",
    alignItems: "center",
  },
  productInfo: { flex: 1, marginLeft: 12 },
  atelierText: { fontSize: 12, color: "#6B7280", marginBottom: 2 },
  productName: { fontSize: 15, fontWeight: "bold", color: "#1F2937" },
  priceText: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#642D40",
    marginTop: 4,
  },
  noteText: {
    fontSize: 12,
    color: "#4B5563",
    fontStyle: "italic",
    marginTop: 10,
  },
  rejectReasonBox: {
    backgroundColor: "#FDECEE",
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  rejectReasonLabel: { fontSize: 11, fontWeight: "700", color: "#B22031" },
  rejectReasonText: {
    fontSize: 12,
    color: "#7A1622",
    marginTop: 2,
    lineHeight: 17,
  },
  offerBox: {
    backgroundColor: "#F0F7FF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#BBDEFB",
    padding: 12,
    marginTop: 12,
  },
  offerHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  offerTitle: { fontSize: 13, fontWeight: "bold", color: "#1565C0" },
  offerDesc: { fontSize: 12, color: "#1E3A5F", lineHeight: 18 },
  tailorNoteBadge: {
    backgroundColor: "#FFF",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#BBDEFB",
    padding: 9,
    marginTop: 8,
  },
  tailorNoteBadgeLabel: { fontSize: 11, fontWeight: "700", color: "#1565C0" },
  tailorNoteBadgeText: {
    fontSize: 12,
    color: "#1E3A5F",
    marginTop: 2,
    lineHeight: 17,
  },
  boldText: { fontWeight: "bold" },
  inlineIcon: { marginRight: 6 },
  actionRow: {
    flexDirection: "row",
    marginTop: 12,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: "#FFF",
    borderWidth: 1.5,
    borderColor: "#B22031",
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    minHeight: 44,
  },
  cancelBtnText: { color: "#B22031", fontWeight: "bold", fontSize: 13 },
  acceptBtn: {
    flex: 1.2,
    backgroundColor: "#642D40",
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
  },
  acceptBtnText: { color: "#FFF", fontWeight: "bold", fontSize: 13 },
  waBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EBF7EF",
    borderWidth: 1,
    borderColor: "#B7E1C4",
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 10,
  },
  waBtnText: {
    color: "#1B7A3E",
    fontSize: 13,
    fontWeight: "600",
  },
  callLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    paddingTop: 6,
  },
  callLinkText: { fontSize: 12, color: "#1565C0", fontWeight: "600" },
  pendingFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  pendingInfoText: {
    fontSize: 12,
    color: "#6B7280",
    lineHeight: 17,
    marginBottom: 10,
  },
  smallCancelBtn: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "#B22031",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: "center",
  },
  smallCancelText: { color: "#B22031", fontSize: 12, fontWeight: "600" },
  progressBox: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  progressStepName: { fontSize: 13, fontWeight: "bold", color: "#2E7D32" },
  progressCounter: { fontSize: 11, fontWeight: "600", color: "#6B7280" },
  progressTrack: {
    height: 7,
    backgroundColor: "#E8F5E9",
    borderRadius: 4,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#2E7D32",
    borderRadius: 4,
  },
  savedTailorNoteBox: {
    backgroundColor: "#F9F6F6",
    borderRadius: 8,
    padding: 9,
    marginTop: 10,
  },
  savedTailorNoteLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#642D40",
  },
  savedTailorNoteText: {
    fontSize: 12,
    color: "#374151",
    marginTop: 2,
    lineHeight: 17,
  },
  btnDisabled: { opacity: 0.65 },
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
});
