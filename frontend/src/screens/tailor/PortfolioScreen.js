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
  StyleSheet,
  FlatList,
  ScrollView,
  Image,
  SafeAreaView,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  Modal,
  Platform,
  StatusBar,
  Alert,
  TextInput,
  KeyboardAvoidingView,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../config/supabase";
import { useLanguage } from "../../context/LanguageContext";

const ALL_CATEGORIES_KEY = "__ALL__";

// 9 kategori sesuai label encoder model EfficientNet-B0
const MODEL_CATEGORIES = [
  "Blazer",
  "Dress",
  "Hoodie",
  "Longsleeve",
  "Outwear",
  "Pants",
  "Shirt",
  "Skirt",
  "T-Shirt",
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

const extractStoragePath = (publicUrl, bucketName = "product-images") => {
  if (!publicUrl || typeof publicUrl !== "string") return null;
  const marker = `/${bucketName}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  return publicUrl.slice(idx + marker.length).split("?")[0];
};

const normalizeProduct = (raw) => {
  const rawPrice = pickField(raw, ["price", "base_price", "harga"]);
  const parsed = rawPrice !== null && rawPrice !== "" ? Number(rawPrice) : null;
  return {
    id: raw.id,
    name:
      pickField(raw, ["name", "product_name", "title", "nama_produk"]) || "",
    category: pickField(raw, ["category", "kategori", "type"]) || "",
    price:
      parsed !== null && Number.isFinite(parsed) && parsed > 0 ? parsed : null,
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

export default function PortfolioScreen({ navigation }) {
  const { t, tc } = useLanguage();
  const tRef = useRef(t);
  tRef.current = t;

  const [userData, setUserData] = useState(null);
  const [products, setProducts] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORIES_KEY);

  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);

  // --- STATE CRUD (EDIT & DELETE) ---
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const skipInitialFocusRef = useRef(true);

  const fetchPortfolio = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setInitialLoading(true);

    try {
      const sessionString = await AsyncStorage.getItem("userSession");
      if (!sessionString) {
        setUserData(null);
        setProducts([]);
        return;
      }

      const user = JSON.parse(sessionString);
      setUserData(user);
      if (!user?.id) {
        setProducts([]);
        return;
      }

      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("id_user", user.id)
        .order("id", { ascending: false });

      if (error) throw error;
      setProducts((data || []).map(normalizeProduct));
    } catch (err) {
      Alert.alert(
        tRef.current("portfolio.loadErrorTitle"),
        err?.message || tRef.current("common.networkError"),
      );
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchPortfolio(false);
  }, [fetchPortfolio]);

  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    const unsubscribe = navigation.addListener("focus", () => {
      if (skipInitialFocusRef.current) {
        skipInitialFocusRef.current = false;
        return;
      }
      fetchPortfolio(true);
    });
    return unsubscribe;
  }, [navigation, fetchPortfolio]);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(
        products.map((p) => String(p.category || "").trim()).filter(Boolean),
      ),
    ).sort((a, b) => a.localeCompare(b));
    return [ALL_CATEGORIES_KEY, ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    if (selectedCategory === ALL_CATEGORIES_KEY) return products;
    return products.filter(
      (p) =>
        String(p.category || "")
          .trim()
          .toLowerCase() === selectedCategory.toLowerCase(),
    );
  }, [products, selectedCategory]);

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

  const handleGoUpload = () => {
    if (navigation?.navigate) {
      navigation.navigate("UploadProductScreen", { user: userData });
    }
  };

  const handleOpenDetail = (item) => {
    setSelectedProduct(item);
    setIsEditing(false);
    setModalVisible(true);
  };

  const handleCloseDetail = () => {
    if (saving || deleting) return;
    setModalVisible(false);
    setIsEditing(false);
    setSelectedProduct(null);
  };

  // --- MASUK MODE EDIT ---
  const handleStartEdit = () => {
    if (!selectedProduct) return;
    setEditName(selectedProduct.name || "");
    setEditPrice(
      selectedProduct.price !== null && selectedProduct.price !== undefined
        ? String(Math.round(selectedProduct.price))
        : "",
    );
    setEditCategory(selectedProduct.category || "");
    setEditDescription(selectedProduct.description || "");
    setIsEditing(true);
  };

  // --- SIMPAN PERUBAHAN (UPDATE) ---
  const handleSaveEdit = async () => {
    if (!selectedProduct || !userData?.id) return;

    const trimmedName = editName.trim();
    if (!trimmedName) {
      Alert.alert("Validasi", "Nama produk tidak boleh kosong.");
      return;
    }

    const cleanedPrice = editPrice.replace(/[^0-9]/g, "");
    const numericPrice = cleanedPrice ? Number(cleanedPrice) : null;
    if (
      numericPrice !== null &&
      (!Number.isFinite(numericPrice) || numericPrice < 0)
    ) {
      Alert.alert("Validasi", "Harga harus berupa angka yang valid.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        kategori: editCategory.trim() || selectedProduct.category || null,
        price: numericPrice,
        description: editDescription.trim(),
      };

      const { data, error } = await supabase
        .from("products")
        .update(payload)
        .eq("id", selectedProduct.id)
        .eq("id_user", userData.id)
        .select("*")
        .single();

      if (error) throw error;

      const updated = normalizeProduct(data);
      setProducts((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setSelectedProduct(updated);
      setIsEditing(false);
      Alert.alert("Berhasil", "Produk berhasil diperbarui.");
    } catch (err) {
      Alert.alert(
        "Gagal Memperbarui",
        err?.message || t("common.networkError"),
      );
    } finally {
      setSaving(false);
    }
  };

  // --- KONFIRMASI & HAPUS PRODUK (DELETE) ---
  const handleConfirmDelete = () => {
    if (!selectedProduct) return;
    Alert.alert(
      "Hapus Produk?",
      `Produk "${selectedProduct.name || t("common.defaultProduct")}" akan dihapus permanen dari katalog.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: handleDeleteProduct,
        },
      ],
    );
  };

  const handleDeleteProduct = async () => {
    if (!selectedProduct || !userData?.id) return;
    setDeleting(true);

    try {
      const { error } = await supabase
        .from("products")
        .delete()
        .eq("id", selectedProduct.id)
        .eq("id_user", userData.id);

      if (error) throw error;

      const storagePath = extractStoragePath(selectedProduct.imageUrl);
      if (storagePath) {
        await supabase.storage
          .from("product-images")
          .remove([storagePath])
          .catch(() => {});
      }

      const deletedId = selectedProduct.id;
      setProducts((prev) => prev.filter((item) => item.id !== deletedId));
      setModalVisible(false);
      setIsEditing(false);
      setSelectedProduct(null);
      Alert.alert("Berhasil", "Produk berhasil dihapus dari katalog.");
    } catch (err) {
      const msg = String(err?.message || "");
      const isForeignKey =
        err?.code === "23503" || msg.toLowerCase().includes("foreign key");

      if (isForeignKey) {
        Alert.alert(
          "Tidak Bisa Dihapus",
          "Produk ini tidak dapat dihapus karena sudah pernah dipesan oleh pelanggan. Anda tetap bisa mengubah nama, harga, atau deskripsinya melalui tombol Edit.",
        );
      } else {
        Alert.alert("Gagal Menghapus", msg || t("common.networkError"));
      }
    } finally {
      setDeleting(false);
    }
  };

  const renderProduct = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => handleOpenDetail(item)}
      activeOpacity={0.85}
    >
      <View style={styles.imgWrap}>
        {item.imageUrl ? (
          <Image
            source={{ uri: item.imageUrl }}
            style={styles.img}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.imgFallback}>
            <Ionicons name="shirt-outline" size={32} color="#642D40" />
          </View>
        )}
      </View>

      <View style={styles.cardBody}>
        {item.category ? (
          <Text style={styles.categoryTag} numberOfLines={1}>
            {tc(item.category)}
          </Text>
        ) : null}
        <Text style={styles.prodName} numberOfLines={1}>
          {item.name || t("common.defaultProduct")}
        </Text>
        <Text style={styles.prodPrice} numberOfLines={1}>
          {formatRupiah(item.price, t("portfolio.priceNotSet"))}
        </Text>
      </View>
    </TouchableOpacity>
  );

  const countLabel =
    filteredProducts.length === 1
      ? t("portfolio.itemCountOne")
      : t("portfolio.itemCountOther", { count: filteredProducts.length });

  if (initialLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#642D40" />
          <Text style={styles.loadingText}>{t("portfolio.loadingText")}</Text>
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
            {t("portfolio.sessionMissingDesc")}
          </Text>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => fetchPortfolio(false)}
            activeOpacity={0.8}
          >
            <Text style={styles.primaryBtnText}>
              {t("portfolio.reloadBtn")}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9F6F6" />

      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.title}>{t("portfolio.title")}</Text>
            <Text style={styles.subtitle}>{t("portfolio.subtitle")}</Text>
          </View>

          {navigation?.navigate ? (
            <TouchableOpacity
              style={styles.addBtn}
              onPress={handleGoUpload}
              activeOpacity={0.85}
            >
              <Ionicons name="add" size={18} color="#FFF" />
              <Text style={styles.addBtnText}>{t("portfolio.addBtn")}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {products.length > 0 && (
          <View style={styles.metaRow}>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>{countLabel}</Text>
            </View>
          </View>
        )}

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
      </View>

      <FlatList
        data={filteredProducts}
        renderItem={renderProduct}
        keyExtractor={(item) => String(item.id)}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={[
          styles.listContent,
          filteredProducts.length === 0 && styles.listEmptyGrow,
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchPortfolio(true)}
            colors={["#642D40"]}
            tintColor="#642D40"
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="images-outline" size={32} color="#642D40" />
            </View>
            <Text style={styles.emptyCardTitle}>
              {products.length === 0
                ? t("portfolio.emptyTitle")
                : t("portfolio.emptyCategoryTitle")}
            </Text>
            <Text style={styles.emptyCardSubtitle}>
              {products.length === 0
                ? t("portfolio.emptySubtitle")
                : t("portfolio.emptyCategorySubtitle")}
            </Text>
            {products.length === 0 && navigation?.navigate ? (
              <TouchableOpacity
                style={styles.emptyCtaBtn}
                onPress={handleGoUpload}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="cloud-upload-outline"
                  size={16}
                  color="#FFF"
                  style={{ marginRight: 7 }}
                />
                <Text style={styles.emptyCtaText}>
                  {t("portfolio.emptyCta")}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        }
      />

      {/* Modal Detail / Edit Karya */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={handleCloseDetail}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {isEditing ? "Edit Produk" : t("portfolio.modalTitle")}
              </Text>
              <TouchableOpacity
                onPress={handleCloseDetail}
                style={styles.modalCloseBtn}
                disabled={saving || deleting}
              >
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {selectedProduct && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.modalScroll}
                keyboardShouldPersistTaps="handled"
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

                {!isEditing ? (
                  <>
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
                          t("portfolio.priceNotSet"),
                        )}
                      </Text>

                      <View style={styles.modalDivider} />

                      <View style={styles.modalMetaRow}>
                        <Text style={styles.modalMetaLabel}>
                          {t("portfolio.categoryLabel")}
                        </Text>
                        <Text style={styles.modalMetaValue}>
                          {selectedProduct.category
                            ? tc(selectedProduct.category)
                            : t("portfolio.uncategorized")}
                        </Text>
                      </View>

                      <View style={styles.modalMetaRow}>
                        <Text style={styles.modalMetaLabel}>
                          {t("portfolio.priceLabel")}
                        </Text>
                        <Text style={styles.modalMetaValue}>
                          {formatRupiah(
                            selectedProduct.price,
                            t("portfolio.priceNotSet"),
                          )}
                        </Text>
                      </View>

                      <View style={styles.modalDivider} />

                      <Text
                        style={
                          selectedProduct.description
                            ? styles.modalDesc
                            : styles.modalDescEmpty
                        }
                      >
                        {selectedProduct.description ||
                          t("portfolio.noDescription")}
                      </Text>
                    </View>

                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        style={styles.editBtn}
                        onPress={handleStartEdit}
                        activeOpacity={0.85}
                        disabled={deleting}
                      >
                        <Ionicons
                          name="create-outline"
                          size={18}
                          color="#FFFFFF"
                          style={{ marginRight: 6 }}
                        />
                        <Text style={styles.editBtnText}>Edit</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.deleteBtn,
                          deleting && styles.btnDisabled,
                        ]}
                        onPress={handleConfirmDelete}
                        activeOpacity={0.85}
                        disabled={deleting}
                      >
                        {deleting ? (
                          <ActivityIndicator size="small" color="#B91C1C" />
                        ) : (
                          <>
                            <Ionicons
                              name="trash-outline"
                              size={18}
                              color="#B91C1C"
                              style={{ marginRight: 6 }}
                            />
                            <Text style={styles.deleteBtnText}>Hapus</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      style={styles.closeBtnOutline}
                      onPress={handleCloseDetail}
                      activeOpacity={0.85}
                      disabled={deleting}
                    >
                      <Text style={styles.closeBtnOutlineText}>
                        {t("portfolio.closeBtn")}
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <View style={styles.modalInfoCard}>
                      <Text style={styles.inputLabel}>Nama Produk</Text>
                      <TextInput
                        style={styles.input}
                        value={editName}
                        onChangeText={setEditName}
                        placeholder="Contoh: Blazer Slim Fit"
                        placeholderTextColor="#9CA3AF"
                      />

                      <Text style={styles.inputLabel}>Harga (Rp)</Text>
                      <TextInput
                        style={styles.input}
                        value={editPrice}
                        onChangeText={(text) =>
                          setEditPrice(text.replace(/[^0-9]/g, ""))
                        }
                        placeholder="Contoh: 250000"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="numeric"
                      />

                      <Text style={styles.inputLabel}>Kategori</Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.editCatRow}
                      >
                        {MODEL_CATEGORIES.map((cat) => {
                          const active =
                            editCategory.trim().toLowerCase() ===
                            cat.toLowerCase();
                          return (
                            <TouchableOpacity
                              key={cat}
                              style={[
                                styles.editCatChip,
                                active && styles.editCatChipActive,
                              ]}
                              onPress={() => setEditCategory(cat)}
                              activeOpacity={0.75}
                            >
                              <Text
                                style={[
                                  styles.editCatChipText,
                                  active && styles.editCatChipTextActive,
                                ]}
                              >
                                {tc(cat)}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>

                      <Text style={styles.inputLabel}>Deskripsi</Text>
                      <TextInput
                        style={[styles.input, styles.textArea]}
                        value={editDescription}
                        onChangeText={setEditDescription}
                        placeholder="Tambahkan detail bahan, ukuran, atau estimasi pengerjaan..."
                        placeholderTextColor="#9CA3AF"
                        multiline
                        textAlignVertical="top"
                      />
                    </View>

                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        style={styles.cancelEditBtn}
                        onPress={() => setIsEditing(false)}
                        activeOpacity={0.85}
                        disabled={saving}
                      >
                        <Text style={styles.cancelEditBtnText}>Batal</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.saveBtn, saving && styles.btnDisabled]}
                        onPress={handleSaveEdit}
                        activeOpacity={0.85}
                        disabled={saving}
                      >
                        {saving ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text style={styles.saveBtnText}>
                            Simpan Perubahan
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </>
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
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#642D40",
    marginTop: 12,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#7A6F73",
    marginTop: 6,
    marginBottom: 20,
    textAlign: "center",
    lineHeight: 19,
  },
  primaryBtn: {
    backgroundColor: "#642D40",
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  // --- HEADER ---
  header: {
    paddingTop: 16,
    paddingBottom: 6,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  headerTextWrap: {
    flex: 1,
    paddingRight: 12,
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
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#642D40",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 2,
  },
  addBtnText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
    marginLeft: 3,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    marginTop: 10,
  },
  countPill: {
    backgroundColor: "#F4ECEF",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  countPillText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#642D40",
  },
  categoryRow: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 6,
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

  // --- GRID KATALOG ---
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 112,
  },
  listEmptyGrow: {
    flexGrow: 1,
    justifyContent: "center",
  },
  row: {
    justifyContent: "space-between",
  },
  card: {
    width: "48%",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    overflow: "hidden",
    marginBottom: 14,
    shadowColor: "#642D40",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  imgWrap: {
    width: "100%",
    height: 152,
    backgroundColor: "#F3F4F6",
  },
  img: {
    width: "100%",
    height: "100%",
  },
  imgFallback: {
    width: "100%",
    height: "100%",
    backgroundColor: "#F4ECEF",
    alignItems: "center",
    justifyContent: "center",
  },
  cardBody: {
    padding: 12,
  },
  categoryTag: {
    fontSize: 10,
    fontWeight: "700",
    color: "#642D40",
    textTransform: "uppercase",
    marginBottom: 2,
  },
  prodName: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#1F2937",
  },
  prodPrice: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#642D40",
    marginTop: 4,
  },

  // --- EMPTY STATE ---
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8DFE2",
    padding: 28,
    alignItems: "center",
  },
  emptyIconCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: "#F4ECEF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyCardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#642D40",
    textAlign: "center",
  },
  emptyCardSubtitle: {
    fontSize: 12.5,
    color: "#8B7F83",
    marginTop: 5,
    textAlign: "center",
    lineHeight: 18,
  },
  emptyCtaBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#642D40",
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
    marginTop: 16,
  },
  emptyCtaText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },

  // --- MODAL DETAIL / EDIT KARYA ---
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#F9F6F6",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "90%",
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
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
    paddingBottom: Platform.OS === "ios" ? 36 : 28,
  },
  modalHeroWrap: {
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#F3F4F6",
    marginBottom: 14,
  },
  modalHeroImg: {
    width: "100%",
    height: 240,
  },
  modalHeroFallback: {
    width: "100%",
    height: 200,
    backgroundColor: "#F4ECEF",
    alignItems: "center",
    justifyContent: "center",
  },
  modalInfoCard: {
    backgroundColor: "#FFFFFF",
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
  modalDivider: {
    height: 1,
    backgroundColor: "#EFE8EB",
    marginVertical: 13,
  },
  modalMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  modalMetaLabel: {
    fontSize: 12.5,
    color: "#7A6F73",
  },
  modalMetaValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1F2937",
  },
  modalDesc: {
    fontSize: 13,
    color: "#4B5563",
    lineHeight: 19,
  },
  modalDescEmpty: {
    fontSize: 13,
    color: "#9CA3AF",
    fontStyle: "italic",
  },

  // --- TOMBOL CRUD ---
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 10,
  },
  editBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#642D40",
    borderRadius: 14,
    paddingVertical: 13,
  },
  editBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  deleteBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEE2E2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 14,
    paddingVertical: 13,
  },
  deleteBtnText: {
    color: "#B91C1C",
    fontSize: 14,
    fontWeight: "700",
  },
  closeBtnOutline: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtnOutlineText: {
    color: "#5C5256",
    fontSize: 14,
    fontWeight: "700",
  },

  // --- FORM EDIT ---
  inputLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#642D40",
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: "#1F2937",
  },
  textArea: {
    minHeight: 88,
    paddingTop: 11,
  },
  editCatRow: {
    paddingVertical: 4,
    gap: 8,
  },
  editCatChip: {
    backgroundColor: "#F9F6F6",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  editCatChipActive: {
    backgroundColor: "#642D40",
    borderColor: "#642D40",
  },
  editCatChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#5C5256",
  },
  editCatChipTextActive: {
    color: "#FFFFFF",
  },
  cancelEditBtn: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8DFE2",
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelEditBtnText: {
    color: "#5C5256",
    fontSize: 14,
    fontWeight: "700",
  },
  saveBtn: {
    flex: 1.6,
    backgroundColor: "#642D40",
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
