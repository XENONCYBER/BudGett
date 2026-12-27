import { Colors } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { approveExpiredShares } from "@/store/shared-transaction-store";
import { useTransactionStore } from "@/store/transaction-store";
import { useDeviceNotifications } from "@/store/use-device-notifications";
import { useUserStore } from "@/store/user-store";
import { DarkTheme, ThemeProvider } from "@react-navigation/native";
import { Stack, useRootNavigationState, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useState } from "react";
import { ActivityIndicator, AppState, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";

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

function useFirebaseSubscriptions(uid: string | undefined) {
  const segments: readonly string[] = useSegments();
  const [area, screen] = segments;
  const peopleTab = area === "(tabs)" && screen === "friends";
  const needsFriends = peopleTab || area === "person" || area === "settle" ||
    (area === "transaction" && screen === "create");
  const needsContacts = peopleTab || area === "person" ||
    (area === "transaction" && screen === "create");
  const needsPendingSettlements = area === "settle";
  const needsSettlements = needsPendingSettlements || (area === "(tabs)" && screen === "activity");
  const needsRequests = area === "(tabs)" && screen === "friends";

  useEffect(() => {
    if (!uid) return;
    const stopAccounts = useAccountStore.getState().subscribeToAccounts(uid);
    const stopTransactions = useTransactionStore.getState().subscribeToTransactions(uid);
    return () => {
      stopAccounts();
      stopTransactions();
    };
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    let running = false;
    const isActive = () => active && useAuthStore.getState().user?.uid === uid;
    const checkExpiry = async () => {
      if (!isActive() || running) return;
      running = true;
      try {
        await approveExpiredShares(uid, isActive);
      } catch (error) {
        console.warn("Could not approve expired shared transactions", error);
      } finally {
        running = false;
      }
    };
    const kickoff = setTimeout(() => void checkExpiry(), 2000);
    const foreground = AppState.addEventListener("change", (state) => {
      if (state === "active") void checkExpiry();
    });
    return () => {
      active = false;
      clearTimeout(kickoff);
      foreground.remove();
    };
  }, [uid]);

  useEffect(() => {
    if (uid && needsFriends) return useFriendsStore.getState().subscribeToFriends(uid);
  }, [uid, needsFriends]);
  useEffect(() => {
    if (uid && needsContacts) return useContactsStore.getState().subscribeToContacts(uid);
  }, [uid, needsContacts]);
  useEffect(() => {
    if (uid && needsSettlements) return useTransactionStore.getState().subscribeToSettlements(uid, needsPendingSettlements);
  }, [uid, needsSettlements, needsPendingSettlements]);
  useEffect(() => {
    if (uid && needsRequests) return useFriendsStore.getState().subscribeToRequests(uid);
  }, [uid, needsRequests]);
}

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const router = useRouter();
  const navigationKey = useRootNavigationState()?.key;
  const segments: readonly string[] = useSegments();
  const [area, screen] = segments;
  const reduceMotion = useReducedMotion();
  const initialized = useAuthStore((s) => s.initialized);
  const uid = useAuthStore((s) => s.user?.uid);
  const profileUid = useUserStore((s) => s.profile?.uid);
  const [profileCheck, setProfileCheck] = useState<{ uid: string; status: "missing" | "error" }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(Colors.surface.background).catch(() => {});
    return useAuthStore.getState().initializeAuth();
  }, []);

  useEffect(() => {
    if (!uid) {
      setProfileCheck(undefined);
      return;
    }
    if (profileUid === uid) return;
    let active = true;
    useUserStore.getState().fetchProfile(uid).then((profile) => {
      if (active && !profile) setProfileCheck({ uid, status: "missing" });
    }).catch(() => {
      if (active) setProfileCheck({ uid, status: "error" });
    });
    return () => { active = false; };
  }, [uid, profileUid, attempt]);

  const inAuth = area === "(auth)";
  const inSetup = inAuth && screen === "profile-setup";
  const hasProfile = !!uid && profileUid === uid;
  const checkedStatus = profileCheck?.uid === uid ? profileCheck?.status : undefined;
  const needsSetup = !!uid && !hasProfile && checkedStatus === "missing";
  const profileError = !!uid && !hasProfile && checkedStatus === "error";
  const redirect = !initialized ? null
    : !uid && (!inAuth || inSetup) ? "/(auth)/welcome"
    : hasProfile && inAuth ? "/(tabs)"
    : needsSetup && !inSetup ? "/(auth)/profile-setup"
    : null;

  useEffect(() => {
    if (navigationKey && redirect) router.replace(redirect);
  }, [navigationKey, redirect, router]);

  const ready = !!navigationKey && initialized && !redirect && (!uid || hasProfile || needsSetup);
  useEffect(() => {
    if (ready || profileError) void SplashScreen.hideAsync().catch(() => {});
  }, [ready, profileError]);

  useFirebaseSubscriptions(hasProfile ? uid : undefined);
  useDeviceNotifications(ready && hasProfile ? uid : undefined);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={BudgettDarkTheme}>
        <View style={{ flex: 1, backgroundColor: Colors.surface.background }}>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: Colors.surface.background },
              headerTintColor: Colors.text.primary,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: reduceMotion ? "none" : "default",
              fullScreenGestureEnabled: true,
              gestureDirection: "horizontal",
            }}
          >
            <Stack.Screen name="(auth)" options={{ headerShown: false }} />
            <Stack.Protected guard={!initialized || !!uid}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen
                name="notifications"
                options={{
                  headerShown: false,
                  contentStyle: { backgroundColor: Colors.surface.background },
                  animation: reduceMotion ? "none" : "slide_from_right",
                  animationDuration: 150,
                }}
              />
              <Stack.Screen
                name="transaction/create"
                options={{
                  headerShown: false,
                  contentStyle: { backgroundColor: Colors.surface.background },
                  animation: reduceMotion ? "none" : "fade_from_bottom",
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
                  animation: reduceMotion ? "none" : "slide_from_right",
                  animationDuration: 150,
                }}
              />
              <Stack.Screen
                name="settle/index"
                options={{
                  title: "Settlements",
                  headerShown: false,
                  contentStyle: { backgroundColor: Colors.surface.background },
                  animation: reduceMotion ? "none" : "slide_from_right",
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
                  animation: reduceMotion ? "none" : "slide_from_right",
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
                  animation: reduceMotion ? "none" : "slide_from_right",
                  animationDuration: 150,
                }}
              />
              <Stack.Screen
                name="settings/accounts"
                options={{
                  headerShown: false,
                  contentStyle: { backgroundColor: Colors.surface.background },
                  animation: reduceMotion ? "none" : "slide_from_right",
                  animationDuration: 150,
                }}
              />
              <Stack.Screen
                name="person/[id]"
                options={{
                  headerShown: false,
                  contentStyle: { backgroundColor: Colors.surface.background },
                  animation: reduceMotion ? "none" : "slide_from_right",
                  animationDuration: 150,
                }}
              />
              <Stack.Screen
                name="settings/profile"
                options={{
                  headerShown: false,
                  contentStyle: { backgroundColor: Colors.surface.background },
                  animation: reduceMotion ? "none" : "slide_from_right",
                  animationDuration: 150,
                }}
              />
              <Stack.Screen
                name="settings/defaults"
                options={{
                  headerShown: false,
                  contentStyle: { backgroundColor: Colors.surface.background },
                  animation: reduceMotion ? "none" : "slide_from_right",
                  animationDuration: 150,
                }}
              />
              <Stack.Screen
                name="settings/notifications"
                options={{
                  headerShown: false,
                  contentStyle: { backgroundColor: Colors.surface.background },
                  animation: reduceMotion ? "none" : "slide_from_right",
                  animationDuration: 150,
                }}
              />
              <Stack.Screen name="settings/backup" options={{ headerShown: false }} />
              <Stack.Screen name="settings/planner" options={{ headerShown: false }} />
              <Stack.Screen
                name="settings/categories"
                options={{
                  headerShown: false,
                  contentStyle: { backgroundColor: Colors.surface.background },
                  animation: reduceMotion ? "none" : "slide_from_right",
                  animationDuration: 150,
                }}
              />
              <Stack.Screen
                name="category/[key]"
                options={{
                  headerShown: false,
                  contentStyle: { backgroundColor: Colors.surface.background },
                  animation: reduceMotion ? "none" : "slide_from_right",
                  animationDuration: 150,
                }}
              />
              <Stack.Screen
                name="settings/quick-transactions"
                options={{
                  headerShown: false,
                  contentStyle: { backgroundColor: Colors.surface.background },
                  animation: reduceMotion ? "none" : "slide_from_right",
                  animationDuration: 150,
                }}
              />
            </Stack.Protected>
          </Stack>
          {!ready && (
            <View style={styles.loadingOverlay} accessibilityViewIsModal>
              {profileError ? (
                <>
                  <Text style={styles.loadingText}>Could not load your profile.</Text>
                  <TouchableOpacity onPress={() => {
                    setProfileCheck(undefined);
                    setAttempt((value) => value + 1);
                  }}>
                    <Text style={styles.action}>Try again</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => {
                    void useAuthStore.getState().signOut().catch(() => {});
                  }}>
                    <Text style={styles.action}>Sign out</Text>
                  </TouchableOpacity>
                </>
              ) : <ActivityIndicator color={Colors.income} />}
            </View>
          )}
        </View>
        <StatusBar style="light" />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.surface.background,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  loadingText: { color: Colors.text.primary },
  action: { color: Colors.primary.main, padding: 8 },
});
