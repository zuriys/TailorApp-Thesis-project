import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { supabase } from "../../config/supabase";

export default function ClientDetailScreen({ route }) {
  const { customer } = route.params;
  const [meas, setMeas] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMeasurements();
  }, []);

  const fetchMeasurements = async () => {
    const { data } = await supabase
      .from("measurements")
      .select("*")
      .eq("id_user", customer.id)
      .maybeSingle();

    if (data) setMeas(data);
    setLoading(false);
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>{customer.name}'s Profile</Text>
      <View style={styles.card}>
        <Text style={styles.label}>BODY MEASUREMENTS</Text>
        {loading ? (
          <ActivityIndicator />
        ) : (
          <View>
            <Text style={styles.item}>Chest: {meas?.chest_size || "-"} cm</Text>
            <Text style={styles.item}>Waist: {meas?.waist_size || "-"} cm</Text>
            <Text style={styles.item}>Hip: {meas?.hip_size || "-"} cm</Text>
            <Text style={styles.item}>
              Shoulder: {meas?.shoulder_width || "-"} cm
            </Text>
            <Text style={styles.item}>Notes: {meas?.notes || "No notes"}</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9F6F6", padding: 20 },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#642D40",
    marginBottom: 20,
  },
  card: {
    backgroundColor: "#FFF",
    padding: 20,
    borderRadius: 20,
    elevation: 2,
  },
  label: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#7D8597",
    letterSpacing: 1,
    marginBottom: 15,
  },
  item: { fontSize: 16, color: "#2E3E5C", marginBottom: 8 },
});
