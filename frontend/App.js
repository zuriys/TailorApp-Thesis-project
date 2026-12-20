// import "react-native-gesture-handler"; // WAJIB DI BARIS PALING ATAS NOMOR 1
// import React, { useState } from "react";
// import { NavigationContainer } from "@react-navigation/native";
// import { createStackNavigator } from "@react-navigation/stack";
// import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
// import { Ionicons } from "@expo/vector-icons";
// import { GestureHandlerRootView } from "react-native-gesture-handler"; //

// // Import Halaman
// import LoginScreen from "./src/screens/LoginScreen";
// import CustomerHome from "./src/screens/customer/HomeScreen";
// import TailorDashboard from "./src/screens/tailor/DashboardScreen";
// import RegisterScreen from "./src/screens/RegisterScreen";
// import UploadProductScreen from "./src/screens/tailor/UploadProductScreen";

// const Stack = createStackNavigator();
// const Tab = createBottomTabNavigator();
// const TailorStack = createStackNavigator(); // <--- STACK KHUSUS TAILOR

// // --- Navigasi Bawah Customer (Kayla) ---
// function CustomerTabs() {
//   return (
//     <Tab.Navigator
//       screenOptions={{ tabBarActiveTintColor: "#A02040", headerShown: false }}
//     >
//       <Tab.Screen
//         name="Dashboard"
//         component={CustomerHome}
//         options={{
//           tabBarIcon: ({ color }) => (
//             <Ionicons name="grid-outline" size={22} color={color} />
//           ),
//         }}
//       />
//       <Tab.Screen
//         name="Orders"
//         component={CustomerHome} // Nanti diganti screen Order
//         options={{
//           tabBarIcon: ({ color }) => (
//             <Ionicons name="receipt-outline" size={22} color={color} />
//           ),
//         }}
//       />
//       <Tab.Screen
//         name="AI Style"
//         component={CustomerHome} // Nanti diganti screen AI Match
//         options={{
//           tabBarIcon: ({ color }) => (
//             <Ionicons name="sparkles-outline" size={22} color={color} />
//           ),
//         }}
//       />
//       <Tab.Screen
//         name="Profile"
//         component={CustomerHome}
//         options={{
//           tabBarIcon: ({ color }) => (
//             <Ionicons name="person-outline" size={22} color={color} />
//           ),
//         }}
//       />
//     </Tab.Navigator>
//   );
// }

// // --- Navigasi Bawah Tailor (Pak Royandi) ---
// function TailorTabs() {
//   return (
//     <Tab.Navigator
//       screenOptions={{ tabBarActiveTintColor: "#A02040", headerShown: false }}
//     >
//       <Tab.Screen
//         name="Dashboard"
//         component={TailorDashboard}
//         options={{
//           tabBarIcon: ({ color }) => (
//             <Ionicons name="speedometer-outline" size={22} color={color} />
//           ),
//         }}
//       />
//       <Tab.Screen
//         name="Orders"
//         component={TailorDashboard}
//         options={{
//           tabBarIcon: ({ color }) => (
//             <Ionicons name="list-outline" size={22} color={color} />
//           ),
//         }}
//       />
//       <Tab.Screen
//         name="Clients"
//         component={TailorDashboard}
//         options={{
//           tabBarIcon: ({ color }) => (
//             <Ionicons name="people-outline" size={22} color={color} />
//           ),
//         }}
//       />
//     </Tab.Navigator>
//   );
// }

// export default function App() {
//   const [userSession, setUserSession] = useState(null);

//   return (
//     <GestureHandlerRootView style={{ flex: 1 }}>
//       <NavigationContainer>
//         <Stack.Navigator screenOptions={{ headerShown: false }}>
//           {userSession == null ? (
//             <>
//               <Stack.Screen name="Login">
//                 {(props) => (
//                   <LoginScreen
//                     {...props}
//                     onLoginSuccess={(data) => setUserSession(data)}
//                   />
//                 )}
//               </Stack.Screen>
//               <Stack.Screen name="Register" component={RegisterScreen} />
//             </>
//           ) : userSession.role === "tailor" ? (
//             <Stack.Screen name="TailorMain" component={TailorTabs} />
//           ) : (
//             <Stack.Screen name="CustomerMain" component={CustomerTabs} />
//           )}
//         </Stack.Navigator>
//       </NavigationContainer>
//     </GestureHandlerRootView>
//   );
// }

import "react-native-gesture-handler"; // WAJIB DI BARIS PALING ATAS NOMOR 1
import React, { useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { GestureHandlerRootView } from "react-native-gesture-handler";

// Import Halaman
import LoginScreen from "./src/screens/LoginScreen";
import CustomerHome from "./src/screens/customer/HomeScreen";
import TailorDashboard from "./src/screens/tailor/DashboardScreen";
import RegisterScreen from "./src/screens/RegisterScreen";
import UploadProductScreen from "./src/screens/tailor/UploadProductScreen";

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();
const TailorStack = createStackNavigator(); // <--- STACK KHUSUS TAILOR

// --- Navigasi Bawah Customer (Kayla) ---
function CustomerTabs() {
  return (
    <Tab.Navigator
      screenOptions={{ tabBarActiveTintColor: "#A02040", headerShown: false }}
    >
      <Tab.Screen
        name="Dashboard"
        component={CustomerHome}
        options={{
          tabBarIcon: ({ color }) => (
            <Ionicons name="grid-outline" size={22} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Orders"
        component={CustomerHome}
        options={{
          tabBarIcon: ({ color }) => (
            <Ionicons name="receipt-outline" size={22} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="AI Style"
        component={CustomerHome}
        options={{
          tabBarIcon: ({ color }) => (
            <Ionicons name="sparkles-outline" size={22} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={CustomerHome}
        options={{
          tabBarIcon: ({ color }) => (
            <Ionicons name="person-outline" size={22} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

// --- Navigasi Bawah Tailor (Pak Royandi) ---
function TailorTabs() {
  return (
    <Tab.Navigator
      screenOptions={{ tabBarActiveTintColor: "#A02040", headerShown: false }}
    >
      <Tab.Screen
        name="Dashboard"
        component={TailorDashboard}
        options={{
          tabBarIcon: ({ color }) => (
            <Ionicons name="speedometer-outline" size={22} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Orders"
        component={TailorDashboard}
        options={{
          tabBarIcon: ({ color }) => (
            <Ionicons name="list-outline" size={22} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Clients"
        component={TailorDashboard}
        options={{
          tabBarIcon: ({ color }) => (
            <Ionicons name="people-outline" size={22} color={color} />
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
    </TailorStack.Navigator>
  );
}

export default function App() {
  const [userSession, setUserSession] = useState(null);

  return (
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
  );
}
