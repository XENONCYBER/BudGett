import { Colors } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { useTransactionStore } from "@/store/transaction-store";
import { useUserStore } from "@/store/user-store";
import {
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    useFonts,
} from "@expo-google-fonts/inter";
import { DarkTheme, ThemeProvider } from "@react-navigation/native";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "../global.css";

// Custom dark theme for the app
const BudgettDarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Colors.primary.main,
    background: Colors.surface.background,
    card: Colors.surface.container,
    text: Colors.text.primary,
    border: Colors.outline,
    notification: Colors.error,
  },
};

export const unstable_settings = {
  anchor: "(tabs)",
};

function useProtectedRoute() {
  const segments = useSegments();
  const router = useRouter();
  const { user, initialized } = useAuthStore();
  const { profile, fetchProfile } = useUserStore();

  useEffect(() => {
    if (!initialized) return;

    const inAuthGroup = segments[0] === "(auth)";

    if (!user && !inAuthGroup) {
      // Not signed in, redirect to welcome
      router.replace("/(auth)/welcome");
    } else if (user && inAuthGroup) {
      // Signed in but on auth screen
      if (profile) {
        // Has profile, go to main app
        router.replace("/(tabs)");
      } else {
        // Check if profile exists
        fetchProfile(user.uid).then((existingProfile) => {
          if (existingProfile) {
            router.replace("/(tabs)");
          } else {
            // No profile, go to setup
            router.replace("/(auth)/profile-setup");
          }
        });
      }
    }
  }, [user, initialized, segments, profile]);
}

function useFirebaseSubscriptions() {
  const { user } = useAuthStore();
  const { subscribeToFriends, subscribeToRequests } = useFriendsStore();
  const { subscribeToTransactions, subscribeToSettlements } =
    useTransactionStore();
  const { subscribeToAccounts } = useAccountStore();
  const {
    subscribeToContacts,
    subscribeToTransactions: subscribeToContactTxs,
  } = useContactsStore();

  useEffect(() => {
    if (!user) return;

    // Subscribe to real-time updates
    const unsubFriends = subscribeToFriends(user.uid);
    const unsubRequests = subscribeToRequests(user.uid);
    const unsubTransactions = subscribeToTransactions(user.uid);
    const unsubSettlements = subscribeToSettlements(user.uid);
    const unsubAccounts = subscribeToAccounts(user.uid);
    const unsubContacts = subscribeToContacts(user.uid);
    const unsubContactTxs = subscribeToContactTxs(user.uid);

    return () => {
      unsubFriends();
      unsubRequests();
      unsubTransactions();
      unsubSettlements();
      unsubAccounts();
      unsubContacts();
      unsubContactTxs();
    };
  }, [user]);
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const { initializeAuth, initialized } = useAuthStore();

  // Initialize Firebase auth listener
  useEffect(() => {
    const unsubscribe = initializeAuth();
    return () => unsubscribe();
  }, []);

  // Handle route protection
  useProtectedRoute();

  // Set up real-time subscriptions
  useFirebaseSubscriptions();

  if (!fontsLoaded || !initialized) {
    return (
      <View style={styles.splashContainer}>
        <View style={styles.splashContent}>
          <Image
            source={require("@/assets/logo.png")}
            style={styles.logoImage}
            resizeMode="contain"
          />
          <Text style={styles.splashTitle}>Budgett</Text>
          <Text style={styles.splashSubtitle}>Smart Money Management</Text>
        </View>
        <View style={styles.splashFooter}>
          <ActivityIndicator size="small" color="#4ADE80" />
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider value={BudgettDarkTheme}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: Colors.surface.background },
            headerTintColor: Colors.text.primary,
            contentStyle: { backgroundColor: Colors.surface.background },
            animation: "simple_push",
            fullScreenGestureEnabled: true,
            gestureDirection: "horizontal",
          }}
        >
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="notifications"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_right",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="transaction/create"
            options={{
              presentation: "fullScreenModal",
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_bottom",
              animationDuration: 200,
            }}
          />
          <Stack.Screen
            name="transaction/[id]"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_right",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="settle/index"
            options={{
              title: "Settlements",
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_right",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="settle/[friendId]"
            options={{
              presentation: "fullScreenModal",
              title: "Settle Up",
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_right",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="settings"
            options={{
              presentation: "fullScreenModal",
              title: "Settings",
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_right",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="settings/accounts"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_right",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="person/[id]"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_right",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="settings/profile"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_right",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="settings/defaults"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_right",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="settings/notifications"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_right",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="settings/categories"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_right",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="settings/quick-transactions"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "slide_from_right",
              animationDuration: 150,
            }}
          />
        </Stack>
        <StatusBar style="light" />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    backgroundColor: "#0A0A0F",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  splashContent: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
  },
  logoImage: {
    width: 150,
    height: 150,
    marginBottom: 24,
  },
  splashTitle: {
    fontSize: 42,
    fontFamily: "Inter_700Bold",
    fontWeight: "800",
    color: "#FFFFFF",
    marginBottom: 8,
    letterSpacing: 1,
  },
  splashSubtitle: {
    fontSize: 16,
    color: "#888888",
    fontWeight: "500",
    letterSpacing: 0.5,
  },
  splashFooter: {
    paddingBottom: 60,
    alignItems: "center",
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: "#666666",
  },
});
