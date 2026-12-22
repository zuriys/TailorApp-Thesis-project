import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  SafeAreaView,
  ActivityIndicator,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../../config/supabase";

export default function PortfolioScreen() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPortfolio();
  }, []);

  const fetchPortfolio = async () => {
    setLoading(true);
    try {
      const sessionString = await AsyncStorage.getItem("userSession");
      if (sessionString) {
        const user = JSON.parse(sessionString);

        // Mengambil produk HANYA milik penjahit ini
        const { data, error } = await supabase
          .from("products")
          .select("*")
          .eq("id_user", user.id) // Filter by tailor ID
          .order("id", { ascending: false });

        if (error) throw error;
        setProducts(data || []);
      }
    } catch (e) {
      console.log("Error loading portfolio:", e);
    } finally {
      setLoading(false);
    }
  };

  const renderProduct = ({ item }) => (
    <View style={styles.card}>
      <Image source={{ uri: item.image_url }} style={styles.img} />
      <Text style={styles.prodName}>{item.name}</Text>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{item.kategori}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Atelier Portfolio</Text>
        <Text style={styles.subtitle}>Galeri karya jahitan Anda.</Text>

        {loading ? (
          <ActivityIndicator size="large" color="#642D40" />
        ) : (
          <FlatList
            data={products}
            renderItem={renderProduct}
            keyExtractor={(item) => item.id}
            numColumns={2} // Tampilan grid
            columnWrapperStyle={styles.row}
            ListEmptyComponent={
              <Text style={styles.empty}>Belum ada produk di katalog.</Text>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9F6F6" },
  content: { padding: 20, flex: 1 },
  title: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#642D40",
    marginBottom: 5,
  },
  subtitle: { fontSize: 13, color: "#7D8597", marginBottom: 20 },
  row: { justifyContent: "space-between" },
  card: {
    backgroundColor: "#FFF",
    width: "48%",
    borderRadius: 16,
    padding: 10,
    marginBottom: 15,
    elevation: 2,
  },
  img: { width: "100%", height: 140, borderRadius: 12 },
  prodName: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#2E3E5C",
    marginTop: 10,
  },
  badge: {
    backgroundColor: "#F4E8EC",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 5,
  },
  badgeText: { fontSize: 10, color: "#642D40", fontWeight: "bold" },
  empty: { textAlign: "center", color: "#9FA5C0", marginTop: 50 },
});
