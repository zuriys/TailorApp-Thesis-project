import React, { useState, useEffect, useCallback, useRef } from "react";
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
import { useLanguage } from "../../context/LanguageContext";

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

const getInitials = (name) => {
  if (!name || name === "-") return "T";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
};

export default function ProfileScreen() {
  const { t } = useLanguage();
  const tRef = useRef(t);
  tRef.current = t;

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
          tRef.current("tailorProfile.loadTailorFailTitle"),
          tailorRes.error.message ||
            tRef.current("tailorProfile.loadTailorFailDesc"),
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
        tRef.current("tailorProfile.errorTitle"),
        err?.message || tRef.current("tailorProfile.loadProfileFailDesc"),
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
          t("tailorProfile.permDeniedTitle"),
          t("tailorProfile.permDeniedDesc"),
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
        Alert.alert(
          t("tailorProfile.failTitle"),
          t("tailorProfile.imageUnreadableDesc"),
        );
        return;
      }

      const estimatedBytes = Math.floor((asset.base64.length * 3) / 4);
      if (estimatedBytes > 5 * 1024 * 1024) {
        Alert.alert(
          t("tailorProfile.fileTooLargeTitle"),
          t("tailorProfile.fileTooLargeDesc"),
        );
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

      Alert.alert(
        t("tailorProfile.successTitle"),
        t("tailorProfile.avatarUpdatedDesc"),
      );
    } catch (err) {
      Alert.alert(
        t("tailorProfile.uploadFailTitle"),
        err?.message || t("tailorProfile.uploadFailDesc"),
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
      Alert.alert(
        t("tailorProfile.validationTitle"),
        t("tailorProfile.nameRequiredDesc"),
      );
      return;
    }

    if (trimmedPhone && !/^[0-9+()\-\s]{8,20}$/.test(trimmedPhone)) {
      Alert.alert(
        t("tailorProfile.validationTitle"),
        t("tailorProfile.invalidPhoneDesc"),
      );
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
      Alert.alert(
        t("tailorProfile.successTitle"),
        t("tailorProfile.accountUpdatedDesc"),
      );
    } catch (err) {
      Alert.alert(
        t("tailorProfile.saveFailTitle"),
        err?.message || t("tailorProfile.accountSaveFailDesc"),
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
      Alert.alert(
        t("tailorProfile.validationTitle"),
        t("tailorProfile.passwordAllRequired"),
      );
      return;
    }

    if (newPassword.length < 6) {
      Alert.alert(
        t("tailorProfile.validationTitle"),
        t("tailorProfile.passwordMinLength"),
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert(
        t("tailorProfile.validationTitle"),
        t("tailorProfile.passwordMismatch"),
      );
      return;
    }

    if (oldPassword === newPassword) {
      Alert.alert(
        t("tailorProfile.validationTitle"),
        t("tailorProfile.passwordSameAsOld"),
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
          t("tailorProfile.failTitle"),
          data?.message || t("tailorProfile.passwordUpdateFailDesc"),
        );
        return;
      }

      setPasswordModalVisible(false);
      Alert.alert(
        t("tailorProfile.successTitle"),
        data.message || t("tailorProfile.passwordUpdatedDesc"),
      );
    } catch (err) {
      Alert.alert(
        t("tailorProfile.errorTitle"),
        err?.message || t("tailorProfile.passwordErrorDesc"),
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
      Alert.alert(
        t("tailorProfile.invalidSessionTitle"),
        t("tailorProfile.invalidSessionDesc"),
      );
      return;
    }

    const atelierName = form.atelier_name.trim();
    const address = form.address.trim();
    const description = form.description.trim();
    const yearRaw = form.year_established.trim();

    if (!atelierName) {
      Alert.alert(
        t("tailorProfile.validationTitle"),
        t("tailorProfile.atelierNameRequired"),
      );
      return;
    }

    if (!address) {
      Alert.alert(
        t("tailorProfile.validationTitle"),
        t("tailorProfile.addressRequired"),
      );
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
          t("tailorProfile.invalidYearTitle"),
          t("tailorProfile.invalidYearDesc", { year: currentYear }),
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

      Alert.alert(
        t("tailorProfile.successTitle"),
        t("tailorProfile.tailorSavedDesc"),
      );
    } catch (err) {
      Alert.alert(
        t("tailorProfile.saveFailTitle"),
        err?.message || t("tailorProfile.tailorSaveFailDesc"),
      );
    } finally {
      setSavingTailor(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      t("tailorProfile.logoutTitle"),
      t("tailorProfile.logoutConfirmDesc"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("tailorProfile.logoutConfirmBtn"),
          style: "destructive",
          onPress: async () => {
            await AsyncStorage.removeItem("userSession");
            Alert.alert(
              t("tailorProfile.logoutDoneTitle"),
              t("tailorProfile.logoutDoneDesc"),
            );
            // Tambahkan logika reset navigasi ke Login di App.js
          },
        },
      ],
    );
  };

  const displayName =
    accountProfile?.name || userData?.name || t("tailorProfile.defaultTailor");
  const displayEmail = accountProfile?.email || userData?.email || "-";
  const displayPhone = accountProfile?.phone_number || "";
  const rawRole = String(
    accountProfile?.role || userData?.role || "tailor",
  ).toLowerCase();
  const displayRole =
    rawRole === "tailor"
      ? t("tailorProfile.roleTailor")
      : rawRole === "customer"
        ? t("tailorProfile.roleCustomer")
        : rawRole.toUpperCase();
  const avatarUrl = accountProfile?.avatar_url || userData?.avatar_url || null;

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
          <Text style={styles.loadingText}>
            {t("tailorProfile.loadingText")}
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
            {t("tailorProfile.sessionMissingDesc")}
          </Text>
          <TouchableOpacity
            style={styles.saveButton}
            onPress={() => loadProfile()}
            activeOpacity={0.8}
          >
            <Text style={styles.saveText}>{t("tailorProfile.reloadBtn")}</Text>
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
          <Text style={styles.title}>{t("tailorProfile.title")}</Text>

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
                  <Text style={styles.roleText}>{displayRole}</Text>
                </View>
                <TouchableOpacity
                  onPress={handlePickAndUploadAvatar}
                  disabled={uploadingAvatar}
                >
                  <Text style={styles.changePhotoHint}>
                    {uploadingAvatar
                      ? t("tailorProfile.uploadingPhoto")
                      : avatarUrl
                        ? t("tailorProfile.tapToChangePhoto")
                        : t("tailorProfile.addProfilePhoto")}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <Ionicons name="mail-outline" size={18} color="#642D40" />
              <Text style={styles.infoLabel}>
                {t("tailorProfile.emailLabel")}
              </Text>
              <Text style={styles.infoValue} numberOfLines={1}>
                {displayEmail}
              </Text>
            </View>

            <View style={[styles.infoRow, styles.noMarginBottom]}>
              <Ionicons name="call-outline" size={18} color="#642D40" />
              <Text style={styles.infoLabel}>
                {t("tailorProfile.phoneLabel")}
              </Text>
              <Text
                style={[
                  styles.infoValue,
                  !displayPhone && styles.infoValueEmpty,
                ]}
                numberOfLines={1}
              >
                {displayPhone || t("tailorProfile.notCompleted")}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.accountActionsRow}>
              <TouchableOpacity
                style={[styles.secondaryActionBtn, styles.actionBtnLeft]}
                onPress={openAccountModal}
                activeOpacity={0.75}
              >
                <Ionicons name="person-outline" size={16} color="#642D40" />
                <Text style={styles.secondaryActionText}>
                  {t("tailorProfile.editAccountBtn")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryActionBtn}
                onPress={openPasswordModal}
                activeOpacity={0.75}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={16}
                  color="#642D40"
                />
                <Text style={styles.secondaryActionText}>
                  {t("tailorProfile.changePasswordBtn")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Kartu Atelier Details */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardHeaderLeft}>
                <Text style={styles.sectionTitle}>
                  {t("tailorProfile.atelierSectionTitle")}
                </Text>
                <Text style={styles.progressCaption}>
                  {isComplete
                    ? t("tailorProfile.atelierCompleteCaption")
                    : t("tailorProfile.atelierProgressCaption", {
                        completed: completedCount,
                        total: totalFields,
                      })}
                </Text>
              </View>

              {!isEditingTailor && (
                <TouchableOpacity
                  style={styles.editButton}
                  onPress={() => setIsEditingTailor(true)}
                  activeOpacity={0.75}
                >
                  <Ionicons name="create-outline" size={15} color="#642D40" />
                  <Text style={styles.editButtonText}>
                    {isComplete
                      ? t("tailorProfile.editBtn")
                      : t("tailorProfile.completeBtn")}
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
                    <Text style={styles.summaryLabel}>
                      {t("tailorProfile.atelierNameLabel")}
                    </Text>
                    <Text
                      style={
                        savedTailor?.atelier_name
                          ? styles.summaryValue
                          : styles.summaryEmpty
                      }
                    >
                      {savedTailor?.atelier_name ||
                        t("tailorProfile.notFilled")}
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
                    <Text style={styles.summaryLabel}>
                      {t("tailorProfile.addressLabel")}
                    </Text>
                    <Text
                      style={
                        savedTailor?.address
                          ? styles.summaryValue
                          : styles.summaryEmpty
                      }
                    >
                      {savedTailor?.address || t("tailorProfile.notFilled")}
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
                    <Text style={styles.summaryLabel}>
                      {t("tailorProfile.yearLabel")}
                    </Text>
                    <Text
                      style={
                        savedTailor?.year_established != null
                          ? styles.summaryValue
                          : styles.summaryEmpty
                      }
                    >
                      {savedTailor?.year_established != null
                        ? String(savedTailor.year_established)
                        : t("tailorProfile.notFilled")}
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
                    <Text style={styles.summaryLabel}>
                      {t("tailorProfile.descriptionLabel")}
                    </Text>
                    <Text
                      style={
                        savedTailor?.description
                          ? styles.summaryValue
                          : styles.summaryEmpty
                      }
                    >
                      {savedTailor?.description || t("tailorProfile.notFilled")}
                    </Text>
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.formWrap}>
                <Text style={styles.label}>
                  {t("tailorProfile.atelierNameLabel")}{" "}
                  <Text style={styles.required}>*</Text>
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder={t("tailorProfile.atelierNamePlaceholder")}
                  placeholderTextColor="#9CA3AF"
                  value={form.atelier_name}
                  onChangeText={(v) =>
                    setForm((prev) => ({ ...prev, atelier_name: v }))
                  }
                  editable={!savingTailor}
                />

                <Text style={styles.label}>
                  {t("tailorProfile.addressLabel")}{" "}
                  <Text style={styles.required}>*</Text>
                </Text>
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  placeholder={t("tailorProfile.addressPlaceholder")}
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

                <Text style={styles.label}>{t("tailorProfile.yearLabel")}</Text>
                <TextInput
                  style={styles.input}
                  placeholder={t("tailorProfile.yearPlaceholder")}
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

                <Text style={styles.label}>
                  {t("tailorProfile.descriptionLabel")}
                </Text>
                <TextInput
                  style={[styles.input, styles.descriptionInput]}
                  placeholder={t("tailorProfile.descriptionPlaceholder")}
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
                      activeOpacity={0.75}
                    >
                      <Text style={styles.cancelText}>
                        {t("common.cancel")}
                      </Text>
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
                    activeOpacity={0.82}
                  >
                    {savingTailor ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <Text style={styles.saveText}>
                        {t("tailorProfile.saveProfileBtn")}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={handleLogout}
            activeOpacity={0.75}
          >
            <Ionicons
              name="log-out-outline"
              size={20}
              color="#B22031"
              style={styles.logoutIcon}
            />
            <Text style={styles.logoutText}>
              {t("tailorProfile.signOutBtn")}
            </Text>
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
              <Text style={styles.modalTitle}>
                {t("tailorProfile.editAccountModalTitle")}
              </Text>
              <TouchableOpacity
                onPress={() => setAccountModalVisible(false)}
                disabled={savingAccount}
              >
                <Ionicons name="close" size={24} color="#7A6F73" />
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>
              {t("tailorProfile.fullNameLabel")}{" "}
              <Text style={styles.required}>*</Text>
            </Text>
            <TextInput
              style={styles.input}
              placeholder={t("tailorProfile.namePlaceholder")}
              placeholderTextColor="#9CA3AF"
              value={accountForm.name}
              onChangeText={(v) =>
                setAccountForm((prev) => ({ ...prev, name: v }))
              }
              editable={!savingAccount}
            />

            <Text style={styles.label}>
              {t("tailorProfile.phoneNumberLabel")}
            </Text>
            <TextInput
              style={styles.input}
              placeholder={t("tailorProfile.phonePlaceholder")}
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
                <Text style={styles.cancelText}>{t("common.cancel")}</Text>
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
                  <Text style={styles.saveText}>
                    {t("tailorProfile.saveBtn")}
                  </Text>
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
              <Text style={styles.modalTitle}>
                {t("tailorProfile.changePasswordModalTitle")}
              </Text>
              <TouchableOpacity
                onPress={() => setPasswordModalVisible(false)}
                disabled={changingPassword}
              >
                <Ionicons name="close" size={24} color="#7A6F73" />
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>
              {t("tailorProfile.oldPasswordLabel")}
            </Text>
            <View style={styles.passwordInputWrap}>
              <TextInput
                style={styles.passwordInput}
                placeholder={t("tailorProfile.oldPasswordPlaceholder")}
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
                  color="#7A6F73"
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>
              {t("tailorProfile.newPasswordLabel")}
            </Text>
            <View style={styles.passwordInputWrap}>
              <TextInput
                style={styles.passwordInput}
                placeholder={t("tailorProfile.newPasswordPlaceholder")}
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
                  color="#7A6F73"
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>
              {t("tailorProfile.confirmPasswordLabel")}
            </Text>
            <View style={styles.passwordInputWrap}>
              <TextInput
                style={styles.passwordInput}
                placeholder={t("tailorProfile.confirmPasswordPlaceholder")}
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
                  color="#7A6F73"
                />
              </TouchableOpacity>
            </View>

            <View style={styles.formActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setPasswordModalVisible(false)}
                disabled={changingPassword}
              >
                <Text style={styles.cancelText}>{t("common.cancel")}</Text>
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
                  <Text style={styles.saveText}>
                    {t("tailorProfile.updateBtn")}
                  </Text>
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
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 112,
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
    fontSize: 17,
    fontWeight: "700",
    color: "#642D40",
  },
  emptySubtitle: {
    marginTop: 6,
    marginBottom: 20,
    fontSize: 13,
    color: "#7A6F73",
    textAlign: "center",
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: "#642D40",
    letterSpacing: -0.3,
    marginBottom: 14,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 16,
    marginBottom: 14,
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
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
    backgroundColor: "#F4ECEF",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E8DFE2",
  },
  avatarInitials: {
    fontSize: 23,
    fontWeight: "700",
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
    borderColor: "#FFFFFF",
  },
  accountHeaderInfo: {
    flex: 1,
    marginLeft: 14,
  },
  accountName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1F2937",
    marginBottom: 5,
  },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#F4ECEF",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
    marginBottom: 4,
  },
  roleText: {
    fontSize: 11,
    fontWeight: "700",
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
    backgroundColor: "#EFE8EB",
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
    color: "#7A6F73",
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
    backgroundColor: "#F4ECEF",
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 11,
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
  sectionTitle: { fontSize: 16, fontWeight: "700", color: "#642D40" },
  progressCaption: { fontSize: 12, color: "#7A6F73", marginTop: 2 },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F4ECEF",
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
    backgroundColor: "#EFE8EB",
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
  summaryLabel: { fontSize: 12, color: "#7A6F73", marginBottom: 2 },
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
    borderColor: "#E8DFE2",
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
    borderColor: "#E8DFE2",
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
    borderColor: "#E8DFE2",
    backgroundColor: "#FFFFFF",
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
  saveText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
  logoutButton: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 6,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#B22031",
    backgroundColor: "#FFFFFF",
  },
  logoutIcon: { marginRight: 8 },
  logoutText: { color: "#B22031", fontWeight: "700", fontSize: 15 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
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
    fontWeight: "700",
    color: "#642D40",
  },
});
