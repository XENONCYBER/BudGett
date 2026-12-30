import { BudgettThemeProvider, createThemedStyles, useBudgettTheme } from "@/components/ui/BudgettTheme";
import { Motion } from "@/constants/theme";
import { useAccountStore } from "@/store/account-store";
import { useAuthStore } from "@/store/auth-store";
import { useContactsStore } from "@/store/contacts-store";
import { useFriendsStore } from "@/store/friends-store";
import { clearReportHistory } from "@/store/report-history-cache";
import { approveExpiredShares } from "@/store/shared-transaction-store";
import { useTransactionStore } from "@/store/transaction-store";
import { useDeviceNotifications } from "@/store/use-device-notifications";
import { useUserStore } from "@/store/user-store";
import { Stack, useRootNavigationState, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, AppState, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";

export const unstable_settings = {
  anchor: "(tabs)",
};

function useFirebaseSubscriptions(uid: string | undefined) {
  const segments: readonly string[] = useSegments();
  const [area, screen] = segments;
  const peopleTab = area === "(tabs)" && screen === "friends";
  const personScreen = area === "(tabs)" && screen === "person";
  const settlementScreen = area === "(tabs)" && screen === "settle";
  const creating = area === "transaction" && screen === "create";
  const needsFriends = peopleTab || personScreen || settlementScreen || creating;
  const needsContacts = peopleTab || personScreen || creating;
  const needsPendingSettlements = settlementScreen;
  const needsSettlements = needsPendingSettlements || (area === "(tabs)" && screen === "activity");
  const needsRequests = peopleTab;
  const viewingReports = area === "(tabs)" && (screen === "stats" || screen === "category");
  const needsRecentTransactions = (area === "(tabs)" && ["activity", "stats", "category"].includes(screen)) ||
    (area === "transaction" && screen === "[id]");

  useEffect(() => {
    if (uid && viewingReports) return clearReportHistory;
  }, [uid, viewingReports]);

  useEffect(() => {
    if (uid) return useAccountStore.getState().subscribeToAccounts(uid);
  }, [uid]);

  useEffect(() => {
    if (uid && needsRecentTransactions) return useTransactionStore.getState().subscribeToTransactions(uid);
  }, [uid, needsRecentTransactions]);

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
  return (
    <SafeAreaProvider>
      <BudgettThemeProvider>
        <RootNavigator />
      </BudgettThemeProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { colors: Colors, scheme } = useBudgettTheme();
  const styles = useStyles();
  const router = useRouter();
  const navigationKey = useRootNavigationState()?.key;
  const segments: readonly string[] = useSegments();
  const [area, screen] = segments;
  const reduceMotion = useReducedMotion();
  const initialized = useAuthStore((s) => s.initialized);
  const uid = useAuthStore((s) => s.user?.uid);
  const profileUid = useUserStore((s) => s.profile?.uid);
  const [profileCheck, setProfileCheck] = useState<{ uid: string; status: "missing" | "error" }>();
  const [checkedUid, setCheckedUid] = useState(uid);
  const [attempt, setAttempt] = useState(0);

  if (checkedUid !== uid) {
    setCheckedUid(uid);
    setProfileCheck(undefined);
  }

  useEffect(() => {
    return useAuthStore.getState().initializeAuth();
  }, []);

  useEffect(() => {
    if (!uid || profileUid === uid) return;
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
    <>
        <View style={{ flex: 1, backgroundColor: Colors.surface.background }}>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: Colors.surface.background },
              headerTintColor: Colors.text.primary,
              contentStyle: { backgroundColor: Colors.surface.background },
              animation: reduceMotion ? "none" : "default",
              headerShown: false,
            }}
          >
            <Stack.Screen name="(auth)" options={{ headerShown: false }} />
            <Stack.Protected guard={!initialized || !!uid}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="transaction/create" options={{
                animation: reduceMotion ? "none" : "slide_from_bottom",
                animationDuration: Motion.addTransitionDuration,
                gestureDirection: "vertical",
              }} />
              <Stack.Screen name="transaction/[id]" />
              <Stack.Screen name="settings" />
              <Stack.Screen name="settings/accounts" />
              <Stack.Screen name="settings/profile" />
              <Stack.Screen name="settings/defaults" />
              <Stack.Screen name="settings/notifications" />
              <Stack.Screen name="settings/appearance" />
              <Stack.Screen name="settings/backup" />
              <Stack.Screen name="settings/planner" />
              <Stack.Screen name="settings/categories" />
              <Stack.Screen name="settings/quick-transactions" />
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
        <StatusBar style={scheme === "light" ? "dark" : "light"} />
    </>
  );
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Colors.surface.background,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  loadingText: { color: Colors.text.primary },
  action: { color: Colors.primary.main, padding: 8 },
}));
