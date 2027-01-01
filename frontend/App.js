import "react-native-gesture-handler"; // WAJIB DI BARIS PALING ATAS NOMOR 1
import React, { useState } from "react";
import { Text } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { LanguageProvider, useLanguage } from "./src/context/LanguageContext";
import { RealtimeProvider } from "./src/context/RealtimeContext";
// Import Halaman
import LoginScreen from "./src/screens/LoginScreen";
import RegisterScreen from "./src/screens/RegisterScreen";

import TailorDashboard from "./src/screens/tailor/DashboardScreen";
import UploadProductScreen from "./src/screens/tailor/UploadProductScreen";
import PortfolioScreen from "./src/screens/tailor/PortfolioScreen";
import TailorProfileScreen from "./src/screens/tailor/ProfileScreen";
import ClientListScreen from "./src/screens/tailor/ClientListScreen";
import OrderApprovalScreen from "./src/screens/tailor/OrderApprovalScreen";

import AiStyleScreen from "./src/screens/customer/AiStyleScreen";
import CustomerHome from "./src/screens/customer/HomeScreen";
import ExploreScreen from "./src/screens/customer/ExploreScreen";
import OrdersScreen from "./src/screens/customer/OrdersScreen";
import CustomerProfileScreen from "./src/screens/customer/ProfileScreen";

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();
const TailorStack = createStackNavigator();

// --- Navigasi Bawah Customer ---
function CustomerTabs({ onLogout }) {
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
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "600",
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={CustomerHome}
        options={{
          tabBarLabel: ({ color }) => (
            <TabBarLabel labelKey="tabs.home" color={color} />
          ),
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
          tabBarLabel: ({ color }) => (
            <TabBarLabel labelKey="tabs.tailors" color={color} />
          ),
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
          tabBarLabel: ({ color }) => (
            <TabBarLabel labelKey="tabs.aiStyle" color={color} />
          ),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "scan" : "scan-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      <Tab.Screen
        name="Orders"
        component={OrdersScreen}
        options={{
          tabBarLabel: ({ color }) => (
            <TabBarLabel labelKey="tabs.orders" color={color} />
          ),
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
        options={{
          tabBarLabel: ({ color }) => (
            <TabBarLabel labelKey="tabs.profile" color={color} />
          ),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "person" : "person-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      >
        {(props) => <CustomerProfileScreen {...props} onLogout={onLogout} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

// --- Navigasi Bawah Tailor ---
function TailorTabs({ onLogout }) {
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
          borderTopWidth: 1,
          borderTopColor: "#F0F0F0",
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "600",
        },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={TailorDashboard}
        options={{
          tabBarLabel: ({ color }) => (
            <TabBarLabel labelKey="tabs.home" color={color} />
          ),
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
        name="Portfolio"
        component={PortfolioScreen}
        options={{
          tabBarLabel: ({ color }) => (
            <TabBarLabel labelKey="tabs.portfolio" color={color} />
          ),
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
          tabBarLabel: ({ color }) => (
            <TabBarLabel labelKey="tabs.approval" color={color} />
          ),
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
        name="Clients"
        component={ClientListScreen}
        options={{
          tabBarLabel: ({ color }) => (
            <TabBarLabel labelKey="tabs.clients" color={color} />
          ),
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
        name="Profile"
        options={{
          tabBarLabel: ({ color }) => (
            <TabBarLabel labelKey="tabs.profile" color={color} />
          ),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "person" : "person-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      >
        {(props) => <TailorProfileScreen {...props} onLogout={onLogout} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

function TabBarLabel({ labelKey, color }) {
  const { t } = useLanguage();
  return (
    <Text
      style={{
        fontSize: 10,
        fontWeight: "600",
        color,
        textAlign: "center",
      }}
      numberOfLines={1}
    >
      {t(labelKey)}
    </Text>
  );
}

// --- Stack Pembungkus Tailor (agar bisa buka UploadProductScreen dkk.) ---
function TailorNavigator({ onLogout }) {
  return (
    <TailorStack.Navigator screenOptions={{ headerShown: false }}>
      <TailorStack.Screen name="TailorTabs">
        {(props) => <TailorTabs {...props} onLogout={onLogout} />}
      </TailorStack.Screen>
      <TailorStack.Screen
        name="UploadProductScreen"
        component={UploadProductScreen}
      />
      <TailorStack.Screen
        name="ClientListScreen"
        component={ClientListScreen}
      />
      <TailorStack.Screen
        name="OrderApproval"
        component={OrderApprovalScreen}
        options={{ headerShown: false }}
      />
    </TailorStack.Navigator>
  );
}

export default function App() {
  const [userSession, setUserSession] = useState(null);

  const handleLogout = () => {
    setUserSession(null);
  };

  return (
    <LanguageProvider>
      <RealtimeProvider enabled={userSession != null}>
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
                <Stack.Screen name="TailorMain">
                  {(props) => (
                    <TailorNavigator {...props} onLogout={handleLogout} />
                  )}
                </Stack.Screen>
              ) : (
                <Stack.Screen name="CustomerMain">
                  {(props) => (
                    <CustomerTabs {...props} onLogout={handleLogout} />
                  )}
                </Stack.Screen>
              )}
            </Stack.Navigator>
          </NavigationContainer>
        </GestureHandlerRootView>
      </RealtimeProvider>
    </LanguageProvider>
  );
}
