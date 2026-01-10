import { Colors } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { useSharedTransactionStore } from "@/store/shared-transaction-store";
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
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useCallback, useEffect, useState } from "react";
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

function useProtectedRoute(onNavigationComplete: () => void) {
  const segments = useSegments();
  const router = useRouter();
  const { user, initialized } = useAuthStore();
  const { profile, fetchProfile } = useUserStore();
  const [hasNavigated, setHasNavigated] = useState(false);

  useEffect(() => {
    if (!initialized || hasNavigated) return;

    const inAuthGroup = segments[0] === "(auth)";

    const navigateAndComplete = (route: string) => {
      router.replace(route as any);
      setHasNavigated(true);
      // Small delay to ensure navigation is complete
      setTimeout(onNavigationComplete, 100);
    };

    if (!user && !inAuthGroup) {
      // Not signed in, redirect to welcome
      navigateAndComplete("/(auth)/welcome");
    } else if (user && inAuthGroup) {
      // Signed in but on auth screen
      if (profile) {
        // Has profile, go to main app
        navigateAndComplete("/(tabs)");
      } else {
        // Check if profile exists
        fetchProfile(user.uid).then((existingProfile) => {
          if (existingProfile) {
            navigateAndComplete("/(tabs)");
          } else {
            // No profile, go to setup
            navigateAndComplete("/(auth)/profile-setup");
          }
        });
      }
    } else if (user && !inAuthGroup) {
      // Already signed in and on correct screen
      setHasNavigated(true);
      onNavigationComplete();
    } else {
      // Auth screen, waiting
      setHasNavigated(true);
      onNavigationComplete();
    }
  }, [user, initialized, segments, profile, hasNavigated]);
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
  const { subscribeToSharedTransactions } = useSharedTransactionStore();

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
    const unsubSharedTxs = subscribeToSharedTransactions(user.uid);

    return () => {
      unsubFriends();
      unsubRequests();
      unsubTransactions();
      unsubSettlements();
      unsubAccounts();
      unsubContacts();
      unsubContactTxs();
      unsubSharedTxs();
    };
  }, [user]);
}

// Keep the splash screen visible while loading
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const { initializeAuth, initialized } = useAuthStore();
  const [isReady, setIsReady] = useState(false);

  // Set system UI background color to prevent white flash
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(Colors.surface.background);
  }, []);

  // Initialize Firebase auth listener
  useEffect(() => {
    const unsubscribe = initializeAuth();
    return () => unsubscribe();
  }, []);

  // Callback for when navigation is complete
  const handleNavigationComplete = useCallback(() => {
    setIsReady(true);
  }, []);

  // Hide splash screen when truly ready (fonts + auth + navigation)
  useEffect(() => {
    if (fontsLoaded && initialized && isReady) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, initialized, isReady]);

  // Handle route protection - pass callback for navigation completion
  useProtectedRoute(handleNavigationComplete);

  // Set up real-time subscriptions
  useFirebaseSubscriptions();

  if (!fontsLoaded || !initialized || !isReady) {
    return (
      <View style={styles.splashContainer}>
        <View style={styles.splashContent}>
          <Image
            source={require("../assets/adaptive-icon.png")}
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
        <View style={{ flex: 1, backgroundColor: Colors.surface.background }}>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: Colors.surface.background },
              headerTintColor: Colors.text.primary,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "default",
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
                headerShown: false,
                contentStyle: { backgroundColor: Colors.surface.background },
                animation: "fade_from_bottom",
                animationDuration: 250,
                gestureEnabled: true,
                gestureDirection: "vertical",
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
        </View>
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
