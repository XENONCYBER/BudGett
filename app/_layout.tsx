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
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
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
          <View style={styles.logoContainer}>
            <View style={styles.logoIcon}>
              <Text style={styles.logoEmoji}>💰</Text>
            </View>
          </View>
          <Text style={styles.splashTitle}>Budgett</Text>
          <Text style={styles.splashSubtitle}>Smart Money Management</Text>
        </View>
        <View style={styles.splashFooter}>
          <ActivityIndicator size="small" color={Colors.primary.main} />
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
            animation: "fade",
            animationDuration: 200,
          }}
        >
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="notifications"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "fade",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="transaction/create"
            options={{
              presentation: "fullScreenModal",
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "fade",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="transaction/[id]"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "fade",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="settle/index"
            options={{
              title: "Settlements",
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "fade",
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
              animation: "fade",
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
              animation: "fade",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="settings/accounts"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "fade",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="person/[id]"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "fade",
              animationDuration: 150,
            }}
          />
          <Stack.Screen
            name="settings/profile"
            options={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: "fade",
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
    backgroundColor: Colors.surface.background,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  splashContent: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
  },
  logoContainer: {
    marginBottom: 24,
  },
  logoIcon: {
    width: 100,
    height: 100,
    borderRadius: 28,
    backgroundColor: Colors.primary.main + "20",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: Colors.primary.main + "40",
  },
  logoEmoji: {
    fontSize: 48,
  },
  splashTitle: {
    fontSize: 36,
    fontWeight: "700",
    color: Colors.text.primary,
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  splashSubtitle: {
    fontSize: 16,
    color: Colors.text.muted,
    fontWeight: "500",
  },
  splashFooter: {
    paddingBottom: 60,
    alignItems: "center",
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: Colors.text.muted,
  },
});
