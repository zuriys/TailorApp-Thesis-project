// import React, { useState, useEffect, useCallback } from "react";
// import {
//   View,
//   Text,
//   TextInput,
//   TouchableOpacity,
//   StyleSheet,
//   SafeAreaView,
//   ScrollView,
//   KeyboardAvoidingView,
//   Platform,
//   StatusBar,
//   Alert,
//   ActivityIndicator,
//   Image,
//   RefreshControl,
// } from "react-native";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import { supabase } from "../../config/supabase";
// import { Ionicons } from "@expo/vector-icons";

// const INITIAL_FORM = {
//   atelier_name: "",
//   address: "",
//   year_established: "",
//   description: "",
// };

// const TAILOR_COLUMNS =
//   "id, id_user, atelier_name, address, year_established, description";

// const ANDROID_TOP_PADDING =
//   Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0;

// export default function ProfileScreen() {
//   const [userData, setUserData] = useState(null);
//   const [accountProfile, setAccountProfile] = useState(null);
//   const [tailorId, setTailorId] = useState(null);
//   const [savedTailor, setSavedTailor] = useState(null);
//   const [initialLoading, setInitialLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);
//   const [saving, setSaving] = useState(false);
//   const [isEditing, setIsEditing] = useState(false);
//   const [form, setForm] = useState(INITIAL_FORM);

//   const syncFormFromRecord = (record) => {
//     if (!record) {
//       setForm(INITIAL_FORM);
//       return;
//     }
//     setForm({
//       atelier_name: record.atelier_name || "",
//       address: record.address || "",
//       year_established:
//         record.year_established != null ? String(record.year_established) : "",
//       description: record.description || "",
//     });
//   };

//   const loadProfile = useCallback(async (isRefresh = false) => {
//     if (isRefresh) {
//       setRefreshing(true);
//     } else {
//       setInitialLoading(true);
//     }

//     try {
//       const sessionRaw = await AsyncStorage.getItem("userSession");
//       if (!sessionRaw) {
//         setUserData(null);
//         setAccountProfile(null);
//         setTailorId(null);
//         setSavedTailor(null);
//         setForm(INITIAL_FORM);
//         setIsEditing(false);
//         return;
//       }

//       const session = JSON.parse(sessionRaw);
//       setUserData(session);

//       if (!session?.id) return;

//       const [profileRes, tailorRes] = await Promise.all([
//         supabase
//           .from("profiles")
//           .select("*")
//           .eq("id", session.id)
//           .maybeSingle(),
//         supabase
//           .from("tailor_profiles")
//           .select(TAILOR_COLUMNS)
//           .eq("id_user", session.id)
//           .maybeSingle(),
//       ]);

//       if (!profileRes.error && profileRes.data) {
//         setAccountProfile(profileRes.data);
//       } else if (profileRes.error) {
//         console.warn("Load profiles warning:", profileRes.error.message);
//       }

//       if (tailorRes.error) {
//         Alert.alert(
//           "Gagal Memuat Data Usaha",
//           tailorRes.error.message || "Terjadi kesalahan saat mengambil profil.",
//         );
//         return;
//       }

//       if (tailorRes.data) {
//         setTailorId(tailorRes.data.id);
//         setSavedTailor(tailorRes.data);
//         syncFormFromRecord(tailorRes.data);
//         if (!isRefresh) setIsEditing(false);
//       } else {
//         setTailorId(null);
//         setSavedTailor(null);
//         setForm(INITIAL_FORM);
//         if (!isRefresh) setIsEditing(true);
//       }
//     } catch (err) {
//       Alert.alert(
//         "Error",
//         err?.message || "Gagal memuat data profil. Coba lagi nanti.",
//       );
//     } finally {
//       setInitialLoading(false);
//       setRefreshing(false);
//     }
//   }, []);

//   useEffect(() => {
//     loadProfile();
//   }, [loadProfile]);

//   const handleCancelEdit = () => {
//     syncFormFromRecord(savedTailor);
//     setIsEditing(false);
//   };

//   const handleUpdate = async () => {
//     if (!userData?.id) {
//       Alert.alert("Sesi Tidak Valid", "Silakan login ulang terlebih dahulu.");
//       return;
//     }

//     const atelierName = form.atelier_name.trim();
//     const address = form.address.trim();
//     const description = form.description.trim();
//     const yearRaw = form.year_established.trim();

//     if (!atelierName) {
//       Alert.alert("Validasi", "Nama usaha (Atelier Name) wajib diisi.");
//       return;
//     }

//     if (!address) {
//       Alert.alert("Validasi", "Alamat usaha wajib diisi.");
//       return;
//     }

//     let yearEstablished = null;
//     if (yearRaw) {
//       const parsedYear = parseInt(yearRaw, 10);
//       const currentYear = new Date().getFullYear();
//       if (
//         Number.isNaN(parsedYear) ||
//         yearRaw.length !== 4 ||
//         parsedYear < 1900 ||
//         parsedYear > currentYear
//       ) {
//         Alert.alert(
//           "Tahun Tidak Valid",
//           `Masukkan tahun berdiri antara 1900 sampai ${currentYear}.`,
//         );
//         return;
//       }
//       yearEstablished = parsedYear;
//     }

//     setSaving(true);
//     try {
//       let targetId = tailorId;

//       if (!targetId) {
//         const { data: existing, error: checkError } = await supabase
//           .from("tailor_profiles")
//           .select("id")
//           .eq("id_user", userData.id)
//           .maybeSingle();

//         if (checkError) throw checkError;
//         targetId = existing?.id || null;
//       }

//       const payload = {
//         atelier_name: atelierName,
//         address,
//         year_established: yearEstablished,
//         description: description || null,
//       };

//       let result;
//       if (targetId) {
//         result = await supabase
//           .from("tailor_profiles")
//           .update(payload)
//           .eq("id", targetId)
//           .select(TAILOR_COLUMNS)
//           .single();
//       } else {
//         result = await supabase
//           .from("tailor_profiles")
//           .insert({
//             id_user: userData.id,
//             ...payload,
//           })
//           .select(TAILOR_COLUMNS)
//           .single();
//       }

//       if (result.error) throw result.error;

//       setTailorId(result.data.id);
//       setSavedTailor(result.data);
//       syncFormFromRecord(result.data);
//       setIsEditing(false);

//       Alert.alert("Success", "Data usaha berhasil diperbarui!");
//     } catch (err) {
//       Alert.alert(
//         "Gagal Menyimpan",
//         err?.message || "Tidak dapat menyimpan data usaha.",
//       );
//     } finally {
//       setSaving(false);
//     }
//   };

//   const handleLogout = () => {
//     Alert.alert("Sign Out", "Apakah kamu yakin ingin keluar dari akun?", [
//       { text: "Batal", style: "cancel" },
//       {
//         text: "Keluar",
//         style: "destructive",
//         onPress: async () => {
//           try {
//             await supabase.auth.signOut();
//           } catch (_) {
//             // Abaikan jika login tidak memakai Supabase Auth
//           }
//           await AsyncStorage.removeItem("userSession");
//           Alert.alert("Logout", "Sampai jumpa!");
//           // Tambahkan logika reset navigasi ke Login di App.js
//         },
//       },
//     ]);
//   };

//   const displayName =
//     accountProfile?.full_name ||
//     accountProfile?.name ||
//     accountProfile?.nama ||
//     userData?.full_name ||
//     userData?.name ||
//     userData?.nama ||
//     "Tailor";

//   const displayEmail = accountProfile?.email || userData?.email || "-";

//   const displayPhone =
//     accountProfile?.phone ||
//     accountProfile?.phone_number ||
//     accountProfile?.no_hp ||
//     accountProfile?.nomor_telepon ||
//     userData?.phone ||
//     userData?.phone_number ||
//     userData?.no_hp ||
//     userData?.nomor_telepon ||
//     "-";

//   const displayRole = accountProfile?.role || userData?.role || "tailor";

//   const avatarUrl =
//     accountProfile?.avatar_url ||
//     accountProfile?.photo_url ||
//     userData?.avatar_url ||
//     userData?.photo_url ||
//     null;

//   const getInitials = (name) => {
//     if (!name || name === "-") return "T";
//     const parts = name.trim().split(/\s+/);
//     if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
//     return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
//   };

//   const completedCount = [
//     savedTailor?.atelier_name,
//     savedTailor?.address,
//     savedTailor?.year_established,
//     savedTailor?.description,
//   ].filter(
//     (val) => val !== null && val !== undefined && String(val).trim() !== "",
//   ).length;
//   const totalFields = 4;
//   const isComplete = completedCount === totalFields;
//   const progressPercent = Math.round((completedCount / totalFields) * 100);

//   if (initialLoading) {
//     return (
//       <SafeAreaView style={styles.container}>
//         <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
//         <View style={styles.centered}>
//           <ActivityIndicator size="large" color="#642D40" />
//           <Text style={styles.loadingText}>Memuat profil...</Text>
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
//             Silakan login kembali untuk mengakses profil usaha.
//           </Text>
//           <TouchableOpacity
//             style={styles.saveButton}
//             onPress={() => loadProfile()}
//             activeOpacity={0.8}
//           >
//             <Text style={styles.saveText}>Muat Ulang</Text>
//           </TouchableOpacity>
//         </View>
//       </SafeAreaView>
//     );
//   }

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
//       <KeyboardAvoidingView
//         style={styles.flex}
//         behavior={Platform.OS === "ios" ? "padding" : undefined}
//       >
//         <ScrollView
//           contentContainerStyle={styles.content}
//           keyboardShouldPersistTaps="handled"
//           showsVerticalScrollIndicator={false}
//           refreshControl={
//             <RefreshControl
//               refreshing={refreshing}
//               onRefresh={() => loadProfile(true)}
//               colors={["#642D40"]}
//               tintColor="#642D40"
//             />
//           }
//         >
//           <Text style={styles.title}>Profil</Text>

//           {/* Header Akun */}
//           <View style={styles.card}>
//             <View style={styles.accountHeader}>
//               {avatarUrl ? (
//                 <Image source={{ uri: avatarUrl }} style={styles.avatar} />
//               ) : (
//                 <View style={styles.avatarFallback}>
//                   <Text style={styles.avatarInitials}>
//                     {getInitials(displayName)}
//                   </Text>
//                 </View>
//               )}

//               <View style={styles.accountHeaderInfo}>
//                 <Text style={styles.accountName} numberOfLines={1}>
//                   {displayName}
//                 </Text>
//                 <View style={styles.roleBadge}>
//                   <Ionicons name="cut-outline" size={12} color="#642D40" />
//                   <Text style={styles.roleText}>
//                     {String(displayRole).toUpperCase()}
//                   </Text>
//                 </View>
//               </View>
//             </View>

//             <View style={styles.divider} />

//             <View style={styles.infoRow}>
//               <Ionicons name="mail-outline" size={18} color="#642D40" />
//               <Text style={styles.infoLabel}>Email</Text>
//               <Text style={styles.infoValue} numberOfLines={1}>
//                 {displayEmail}
//               </Text>
//             </View>

//             <View style={[styles.infoRow, styles.noMarginBottom]}>
//               <Ionicons name="call-outline" size={18} color="#642D40" />
//               <Text style={styles.infoLabel}>Telepon</Text>
//               <Text style={styles.infoValue} numberOfLines={1}>
//                 {displayPhone}
//               </Text>
//             </View>
//           </View>

//           {/* Atelier Details: Mode Lihat / Mode Edit */}
//           <View style={styles.card}>
//             <View style={styles.cardHeaderRow}>
//               <View style={styles.cardHeaderLeft}>
//                 <Text style={styles.sectionTitle}>Atelier Details</Text>
//                 <Text style={styles.progressCaption}>
//                   {isComplete
//                     ? "Profil usaha sudah lengkap"
//                     : `${completedCount} dari ${totalFields} data terisi`}
//                 </Text>
//               </View>

//               {!isEditing && (
//                 <TouchableOpacity
//                   style={styles.editButton}
//                   onPress={() => setIsEditing(true)}
//                   activeOpacity={0.7}
//                 >
//                   <Ionicons name="create-outline" size={15} color="#642D40" />
//                   <Text style={styles.editButtonText}>
//                     {isComplete ? "Edit" : "Lengkapi"}
//                   </Text>
//                 </TouchableOpacity>
//               )}
//             </View>

//             {/* Progress Bar */}
//             <View style={styles.progressTrack}>
//               <View
//                 style={[
//                   styles.progressFill,
//                   {
//                     width: `${progressPercent}%`,
//                     backgroundColor: isComplete ? "#2E7D32" : "#642D40",
//                   },
//                 ]}
//               />
//             </View>

//             {!isEditing ? (
//               <View style={styles.detailList}>
//                 <View style={styles.detailItem}>
//                   <Ionicons
//                     name="business-outline"
//                     size={18}
//                     color="#642D40"
//                     style={styles.detailIcon}
//                   />
//                   <View style={styles.detailTextWrap}>
//                     <Text style={styles.summaryLabel}>Nama Usaha</Text>
//                     <Text
//                       style={
//                         savedTailor?.atelier_name
//                           ? styles.summaryValue
//                           : styles.summaryEmpty
//                       }
//                     >
//                       {savedTailor?.atelier_name || "Belum diisi"}
//                     </Text>
//                   </View>
//                 </View>

//                 <View style={styles.detailItem}>
//                   <Ionicons
//                     name="location-outline"
//                     size={18}
//                     color="#642D40"
//                     style={styles.detailIcon}
//                   />
//                   <View style={styles.detailTextWrap}>
//                     <Text style={styles.summaryLabel}>Alamat Usaha</Text>
//                     <Text
//                       style={
//                         savedTailor?.address
//                           ? styles.summaryValue
//                           : styles.summaryEmpty
//                       }
//                     >
//                       {savedTailor?.address || "Belum diisi"}
//                     </Text>
//                   </View>
//                 </View>

//                 <View style={styles.detailItem}>
//                   <Ionicons
//                     name="calendar-outline"
//                     size={18}
//                     color="#642D40"
//                     style={styles.detailIcon}
//                   />
//                   <View style={styles.detailTextWrap}>
//                     <Text style={styles.summaryLabel}>Tahun Berdiri</Text>
//                     <Text
//                       style={
//                         savedTailor?.year_established != null
//                           ? styles.summaryValue
//                           : styles.summaryEmpty
//                       }
//                     >
//                       {savedTailor?.year_established != null
//                         ? String(savedTailor.year_established)
//                         : "Belum diisi"}
//                     </Text>
//                   </View>
//                 </View>

//                 <View style={[styles.detailItem, styles.noMarginBottom]}>
//                   <Ionicons
//                     name="document-text-outline"
//                     size={18}
//                     color="#642D40"
//                     style={styles.detailIcon}
//                   />
//                   <View style={styles.detailTextWrap}>
//                     <Text style={styles.summaryLabel}>Deskripsi Usaha</Text>
//                     <Text
//                       style={
//                         savedTailor?.description
//                           ? styles.summaryValue
//                           : styles.summaryEmpty
//                       }
//                     >
//                       {savedTailor?.description || "Belum diisi"}
//                     </Text>
//                   </View>
//                 </View>
//               </View>
//             ) : (
//               <View style={styles.formWrap}>
//                 <Text style={styles.label}>
//                   Nama Usaha <Text style={styles.required}>*</Text>
//                 </Text>
//                 <TextInput
//                   style={styles.input}
//                   placeholder="Contoh: Jahit Rapi Atelier"
//                   placeholderTextColor="#9CA3AF"
//                   value={form.atelier_name}
//                   onChangeText={(v) =>
//                     setForm((prev) => ({ ...prev, atelier_name: v }))
//                   }
//                   returnKeyType="next"
//                   editable={!saving}
//                 />

//                 <Text style={styles.label}>
//                   Alamat Usaha <Text style={styles.required}>*</Text>
//                 </Text>
//                 <TextInput
//                   style={[styles.input, styles.multilineInput]}
//                   placeholder="Masukkan alamat lengkap usaha"
//                   placeholderTextColor="#9CA3AF"
//                   value={form.address}
//                   onChangeText={(v) =>
//                     setForm((prev) => ({ ...prev, address: v }))
//                   }
//                   multiline
//                   numberOfLines={3}
//                   textAlignVertical="top"
//                   editable={!saving}
//                 />

//                 <Text style={styles.label}>Tahun Berdiri</Text>
//                 <TextInput
//                   style={styles.input}
//                   placeholder="Contoh: 2020"
//                   placeholderTextColor="#9CA3AF"
//                   value={form.year_established}
//                   onChangeText={(v) =>
//                     setForm((prev) => ({
//                       ...prev,
//                       year_established: v.replace(/[^0-9]/g, ""),
//                     }))
//                   }
//                   keyboardType="number-pad"
//                   maxLength={4}
//                   editable={!saving}
//                 />

//                 <Text style={styles.label}>Deskripsi Usaha</Text>
//                 <TextInput
//                   style={[styles.input, styles.descriptionInput]}
//                   placeholder="Ceritakan layanan jahit dan spesialisasi usaha"
//                   placeholderTextColor="#9CA3AF"
//                   value={form.description}
//                   onChangeText={(v) =>
//                     setForm((prev) => ({ ...prev, description: v }))
//                   }
//                   multiline
//                   numberOfLines={4}
//                   textAlignVertical="top"
//                   editable={!saving}
//                 />

//                 <View style={styles.formActions}>
//                   {savedTailor && (
//                     <TouchableOpacity
//                       style={styles.cancelButton}
//                       onPress={handleCancelEdit}
//                       disabled={saving}
//                       activeOpacity={0.7}
//                     >
//                       <Text style={styles.cancelText}>Batal</Text>
//                     </TouchableOpacity>
//                   )}

//                   <TouchableOpacity
//                     style={[
//                       styles.saveButton,
//                       styles.saveButtonFlex,
//                       saving && styles.saveButtonDisabled,
//                     ]}
//                     onPress={handleUpdate}
//                     disabled={saving}
//                     activeOpacity={0.8}
//                   >
//                     {saving ? (
//                       <ActivityIndicator size="small" color="#FFF" />
//                     ) : (
//                       <Text style={styles.saveText}>Save Profile</Text>
//                     )}
//                   </TouchableOpacity>
//                 </View>
//               </View>
//             )}
//           </View>

//           <TouchableOpacity
//             style={styles.logoutButton}
//             onPress={handleLogout}
//             activeOpacity={0.7}
//           >
//             <Ionicons
//               name="log-out-outline"
//               size={20}
//               color="#B22031"
//               style={styles.logoutIcon}
//             />
//             <Text style={styles.logoutText}>Sign Out</Text>
//           </TouchableOpacity>
//         </ScrollView>
//       </KeyboardAvoidingView>
//     </SafeAreaView>
//   );
// }

// const styles = StyleSheet.create({
//   flex: {
//     flex: 1,
//   },
//   container: {
//     flex: 1,
//     backgroundColor: "#F9F6F6",
//     paddingTop: ANDROID_TOP_PADDING,
//   },
//   content: {
//     paddingHorizontal: 18,
//     paddingTop: 14,
//     paddingBottom: 100,
//   },
//   centered: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     padding: 24,
//   },
//   loadingText: {
//     marginTop: 12,
//     color: "#642D40",
//     fontSize: 14,
//   },
//   emptyTitle: {
//     marginTop: 12,
//     fontSize: 18,
//     fontWeight: "bold",
//     color: "#642D40",
//   },
//   emptySubtitle: {
//     marginTop: 6,
//     marginBottom: 20,
//     fontSize: 14,
//     color: "#6B7280",
//     textAlign: "center",
//   },
//   title: {
//     fontSize: 24,
//     fontWeight: "bold",
//     color: "#642D40",
//     marginBottom: 14,
//   },
//   card: {
//     backgroundColor: "#FFF",
//     borderRadius: 16,
//     borderWidth: 1,
//     borderColor: "#E5E9F2",
//     padding: 16,
//     marginBottom: 14,
//     shadowColor: "#000",
//     shadowOffset: { width: 0, height: 1 },
//     shadowOpacity: 0.04,
//     shadowRadius: 4,
//     elevation: 2,
//   },
//   accountHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//   },
//   avatar: {
//     width: 58,
//     height: 58,
//     borderRadius: 29,
//     borderWidth: 2,
//     borderColor: "#642D40",
//   },
//   avatarFallback: {
//     width: 58,
//     height: 58,
//     borderRadius: 29,
//     backgroundColor: "#F3EBEF",
//     justifyContent: "center",
//     alignItems: "center",
//     borderWidth: 1,
//     borderColor: "#E5E9F2",
//   },
//   avatarInitials: {
//     fontSize: 21,
//     fontWeight: "bold",
//     color: "#642D40",
//   },
//   accountHeaderInfo: {
//     flex: 1,
//     marginLeft: 14,
//   },
//   accountName: {
//     fontSize: 18,
//     fontWeight: "bold",
//     color: "#1F2937",
//     marginBottom: 6,
//   },
//   roleBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     alignSelf: "flex-start",
//     backgroundColor: "#F3EBEF",
//     paddingHorizontal: 10,
//     paddingVertical: 4,
//     borderRadius: 20,
//   },
//   roleText: {
//     fontSize: 11,
//     fontWeight: "bold",
//     color: "#642D40",
//     marginLeft: 4,
//   },
//   divider: {
//     height: 1,
//     backgroundColor: "#E5E9F2",
//     marginVertical: 14,
//   },
//   infoRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginBottom: 10,
//   },
//   noMarginBottom: {
//     marginBottom: 0,
//   },
//   infoLabel: {
//     fontSize: 13,
//     color: "#6B7280",
//     marginLeft: 10,
//     width: 72,
//   },
//   infoValue: {
//     flex: 1,
//     flexShrink: 1,
//     fontSize: 14,
//     color: "#1F2937",
//     fontWeight: "500",
//     textAlign: "right",
//   },
//   cardHeaderRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginBottom: 10,
//   },
//   cardHeaderLeft: {
//     flex: 1,
//     paddingRight: 8,
//   },
//   sectionTitle: {
//     fontSize: 16,
//     fontWeight: "bold",
//     color: "#642D40",
//   },
//   progressCaption: {
//     fontSize: 12,
//     color: "#6B7280",
//     marginTop: 2,
//   },
//   editButton: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F3EBEF",
//     paddingHorizontal: 12,
//     paddingVertical: 7,
//     borderRadius: 20,
//   },
//   editButtonText: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#642D40",
//     marginLeft: 4,
//   },
//   progressTrack: {
//     height: 6,
//     backgroundColor: "#EFEAEF",
//     borderRadius: 3,
//     overflow: "hidden",
//     marginBottom: 16,
//   },
//   progressFill: {
//     height: "100%",
//     borderRadius: 3,
//   },
//   detailList: {
//     marginTop: 2,
//   },
//   detailItem: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     marginBottom: 14,
//   },
//   detailIcon: {
//     marginTop: 2,
//     marginRight: 10,
//   },
//   detailTextWrap: {
//     flex: 1,
//   },
//   summaryLabel: {
//     fontSize: 12,
//     color: "#6B7280",
//     marginBottom: 2,
//   },
//   summaryValue: {
//     fontSize: 14,
//     color: "#1F2937",
//     fontWeight: "500",
//     lineHeight: 20,
//   },
//   summaryEmpty: {
//     fontSize: 14,
//     color: "#9CA3AF",
//     fontStyle: "italic",
//   },
//   formWrap: {
//     marginTop: 2,
//   },
//   label: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#374151",
//     marginBottom: 6,
//   },
//   required: {
//     color: "#B22031",
//   },
//   input: {
//     backgroundColor: "#F9F6F6",
//     borderWidth: 1,
//     borderColor: "#E5E9F2",
//     borderRadius: 12,
//     paddingHorizontal: 14,
//     paddingVertical: 12,
//     marginBottom: 12,
//     fontSize: 14,
//     color: "#1F2937",
//   },
//   multilineInput: {
//     minHeight: 74,
//   },
//   descriptionInput: {
//     minHeight: 92,
//   },
//   formActions: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 4,
//   },
//   cancelButton: {
//     paddingVertical: 14,
//     paddingHorizontal: 18,
//     borderRadius: 12,
//     borderWidth: 1,
//     borderColor: "#E5E9F2",
//     backgroundColor: "#FFF",
//     marginRight: 10,
//     minHeight: 48,
//     justifyContent: "center",
//     alignItems: "center",
//   },
//   cancelText: {
//     color: "#374151",
//     fontWeight: "600",
//     fontSize: 14,
//   },
//   saveButton: {
//     backgroundColor: "#642D40",
//     paddingVertical: 14,
//     paddingHorizontal: 20,
//     borderRadius: 12,
//     alignItems: "center",
//     justifyContent: "center",
//     minHeight: 48,
//   },
//   saveButtonFlex: {
//     flex: 1,
//   },
//   saveButtonDisabled: {
//     opacity: 0.7,
//   },
//   saveText: {
//     color: "#FFF",
//     fontWeight: "bold",
//     fontSize: 15,
//   },
//   logoutButton: {
//     flexDirection: "row",
//     justifyContent: "center",
//     alignItems: "center",
//     marginTop: 6,
//     paddingVertical: 14,
//     borderRadius: 12,
//     borderWidth: 1,
//     borderColor: "#B22031",
//     backgroundColor: "#FFF",
//   },
//   logoutIcon: {
//     marginRight: 8,
//   },
//   logoutText: {
//     color: "#B22031",
//     fontWeight: "bold",
//     fontSize: 15,
//   },
// });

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
  Platform,
  StatusBar,
  Alert,
  ActivityIndicator,
  Image,
  RefreshControl,
  Modal,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { supabase } from "../../config/supabase";
import { Ionicons } from "@expo/vector-icons";

const PROFILE_COLUMNS =
  "id, name, email, role, phone_number, avatar_url, created_at";

const TAILOR_COLUMNS =
  "id, id_user, atelier_name, address, year_established, description";

const INITIAL_TAILOR_FORM = {
  atelier_name: "",
  address: "",
  year_established: "",
  description: "",
};

const ANDROID_TOP_PADDING =
  Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0;

// Konversi base64 ke Uint8Array tanpa library tambahan (aman di Android & iOS)
const base64ToUint8Array = (base64) => {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, "");
  const len = clean.length;
  let padding = 0;
  if (clean.endsWith("==")) padding = 2;
  else if (clean.endsWith("=")) padding = 1;

  const bufferLength = Math.floor((len * 3) / 4) - padding;
  const bytes = new Uint8Array(bufferLength);

  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const enc1 = chars.indexOf(clean[i]);
    const enc2 = chars.indexOf(clean[i + 1]);
    const enc3 = chars.indexOf(clean[i + 2]);
    const enc4 = chars.indexOf(clean[i + 3]);

    bytes[p++] = (enc1 << 2) | (enc2 >> 4);
    if (enc3 !== -1 && p < bufferLength) {
      bytes[p++] = ((enc2 & 15) << 4) | (enc3 >> 2);
    }
    if (enc4 !== -1 && p < bufferLength) {
      bytes[p++] = ((enc3 & 3) << 6) | enc4;
    }
  }
  return bytes;
};

export default function ProfileScreen() {
  const [userData, setUserData] = useState(null);
  const [accountProfile, setAccountProfile] = useState(null);
  const [tailorId, setTailorId] = useState(null);
  const [savedTailor, setSavedTailor] = useState(null);

  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingTailor, setSavingTailor] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [isEditingTailor, setIsEditingTailor] = useState(false);
  const [form, setForm] = useState(INITIAL_TAILOR_FORM);

  // Modal Edit Akun (name & phone_number)
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [accountForm, setAccountForm] = useState({
    name: "",
    phone_number: "",
  });
  const [savingAccount, setSavingAccount] = useState(false);

  // Modal Ubah Password
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showPasswords, setShowPasswords] = useState({
    old: false,
    new: false,
    confirm: false,
  });
  const [changingPassword, setChangingPassword] = useState(false);

  const syncTailorForm = (record) => {
    if (!record) {
      setForm(INITIAL_TAILOR_FORM);
      return;
    }
    setForm({
      atelier_name: record.atelier_name || "",
      address: record.address || "",
      year_established:
        record.year_established != null ? String(record.year_established) : "",
      description: record.description || "",
    });
  };

  const syncSessionCache = async (updatedProfile) => {
    try {
      const merged = {
        ...(userData || {}),
        id: updatedProfile.id,
        name: updatedProfile.name,
        email: updatedProfile.email,
        role: updatedProfile.role,
        phone_number: updatedProfile.phone_number,
        avatar_url: updatedProfile.avatar_url,
      };
      setUserData(merged);
      await AsyncStorage.setItem("userSession", JSON.stringify(merged));
    } catch (_) {
      // Abaikan jika gagal update cache lokal
    }
  };

  const loadProfile = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setInitialLoading(true);

    try {
      const sessionRaw = await AsyncStorage.getItem("userSession");
      if (!sessionRaw) {
        setUserData(null);
        setAccountProfile(null);
        setTailorId(null);
        setSavedTailor(null);
        setForm(INITIAL_TAILOR_FORM);
        setIsEditingTailor(false);
        return;
      }

      const session = JSON.parse(sessionRaw);
      setUserData(session);
      if (!session?.id) return;

      const [profileRes, tailorRes] = await Promise.all([
        supabase
          .from("profiles")
          .select(PROFILE_COLUMNS)
          .eq("id", session.id)
          .maybeSingle(),
        supabase
          .from("tailor_profiles")
          .select(TAILOR_COLUMNS)
          .eq("id_user", session.id)
          .maybeSingle(),
      ]);

      if (profileRes.error) {
        console.warn("Load profiles error:", profileRes.error.message);
      } else if (profileRes.data) {
        setAccountProfile(profileRes.data);
      }

      if (tailorRes.error) {
        Alert.alert(
          "Gagal Memuat Data Usaha",
          tailorRes.error.message || "Terjadi kesalahan saat mengambil profil.",
        );
        return;
      }

      if (tailorRes.data) {
        setTailorId(tailorRes.data.id);
        setSavedTailor(tailorRes.data);
        syncTailorForm(tailorRes.data);
        if (!isRefresh) setIsEditingTailor(false);
      } else {
        setTailorId(null);
        setSavedTailor(null);
        setForm(INITIAL_TAILOR_FORM);
        if (!isRefresh) setIsEditingTailor(true);
      }
    } catch (err) {
      Alert.alert(
        "Error",
        err?.message || "Gagal memuat data profil. Coba lagi nanti.",
      );
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handlePickAndUploadAvatar = async () => {
    if (!userData?.id || uploadingAvatar) return;

    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "Izin Ditolak",
          "Izinkan akses galeri di pengaturan HP untuk memilih foto profil.",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        // Jika memakai Expo SDK <= 51, ganti menjadi ImagePicker.MediaTypeOptions.Images
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      if (!asset.base64) {
        Alert.alert("Gagal", "Data gambar tidak terbaca. Coba foto lain.");
        return;
      }

      const estimatedBytes = Math.floor((asset.base64.length * 3) / 4);
      if (estimatedBytes > 5 * 1024 * 1024) {
        Alert.alert("Ukuran Terlalu Besar", "Maksimal ukuran foto 5 MB.");
        return;
      }

      setUploadingAvatar(true);

      const rawExt = asset.uri.split(".").pop()?.toLowerCase() || "jpg";
      const safeExt = ["jpg", "jpeg", "png", "webp"].includes(rawExt)
        ? rawExt
        : "jpg";
      const contentType =
        asset.mimeType ||
        (safeExt === "jpg" ? "image/jpeg" : `image/${safeExt}`);
      const filePath = `${userData.id}/avatar_${Date.now()}.${safeExt}`;

      const binaryData = base64ToUint8Array(asset.base64);

      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, binaryData.buffer, {
          contentType,
          upsert: true,
        });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from("avatars")
        .getPublicUrl(filePath);

      const newAvatarUrl = publicUrlData.publicUrl;

      const { data: updatedProfile, error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: newAvatarUrl })
        .eq("id", userData.id)
        .select(PROFILE_COLUMNS)
        .single();

      if (updateError) throw updateError;

      setAccountProfile(updatedProfile);
      await syncSessionCache(updatedProfile);

      Alert.alert("Berhasil", "Foto profil berhasil diperbarui.");
    } catch (err) {
      Alert.alert(
        "Gagal Upload Foto",
        err?.message || "Tidak dapat mengunggah foto profil.",
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const openAccountModal = () => {
    setAccountForm({
      name: accountProfile?.name || userData?.name || "",
      phone_number:
        accountProfile?.phone_number || userData?.phone_number || "",
    });
    setAccountModalVisible(true);
  };

  const handleSaveAccount = async () => {
    if (!userData?.id) return;

    const trimmedName = accountForm.name.trim();
    const trimmedPhone = accountForm.phone_number.trim();

    if (!trimmedName) {
      Alert.alert("Validasi", "Nama lengkap tidak boleh kosong.");
      return;
    }

    if (trimmedPhone && !/^[0-9+()\-\s]{8,20}$/.test(trimmedPhone)) {
      Alert.alert("Validasi", "Format nomor telepon tidak valid.");
      return;
    }

    setSavingAccount(true);
    try {
      const { data, error } = await supabase
        .from("profiles")
        .update({
          name: trimmedName,
          phone_number: trimmedPhone || null,
        })
        .eq("id", userData.id)
        .select(PROFILE_COLUMNS)
        .single();

      if (error) throw error;

      setAccountProfile(data);
      await syncSessionCache(data);
      setAccountModalVisible(false);
      Alert.alert("Berhasil", "Data akun berhasil diperbarui.");
    } catch (err) {
      Alert.alert(
        "Gagal Menyimpan",
        err?.message || "Tidak dapat memperbarui data akun.",
      );
    } finally {
      setSavingAccount(false);
    }
  };

  const openPasswordModal = () => {
    setPasswordForm({
      oldPassword: "",
      newPassword: "",
      confirmPassword: "",
    });
    setShowPasswords({ old: false, new: false, confirm: false });
    setPasswordModalVisible(true);
  };

  const handleChangePassword = async () => {
    if (!userData?.id) return;

    const { oldPassword, newPassword, confirmPassword } = passwordForm;

    if (!oldPassword || !newPassword || !confirmPassword) {
      Alert.alert("Validasi", "Semua kolom password wajib diisi.");
      return;
    }

    if (newPassword.length < 6) {
      Alert.alert("Validasi", "Password baru minimal 6 karakter.");
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert("Validasi", "Konfirmasi password baru tidak cocok.");
      return;
    }

    if (oldPassword === newPassword) {
      Alert.alert(
        "Validasi",
        "Password baru harus berbeda dari password lama.",
      );
      return;
    }

    setChangingPassword(true);
    try {
      // Opsi A: memanggil fungsi RPC Supabase change_user_password
      // Jika memakai Opsi B (FastAPI), ganti blok ini dengan fetch("/auth/change-password")
      const { data, error } = await supabase.rpc("change_user_password", {
        p_user_id: userData.id,
        p_old_password: oldPassword,
        p_new_password: newPassword,
      });

      if (error) throw error;

      if (!data?.success) {
        Alert.alert(
          "Gagal",
          data?.message || "Password tidak dapat diperbarui.",
        );
        return;
      }

      setPasswordModalVisible(false);
      Alert.alert("Berhasil", data.message || "Password berhasil diperbarui.");
    } catch (err) {
      Alert.alert(
        "Error",
        err?.message || "Terjadi kesalahan saat mengubah password.",
      );
    } finally {
      setChangingPassword(false);
    }
  };

  const handleCancelTailorEdit = () => {
    syncTailorForm(savedTailor);
    setIsEditingTailor(false);
  };

  const handleUpdateTailor = async () => {
    if (!userData?.id) {
      Alert.alert("Sesi Tidak Valid", "Silakan login ulang terlebih dahulu.");
      return;
    }

    const atelierName = form.atelier_name.trim();
    const address = form.address.trim();
    const description = form.description.trim();
    const yearRaw = form.year_established.trim();

    if (!atelierName) {
      Alert.alert("Validasi", "Nama usaha (Atelier Name) wajib diisi.");
      return;
    }

    if (!address) {
      Alert.alert("Validasi", "Alamat usaha wajib diisi.");
      return;
    }

    let yearEstablished = null;
    if (yearRaw) {
      const parsedYear = parseInt(yearRaw, 10);
      const currentYear = new Date().getFullYear();
      if (
        Number.isNaN(parsedYear) ||
        yearRaw.length !== 4 ||
        parsedYear < 1900 ||
        parsedYear > currentYear
      ) {
        Alert.alert(
          "Tahun Tidak Valid",
          `Masukkan tahun berdiri antara 1900 sampai ${currentYear}.`,
        );
        return;
      }
      yearEstablished = parsedYear;
    }

    setSavingTailor(true);
    try {
      let targetId = tailorId;

      if (!targetId) {
        const { data: existing, error: checkError } = await supabase
          .from("tailor_profiles")
          .select("id")
          .eq("id_user", userData.id)
          .maybeSingle();

        if (checkError) throw checkError;
        targetId = existing?.id || null;
      }

      const payload = {
        atelier_name: atelierName,
        address,
        year_established: yearEstablished,
        description: description || null,
      };

      let result;
      if (targetId) {
        result = await supabase
          .from("tailor_profiles")
          .update(payload)
          .eq("id", targetId)
          .select(TAILOR_COLUMNS)
          .single();
      } else {
        result = await supabase
          .from("tailor_profiles")
          .insert({
            id_user: userData.id,
            ...payload,
          })
          .select(TAILOR_COLUMNS)
          .single();
      }

      if (result.error) throw result.error;

      setTailorId(result.data.id);
      setSavedTailor(result.data);
      syncTailorForm(result.data);
      setIsEditingTailor(false);

      Alert.alert("Success", "Data usaha berhasil diperbarui!");
    } catch (err) {
      Alert.alert(
        "Gagal Menyimpan",
        err?.message || "Tidak dapat menyimpan data usaha.",
      );
    } finally {
      setSavingTailor(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Sign Out", "Apakah kamu yakin ingin keluar dari akun?", [
      { text: "Batal", style: "cancel" },
      {
        text: "Keluar",
        style: "destructive",
        onPress: async () => {
          await AsyncStorage.removeItem("userSession");
          Alert.alert("Logout", "Sampai jumpa!");
          // Tambahkan logika reset navigasi ke Login di App.js
        },
      },
    ]);
  };

  const displayName = accountProfile?.name || userData?.name || "Tailor";
  const displayEmail = accountProfile?.email || userData?.email || "-";
  const displayPhone = accountProfile?.phone_number || "";
  const displayRole = accountProfile?.role || userData?.role || "tailor";
  const avatarUrl = accountProfile?.avatar_url || userData?.avatar_url || null;

  const getInitials = (name) => {
    if (!name || name === "-") return "T";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
  };

  const completedCount = [
    savedTailor?.atelier_name,
    savedTailor?.address,
    savedTailor?.year_established,
    savedTailor?.description,
  ].filter(
    (val) => val !== null && val !== undefined && String(val).trim() !== "",
  ).length;
  const totalFields = 4;
  const isComplete = completedCount === totalFields;
  const progressPercent = Math.round((completedCount / totalFields) * 100);

  if (initialLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#642D40" />
          <Text style={styles.loadingText}>Memuat profil...</Text>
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
            Silakan login kembali untuk mengakses profil usaha.
          </Text>
          <TouchableOpacity
            style={styles.saveButton}
            onPress={() => loadProfile()}
            activeOpacity={0.8}
          >
            <Text style={styles.saveText}>Muat Ulang</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadProfile(true)}
              colors={["#642D40"]}
              tintColor="#642D40"
            />
          }
        >
          <Text style={styles.title}>Profil</Text>

          {/* Kartu Data Akun & Foto Profil */}
          <View style={styles.card}>
            <View style={styles.accountHeader}>
              <TouchableOpacity
                onPress={handlePickAndUploadAvatar}
                disabled={uploadingAvatar}
                activeOpacity={0.8}
                style={styles.avatarWrapper}
              >
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} style={styles.avatar} />
                ) : (
                  <View style={styles.avatarFallback}>
                    <Text style={styles.avatarInitials}>
                      {getInitials(displayName)}
                    </Text>
                  </View>
                )}

                <View style={styles.cameraBadge}>
                  {uploadingAvatar ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Ionicons name="camera" size={14} color="#FFF" />
                  )}
                </View>
              </TouchableOpacity>

              <View style={styles.accountHeaderInfo}>
                <Text style={styles.accountName} numberOfLines={1}>
                  {displayName}
                </Text>
                <View style={styles.roleBadge}>
                  <Ionicons name="cut-outline" size={12} color="#642D40" />
                  <Text style={styles.roleText}>
                    {String(displayRole).toUpperCase()}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={handlePickAndUploadAvatar}
                  disabled={uploadingAvatar}
                >
                  <Text style={styles.changePhotoHint}>
                    {uploadingAvatar
                      ? "Mengunggah foto..."
                      : avatarUrl
                        ? "Ketuk foto untuk mengganti"
                        : "Tambahkan foto profil"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <Ionicons name="mail-outline" size={18} color="#642D40" />
              <Text style={styles.infoLabel}>Email</Text>
              <Text style={styles.infoValue} numberOfLines={1}>
                {displayEmail}
              </Text>
            </View>

            <View style={[styles.infoRow, styles.noMarginBottom]}>
              <Ionicons name="call-outline" size={18} color="#642D40" />
              <Text style={styles.infoLabel}>Telepon</Text>
              <Text
                style={[
                  styles.infoValue,
                  !displayPhone && styles.infoValueEmpty,
                ]}
                numberOfLines={1}
              >
                {displayPhone || "Belum dilengkapi"}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.accountActionsRow}>
              <TouchableOpacity
                style={[styles.secondaryActionBtn, styles.actionBtnLeft]}
                onPress={openAccountModal}
                activeOpacity={0.7}
              >
                <Ionicons name="person-outline" size={16} color="#642D40" />
                <Text style={styles.secondaryActionText}>Edit Akun</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryActionBtn}
                onPress={openPasswordModal}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={16}
                  color="#642D40"
                />
                <Text style={styles.secondaryActionText}>Ubah Password</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Kartu Atelier Details */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardHeaderLeft}>
                <Text style={styles.sectionTitle}>Atelier Details</Text>
                <Text style={styles.progressCaption}>
                  {isComplete
                    ? "Profil usaha sudah lengkap"
                    : `${completedCount} dari ${totalFields} data terisi`}
                </Text>
              </View>

              {!isEditingTailor && (
                <TouchableOpacity
                  style={styles.editButton}
                  onPress={() => setIsEditingTailor(true)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="create-outline" size={15} color="#642D40" />
                  <Text style={styles.editButtonText}>
                    {isComplete ? "Edit" : "Lengkapi"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${progressPercent}%`,
                    backgroundColor: isComplete ? "#2E7D32" : "#642D40",
                  },
                ]}
              />
            </View>

            {!isEditingTailor ? (
              <View style={styles.detailList}>
                <View style={styles.detailItem}>
                  <Ionicons
                    name="business-outline"
                    size={18}
                    color="#642D40"
                    style={styles.detailIcon}
                  />
                  <View style={styles.detailTextWrap}>
                    <Text style={styles.summaryLabel}>Nama Usaha</Text>
                    <Text
                      style={
                        savedTailor?.atelier_name
                          ? styles.summaryValue
                          : styles.summaryEmpty
                      }
                    >
                      {savedTailor?.atelier_name || "Belum diisi"}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Ionicons
                    name="location-outline"
                    size={18}
                    color="#642D40"
                    style={styles.detailIcon}
                  />
                  <View style={styles.detailTextWrap}>
                    <Text style={styles.summaryLabel}>Alamat Usaha</Text>
                    <Text
                      style={
                        savedTailor?.address
                          ? styles.summaryValue
                          : styles.summaryEmpty
                      }
                    >
                      {savedTailor?.address || "Belum diisi"}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Ionicons
                    name="calendar-outline"
                    size={18}
                    color="#642D40"
                    style={styles.detailIcon}
                  />
                  <View style={styles.detailTextWrap}>
                    <Text style={styles.summaryLabel}>Tahun Berdiri</Text>
                    <Text
                      style={
                        savedTailor?.year_established != null
                          ? styles.summaryValue
                          : styles.summaryEmpty
                      }
                    >
                      {savedTailor?.year_established != null
                        ? String(savedTailor.year_established)
                        : "Belum diisi"}
                    </Text>
                  </View>
                </View>

                <View style={[styles.detailItem, styles.noMarginBottom]}>
                  <Ionicons
                    name="document-text-outline"
                    size={18}
                    color="#642D40"
                    style={styles.detailIcon}
                  />
                  <View style={styles.detailTextWrap}>
                    <Text style={styles.summaryLabel}>Deskripsi Usaha</Text>
                    <Text
                      style={
                        savedTailor?.description
                          ? styles.summaryValue
                          : styles.summaryEmpty
                      }
                    >
                      {savedTailor?.description || "Belum diisi"}
                    </Text>
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.formWrap}>
                <Text style={styles.label}>
                  Nama Usaha <Text style={styles.required}>*</Text>
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="Contoh: Jahit Rapi Atelier"
                  placeholderTextColor="#9CA3AF"
                  value={form.atelier_name}
                  onChangeText={(v) =>
                    setForm((prev) => ({ ...prev, atelier_name: v }))
                  }
                  editable={!savingTailor}
                />

                <Text style={styles.label}>
                  Alamat Usaha <Text style={styles.required}>*</Text>
                </Text>
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  placeholder="Masukkan alamat lengkap usaha"
                  placeholderTextColor="#9CA3AF"
                  value={form.address}
                  onChangeText={(v) =>
                    setForm((prev) => ({ ...prev, address: v }))
                  }
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  editable={!savingTailor}
                />

                <Text style={styles.label}>Tahun Berdiri</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Contoh: 2020"
                  placeholderTextColor="#9CA3AF"
                  value={form.year_established}
                  onChangeText={(v) =>
                    setForm((prev) => ({
                      ...prev,
                      year_established: v.replace(/[^0-9]/g, ""),
                    }))
                  }
                  keyboardType="number-pad"
                  maxLength={4}
                  editable={!savingTailor}
                />

                <Text style={styles.label}>Deskripsi Usaha</Text>
                <TextInput
                  style={[styles.input, styles.descriptionInput]}
                  placeholder="Ceritakan layanan jahit dan spesialisasi usaha"
                  placeholderTextColor="#9CA3AF"
                  value={form.description}
                  onChangeText={(v) =>
                    setForm((prev) => ({ ...prev, description: v }))
                  }
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  editable={!savingTailor}
                />

                <View style={styles.formActions}>
                  {savedTailor && (
                    <TouchableOpacity
                      style={styles.cancelButton}
                      onPress={handleCancelTailorEdit}
                      disabled={savingTailor}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.cancelText}>Batal</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.saveButton,
                      styles.saveButtonFlex,
                      savingTailor && styles.saveButtonDisabled,
                    ]}
                    onPress={handleUpdateTailor}
                    disabled={savingTailor}
                    activeOpacity={0.8}
                  >
                    {savingTailor ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <Text style={styles.saveText}>Save Profile</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={handleLogout}
            activeOpacity={0.7}
          >
            <Ionicons
              name="log-out-outline"
              size={20}
              color="#B22031"
              style={styles.logoutIcon}
            />
            <Text style={styles.logoutText}>Sign Out</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Modal Edit Akun */}
      <Modal
        visible={accountModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!savingAccount) setAccountModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Data Akun</Text>
              <TouchableOpacity
                onPress={() => setAccountModalVisible(false)}
                disabled={savingAccount}
              >
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>
              Nama Lengkap <Text style={styles.required}>*</Text>
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Masukkan nama"
              placeholderTextColor="#9CA3AF"
              value={accountForm.name}
              onChangeText={(v) =>
                setAccountForm((prev) => ({ ...prev, name: v }))
              }
              editable={!savingAccount}
            />

            <Text style={styles.label}>Nomor Telepon</Text>
            <TextInput
              style={styles.input}
              placeholder="Contoh: 081234567890"
              placeholderTextColor="#9CA3AF"
              value={accountForm.phone_number}
              onChangeText={(v) =>
                setAccountForm((prev) => ({ ...prev, phone_number: v }))
              }
              keyboardType="phone-pad"
              editable={!savingAccount}
            />

            <View style={styles.formActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setAccountModalVisible(false)}
                disabled={savingAccount}
              >
                <Text style={styles.cancelText}>Batal</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.saveButton,
                  styles.saveButtonFlex,
                  savingAccount && styles.saveButtonDisabled,
                ]}
                onPress={handleSaveAccount}
                disabled={savingAccount}
              >
                {savingAccount ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.saveText}>Simpan</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Ubah Password */}
      <Modal
        visible={passwordModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!changingPassword) setPasswordModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Ubah Password</Text>
              <TouchableOpacity
                onPress={() => setPasswordModalVisible(false)}
                disabled={changingPassword}
              >
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Password Lama</Text>
            <View style={styles.passwordInputWrap}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Masukkan password saat ini"
                placeholderTextColor="#9CA3AF"
                secureTextEntry={!showPasswords.old}
                autoCapitalize="none"
                value={passwordForm.oldPassword}
                onChangeText={(v) =>
                  setPasswordForm((prev) => ({ ...prev, oldPassword: v }))
                }
                editable={!changingPassword}
              />
              <TouchableOpacity
                onPress={() =>
                  setShowPasswords((prev) => ({ ...prev, old: !prev.old }))
                }
                style={styles.eyeBtn}
              >
                <Ionicons
                  name={showPasswords.old ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color="#6B7280"
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Password Baru</Text>
            <View style={styles.passwordInputWrap}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Minimal 6 karakter"
                placeholderTextColor="#9CA3AF"
                secureTextEntry={!showPasswords.new}
                autoCapitalize="none"
                value={passwordForm.newPassword}
                onChangeText={(v) =>
                  setPasswordForm((prev) => ({ ...prev, newPassword: v }))
                }
                editable={!changingPassword}
              />
              <TouchableOpacity
                onPress={() =>
                  setShowPasswords((prev) => ({ ...prev, new: !prev.new }))
                }
                style={styles.eyeBtn}
              >
                <Ionicons
                  name={showPasswords.new ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color="#6B7280"
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Konfirmasi Password Baru</Text>
            <View style={styles.passwordInputWrap}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Ulangi password baru"
                placeholderTextColor="#9CA3AF"
                secureTextEntry={!showPasswords.confirm}
                autoCapitalize="none"
                value={passwordForm.confirmPassword}
                onChangeText={(v) =>
                  setPasswordForm((prev) => ({ ...prev, confirmPassword: v }))
                }
                editable={!changingPassword}
              />
              <TouchableOpacity
                onPress={() =>
                  setShowPasswords((prev) => ({
                    ...prev,
                    confirm: !prev.confirm,
                  }))
                }
                style={styles.eyeBtn}
              >
                <Ionicons
                  name={
                    showPasswords.confirm ? "eye-off-outline" : "eye-outline"
                  }
                  size={20}
                  color="#6B7280"
                />
              </TouchableOpacity>
            </View>

            <View style={styles.formActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setPasswordModalVisible(false)}
                disabled={changingPassword}
              >
                <Text style={styles.cancelText}>Batal</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.saveButton,
                  styles.saveButtonFlex,
                  changingPassword && styles.saveButtonDisabled,
                ]}
                onPress={handleChangePassword}
                disabled={changingPassword}
              >
                {changingPassword ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.saveText}>Perbarui</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  content: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 100,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  loadingText: { marginTop: 12, color: "#642D40", fontSize: 14 },
  emptyTitle: {
    marginTop: 12,
    fontSize: 18,
    fontWeight: "bold",
    color: "#642D40",
  },
  emptySubtitle: {
    marginTop: 6,
    marginBottom: 20,
    fontSize: 14,
    color: "#6B7280",
    textAlign: "center",
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#642D40",
    marginBottom: 14,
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
  accountHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarWrapper: {
    position: "relative",
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: "#642D40",
  },
  avatarFallback: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#F3EBEF",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E9F2",
  },
  avatarInitials: {
    fontSize: 23,
    fontWeight: "bold",
    color: "#642D40",
  },
  cameraBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#642D40",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#FFF",
  },
  accountHeaderInfo: {
    flex: 1,
    marginLeft: 14,
  },
  accountName: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#1F2937",
    marginBottom: 5,
  },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#F3EBEF",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
    marginBottom: 4,
  },
  roleText: {
    fontSize: 11,
    fontWeight: "bold",
    color: "#642D40",
    marginLeft: 4,
  },
  changePhotoHint: {
    fontSize: 12,
    color: "#642D40",
    fontWeight: "500",
  },
  divider: {
    height: 1,
    backgroundColor: "#E5E9F2",
    marginVertical: 14,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  noMarginBottom: { marginBottom: 0 },
  infoLabel: {
    fontSize: 13,
    color: "#6B7280",
    marginLeft: 10,
    width: 72,
  },
  infoValue: {
    flex: 1,
    flexShrink: 1,
    fontSize: 14,
    color: "#1F2937",
    fontWeight: "500",
    textAlign: "right",
  },
  infoValueEmpty: {
    color: "#9CA3AF",
    fontStyle: "italic",
    fontWeight: "400",
  },
  accountActionsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  secondaryActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F3EBEF",
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  actionBtnLeft: {
    marginRight: 10,
  },
  secondaryActionText: {
    color: "#642D40",
    fontWeight: "600",
    fontSize: 13,
    marginLeft: 6,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  cardHeaderLeft: { flex: 1, paddingRight: 8 },
  sectionTitle: { fontSize: 16, fontWeight: "bold", color: "#642D40" },
  progressCaption: { fontSize: 12, color: "#6B7280", marginTop: 2 },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3EBEF",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
  },
  editButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#642D40",
    marginLeft: 4,
  },
  progressTrack: {
    height: 6,
    backgroundColor: "#EFEAEF",
    borderRadius: 3,
    overflow: "hidden",
    marginBottom: 16,
  },
  progressFill: { height: "100%", borderRadius: 3 },
  detailList: { marginTop: 2 },
  detailItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 14,
  },
  detailIcon: { marginTop: 2, marginRight: 10 },
  detailTextWrap: { flex: 1 },
  summaryLabel: { fontSize: 12, color: "#6B7280", marginBottom: 2 },
  summaryValue: {
    fontSize: 14,
    color: "#1F2937",
    fontWeight: "500",
    lineHeight: 20,
  },
  summaryEmpty: { fontSize: 14, color: "#9CA3AF", fontStyle: "italic" },
  formWrap: { marginTop: 2 },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 6,
  },
  required: { color: "#B22031" },
  input: {
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
    fontSize: 14,
    color: "#1F2937",
  },
  passwordInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 12,
    marginBottom: 12,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: "#1F2937",
  },
  eyeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  multilineInput: { minHeight: 74 },
  descriptionInput: { minHeight: 92 },
  formActions: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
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
  cancelText: { color: "#374151", fontWeight: "600", fontSize: 14 },
  saveButton: {
    backgroundColor: "#642D40",
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
  },
  saveButtonFlex: { flex: 1 },
  saveButtonDisabled: { opacity: 0.7 },
  saveText: { color: "#FFF", fontWeight: "bold", fontSize: 15 },
  logoutButton: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 6,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#B22031",
    backgroundColor: "#FFF",
  },
  logoutIcon: { marginRight: 8 },
  logoutText: { color: "#B22031", fontWeight: "bold", fontSize: 15 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#FFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: Platform.OS === "ios" ? 34 : 24,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#642D40",
  },
});
