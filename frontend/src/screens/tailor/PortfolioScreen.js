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
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../config/supabase";
import { useLanguage } from "../../context/LanguageContext";

const ALL_CATEGORIES_KEY = "__ALL__";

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

      // Mengambil produk HANYA milik penjahit ini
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

  // Auto-refresh saat kembali dari UploadProductScreen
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

  // Key internal kategori memakai nilai asli DB; tampilan diterjemahkan lewat tc()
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
    setModalVisible(true);
  };

  const handleCloseDetail = () => {
    setModalVisible(false);
    setSelectedProduct(null);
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

      {/* Modal Detail Karya */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={handleCloseDetail}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t("portfolio.modalTitle")}</Text>
              <TouchableOpacity
                onPress={handleCloseDetail}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {selectedProduct && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.modalScroll}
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

                <TouchableOpacity
                  style={styles.closeBtn}
                  onPress={handleCloseDetail}
                  activeOpacity={0.85}
                >
                  <Text style={styles.closeBtnText}>
                    {t("portfolio.closeBtn")}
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

  // --- MODAL DETAIL KARYA ---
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
    height: 260,
  },
  modalHeroFallback: {
    width: "100%",
    height: 220,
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
    marginBottom: 16,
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
  closeBtn: {
    backgroundColor: "#642D40",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtnText: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "700",
  },
});
