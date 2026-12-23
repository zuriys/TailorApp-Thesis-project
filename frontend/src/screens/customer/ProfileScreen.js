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

// Sesuai struktur tabel public.measurements di Supabase
const USER_FK_COLUMN = "user_id";
const NOTES_COLUMN = "notes";

const MEASUREMENT_FIELDS = [
  { key: "chest_size", label: "Lingkar Dada", placeholder: "90" },
  { key: "waist_size", label: "Lingkar Pinggang", placeholder: "72" },
  { key: "hip_size", label: "Lingkar Pinggul", placeholder: "96" },
  { key: "shoulder_width", label: "Lebar Bahu", placeholder: "40" },
  { key: "arm_length", label: "Panjang Lengan", placeholder: "58" },
  { key: "body_length", label: "Panjang Badan", placeholder: "68" },
];

const MEASUREMENT_COLUMNS = [
  "id",
  USER_FK_COLUMN,
  ...MEASUREMENT_FIELDS.map((f) => f.key),
  NOTES_COLUMN,
].join(", ");

const PROFILE_COLUMNS =
  "id, name, email, role, phone_number, avatar_url, created_at";

const buildEmptyMeasurementForm = () => {
  const initial = {};
  MEASUREMENT_FIELDS.forEach((f) => {
    initial[f.key] = "";
  });
  initial[NOTES_COLUMN] = "";
  return initial;
};

const ANDROID_TOP_PADDING =
  Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0;

// Konversi base64 ke Uint8Array tanpa library tambahan (stabil di Android & iOS)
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

// Mendukung desimal dengan koma (keyboard HP Indonesia) maupun titik
const sanitizeDecimalInput = (text) => {
  const normalized = text.replace(/,/g, ".").replace(/[^0-9.]/g, "");
  const parts = normalized.split(".");
  if (parts.length > 2) {
    return `${parts[0]}.${parts.slice(1).join("")}`;
  }
  return normalized;
};

export default function CustomerProfileScreen() {
  const [userData, setUserData] = useState(null);
  const [accountProfile, setAccountProfile] = useState(null);
  const [measurementId, setMeasurementId] = useState(null);
  const [savedMeasurement, setSavedMeasurement] = useState(null);

  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingMeasurement, setSavingMeasurement] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [isEditingMeasurement, setIsEditingMeasurement] = useState(false);
  const [measurementForm, setMeasurementForm] = useState(
    buildEmptyMeasurementForm,
  );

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

  const syncMeasurementForm = (record) => {
    const next = buildEmptyMeasurementForm();
    if (record) {
      MEASUREMENT_FIELDS.forEach((f) => {
        next[f.key] = record[f.key] != null ? String(record[f.key]) : "";
      });
      next[NOTES_COLUMN] = record[NOTES_COLUMN] || "";
    }
    setMeasurementForm(next);
  };

  const syncSessionCache = async (updatedProfile) => {
    try {
      const existingRaw = await AsyncStorage.getItem("userSession");
      const existing = existingRaw ? JSON.parse(existingRaw) : {};
      const merged = {
        ...existing,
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
      // Abaikan jika gagal memperbarui cache lokal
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
        setMeasurementId(null);
        setSavedMeasurement(null);
        setMeasurementForm(buildEmptyMeasurementForm());
        setIsEditingMeasurement(false);
        return;
      }

      const session = JSON.parse(sessionRaw);
      setUserData(session);
      if (!session?.id) return;

      const [profileRes, measurementRes] = await Promise.all([
        supabase
          .from("profiles")
          .select(PROFILE_COLUMNS)
          .eq("id", session.id)
          .maybeSingle(),
        supabase
          .from("measurements")
          .select(MEASUREMENT_COLUMNS)
          .eq(USER_FK_COLUMN, session.id)
          .limit(1),
      ]);

      if (profileRes.error) {
        console.warn("Load profiles error:", profileRes.error.message);
      } else if (profileRes.data) {
        setAccountProfile(profileRes.data);
      }

      if (measurementRes.error) {
        Alert.alert(
          "Gagal Memuat Ukuran",
          measurementRes.error.message ||
            "Terjadi kesalahan saat mengambil data ukuran tubuh.",
        );
        return;
      }

      const existing =
        Array.isArray(measurementRes.data) && measurementRes.data.length > 0
          ? measurementRes.data[0]
          : null;

      if (existing) {
        setMeasurementId(existing.id);
        setSavedMeasurement(existing);
        syncMeasurementForm(existing);
        if (!isRefresh) setIsEditingMeasurement(false);
      } else {
        setMeasurementId(null);
        setSavedMeasurement(null);
        setMeasurementForm(buildEmptyMeasurementForm());
        if (!isRefresh) setIsEditingMeasurement(true);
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

      const { data: updatedProfile, error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: publicUrlData.publicUrl })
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

  const handleCancelMeasurementEdit = () => {
    syncMeasurementForm(savedMeasurement);
    setIsEditingMeasurement(false);
  };

  const handleSaveMeasurements = async () => {
    if (!userData?.id) {
      Alert.alert("Sesi Tidak Valid", "Silakan login ulang terlebih dahulu.");
      return;
    }

    const payload = {};
    for (const field of MEASUREMENT_FIELDS) {
      const raw = (measurementForm[field.key] || "").trim();
      if (!raw) {
        payload[field.key] = null;
        continue;
      }
      const num = Number(raw);
      if (Number.isNaN(num) || num <= 0 || num > 300) {
        Alert.alert(
          "Ukuran Tidak Valid",
          `${field.label} harus berupa angka antara 1 sampai 300 cm.`,
        );
        return;
      }
      payload[field.key] = num;
    }

    const notesVal = (measurementForm[NOTES_COLUMN] || "").trim();
    payload[NOTES_COLUMN] = notesVal || null;

    const hasAnyValue =
      MEASUREMENT_FIELDS.some((f) => payload[f.key] !== null) ||
      Boolean(payload[NOTES_COLUMN]);

    if (!hasAnyValue) {
      Alert.alert(
        "Validasi",
        "Isi minimal satu ukuran tubuh sebelum menyimpan.",
      );
      return;
    }

    setSavingMeasurement(true);
    try {
      let targetId = measurementId;

      if (!targetId) {
        const { data: existingList, error: checkError } = await supabase
          .from("measurements")
          .select("id")
          .eq(USER_FK_COLUMN, userData.id)
          .limit(1);

        if (checkError) throw checkError;
        targetId = existingList?.[0]?.id || null;
      }

      let result;
      if (targetId) {
        result = await supabase
          .from("measurements")
          .update(payload)
          .eq("id", targetId)
          .select(MEASUREMENT_COLUMNS)
          .single();
      } else {
        result = await supabase
          .from("measurements")
          .insert({
            [USER_FK_COLUMN]: userData.id,
            ...payload,
          })
          .select(MEASUREMENT_COLUMNS)
          .single();
      }

      if (result.error) throw result.error;

      setMeasurementId(result.data.id);
      setSavedMeasurement(result.data);
      syncMeasurementForm(result.data);
      setIsEditingMeasurement(false);
      Alert.alert("Berhasil", "Data ukuran tubuh berhasil disimpan!");
    } catch (err) {
      Alert.alert(
        "Gagal Menyimpan",
        err?.message || "Tidak dapat menyimpan data ukuran tubuh.",
      );
    } finally {
      setSavingMeasurement(false);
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

  const displayName = accountProfile?.name || userData?.name || "Customer";
  const displayEmail = accountProfile?.email || userData?.email || "-";
  const displayPhone = accountProfile?.phone_number || "";
  const displayRole = accountProfile?.role || userData?.role || "customer";
  const avatarUrl = accountProfile?.avatar_url || userData?.avatar_url || null;

  const getInitials = (name) => {
    if (!name || name === "-") return "C";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
  };

  const completedCount = MEASUREMENT_FIELDS.filter((f) => {
    const val = savedMeasurement?.[f.key];
    return val !== null && val !== undefined && String(val).trim() !== "";
  }).length;
  const totalFields = MEASUREMENT_FIELDS.length;
  const isComplete = completedCount === totalFields;
  const progressPercent =
    totalFields > 0 ? Math.round((completedCount / totalFields) * 100) : 0;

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
            Silakan login kembali untuk mengakses profil dan ukuran tubuh kamu.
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
                  <Ionicons name="person-outline" size={12} color="#642D40" />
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

          {/* Kartu Ukuran Tubuh (Measurements) */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardHeaderLeft}>
                <Text style={styles.sectionTitle}>Ukuran Tubuh</Text>
                <Text style={styles.progressCaption}>
                  {isComplete
                    ? "Semua ukuran sudah lengkap (cm)"
                    : `${completedCount} dari ${totalFields} ukuran terisi`}
                </Text>
              </View>

              {!isEditingMeasurement && (
                <TouchableOpacity
                  style={styles.editButton}
                  onPress={() => setIsEditingMeasurement(true)}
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

            {!isEditingMeasurement ? (
              <View>
                <View style={styles.measurementGrid}>
                  {MEASUREMENT_FIELDS.map((field) => {
                    const value = savedMeasurement?.[field.key];
                    const hasValue =
                      value !== null &&
                      value !== undefined &&
                      String(value).trim() !== "";
                    return (
                      <View key={field.key} style={styles.measurementTile}>
                        <Text style={styles.measurementLabel} numberOfLines={1}>
                          {field.label}
                        </Text>
                        <Text
                          style={
                            hasValue
                              ? styles.measurementValue
                              : styles.measurementEmpty
                          }
                        >
                          {hasValue ? `${value} cm` : "Belum diisi"}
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
                      Catatan Tambahan
                    </Text>
                  </View>
                  <Text
                    style={
                      savedMeasurement?.[NOTES_COLUMN]
                        ? styles.notesValue
                        : styles.measurementEmpty
                    }
                  >
                    {savedMeasurement?.[NOTES_COLUMN] || "Belum ada catatan"}
                  </Text>
                </View>
              </View>
            ) : (
              <View>
                <Text style={styles.formHelperText}>
                  Masukkan ukuran dalam satuan sentimeter (cm). Boleh
                  dikosongkan sementara jika belum diukur.
                </Text>

                <View style={styles.measurementGrid}>
                  {MEASUREMENT_FIELDS.map((field) => (
                    <View key={field.key} style={styles.gridInputWrap}>
                      <Text style={styles.gridLabel} numberOfLines={1}>
                        {field.label}
                      </Text>
                      <View style={styles.unitInputContainer}>
                        <TextInput
                          style={styles.unitTextInput}
                          placeholder={field.placeholder}
                          placeholderTextColor="#9CA3AF"
                          keyboardType="decimal-pad"
                          value={measurementForm[field.key]}
                          onChangeText={(v) =>
                            setMeasurementForm((prev) => ({
                              ...prev,
                              [field.key]: sanitizeDecimalInput(v),
                            }))
                          }
                          editable={!savingMeasurement}
                        />
                        <Text style={styles.unitSuffix}>cm</Text>
                      </View>
                    </View>
                  ))}
                </View>

                <View style={styles.notesInputSection}>
                  <Text style={styles.label}>Catatan Tambahan (Opsional)</Text>
                  <TextInput
                    style={[styles.input, styles.multilineInput]}
                    placeholder="Contoh: Suka potongan agak longgar di bagian bahu"
                    placeholderTextColor="#9CA3AF"
                    value={measurementForm[NOTES_COLUMN]}
                    onChangeText={(v) =>
                      setMeasurementForm((prev) => ({
                        ...prev,
                        [NOTES_COLUMN]: v,
                      }))
                    }
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    editable={!savingMeasurement}
                  />
                </View>

                <View style={styles.formActions}>
                  {savedMeasurement && (
                    <TouchableOpacity
                      style={styles.cancelButton}
                      onPress={handleCancelMeasurementEdit}
                      disabled={savingMeasurement}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.cancelText}>Batal</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.saveButton,
                      styles.saveButtonFlex,
                      savingMeasurement && styles.saveButtonDisabled,
                    ]}
                    onPress={handleSaveMeasurements}
                    disabled={savingMeasurement}
                    activeOpacity={0.8}
                  >
                    {savingMeasurement ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <Text style={styles.saveText}>Simpan Ukuran</Text>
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
  formHelperText: {
    fontSize: 12,
    color: "#6B7280",
    marginBottom: 14,
    lineHeight: 18,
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
  measurementEmpty: {
    fontSize: 13,
    color: "#9CA3AF",
    fontStyle: "italic",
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
  gridInputWrap: {
    width: "48%",
    marginBottom: 12,
  },
  gridLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 5,
  },
  unitInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E5E9F2",
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  unitTextInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 14,
    color: "#1F2937",
  },
  unitSuffix: {
    fontSize: 12,
    fontWeight: "600",
    color: "#642D40",
    marginLeft: 6,
  },
  notesInputSection: {
    marginTop: 2,
  },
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
  multilineInput: { minHeight: 76 },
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
