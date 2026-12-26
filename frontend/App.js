import "react-native-gesture-handler"; // WAJIB DI BARIS PALING ATAS NOMOR 1
import React, { useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { LanguageProvider } from "./src/context/LanguageContext";

// Import Halaman
import LoginScreen from "./src/screens/LoginScreen";
import TailorDashboard from "./src/screens/tailor/DashboardScreen";
import RegisterScreen from "./src/screens/RegisterScreen";
import UploadProductScreen from "./src/screens/tailor/UploadProductScreen";
import PortfolioScreen from "./src/screens/tailor/PortfolioScreen"; // Kita buat bsk/nanti
import TailorProfileScreen from "./src/screens/tailor/ProfileScreen"; // Kita buat sekarang
import ClientListScreen from "./src/screens/tailor/ClientListScreen";
import OrderApprovalScreen from "./src/screens/tailor/OrderApprovalScreen";

import AiStyleScreen from "./src/screens/customer/AiStyleScreen";
import CustomerHome from "./src/screens/customer/HomeScreen";
import ExploreScreen from "./src/screens/customer/ExploreScreen"; // Buat file ini!
import OrdersScreen from "./src/screens/customer/OrdersScreen"; // Buat file ini!
import CustomerProfileScreen from "./src/screens/customer/ProfileScreen";
// Buat file ini!

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();
const TailorStack = createStackNavigator(); // <--- STACK KHUSUS TAILOR

// --- Navigasi Bawah Customer (Kayla) ---

function CustomerTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: "#642D40",
        tabBarInactiveTintColor: "#9FA5C0",
        headerShown: false,
        tabBarStyle: {
          height: 65,
          paddingBottom: 10,
          paddingTop: 10,
          backgroundColor: "#FFFFFF",
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={CustomerHome}
        options={{
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "grid" : "grid-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      <Tab.Screen
        name="Tailors"
        component={ExploreScreen}
        options={{
          tabBarLabel: "Tailors",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "people" : "people-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      <Tab.Screen
        name="AI Style"
        component={AiStyleScreen}
        options={{
          tabBarIcon: ({ color }) => (
            <Ionicons name="sparkles" size={24} color={color} />
          ),
        }}
      />

      <Tab.Screen
        name="Orders"
        component={OrdersScreen}
        options={{
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "receipt" : "receipt-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      <Tab.Screen
        name="Profile"
        component={CustomerProfileScreen} // Arahkan ke file yang benar
        options={{
          tabBarLabel: "Profile",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "person" : "person-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

function TailorTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        // Warna saat menu diklik (Burgundy Mewah)
        tabBarActiveTintColor: "#642D40",
        // Warna saat menu sedang tidak aktif (Abu-abu)
        tabBarInactiveTintColor: "#9FA5C0",
        // Hilangkan header bawaan Expo yang kaku
        headerShown: false,
        // Pengaturan gaya bar bawah
        tabBarStyle: {
          height: 65,
          paddingBottom: 10,
          paddingTop: 10,
          backgroundColor: "#FFFFFF",
          borderTopWidth: 1,
          borderTopColor: "#F0F0F0",
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "600",
        },
      }}
    >
      {/* 1. Dashboard: Metrik & Antrean Ringkas */}
      <Tab.Screen
        name="Dashboard"
        component={TailorDashboard}
        options={{
          tabBarLabel: "Dashboard",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "grid" : "grid-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      {/* 2. Orders: Daftar Pesanan Masuk secara Detail */}
      <Tab.Screen
        name="Portfolio"
        component={PortfolioScreen} // Sementara arahkan ke dashboard jika belum ada file khusus
        options={{
          tabBarLabel: "Portfolio",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "list" : "list-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      <Tab.Screen
        name="Orders"
        component={OrderApprovalScreen}
        options={{
          headerShown: false,
          tabBarLabel: "Orders",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? "receipt" : "receipt-outline"}
              size={size}
              color={color}
            />
          ),
        }}
      />

      {/* 3. Clients: Daftar Pelanggan Terdaftar */}
      <Tab.Screen
        name="Clients"
        component={ClientListScreen} // Arahkan ke file ClientListScreen.js
        options={{
          tabBarLabel: "Clients",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "people" : "people-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      {/* 4. Profile: Identitas Atelier & Logout */}
      <Tab.Screen
        name="Profile"
        component={TailorProfileScreen} // Arahkan ke file TailorProfileScreen.js
        options={{
          tabBarLabel: "Profile",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "person" : "person-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

// --- PEMBUNGKUS HALAMAN TAILOR (SUPAYA BISA BUKA UPLOAD PRODUK) ---
function TailorNavigator() {
  return (
    <TailorStack.Navigator screenOptions={{ headerShown: false }}>
      <TailorStack.Screen name="TailorTabs" component={TailorTabs} />
      <TailorStack.Screen
        name="UploadProductScreen"
        component={UploadProductScreen}
      />
      <TailorStack.Screen
        name="ClientListScreen"
        component={ClientListScreen}
      />
      <Stack.Screen
        name="OrderApproval"
        component={OrderApprovalScreen}
        options={{ headerShown: false }}
      />
    </TailorStack.Navigator>
  );
}

export default function App() {
  const [userSession, setUserSession] = useState(null);

  return (
    <LanguageProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <NavigationContainer>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            {userSession == null ? (
              <>
                <Stack.Screen name="Login">
                  {(props) => (
                    <LoginScreen
                      {...props}
                      onLoginSuccess={(data) => setUserSession(data)}
                    />
                  )}
                </Stack.Screen>
                <Stack.Screen name="Register" component={RegisterScreen} />
              </>
            ) : userSession.role === "tailor" ? (
              // Menggunakan TailorNavigator, bukan TailorTabs langsung
              <Stack.Screen name="TailorMain" component={TailorNavigator} />
            ) : (
              <Stack.Screen name="CustomerMain" component={CustomerTabs} />
            )}
          </Stack.Navigator>
        </NavigationContainer>
      </GestureHandlerRootView>
    </LanguageProvider>
  );
}
