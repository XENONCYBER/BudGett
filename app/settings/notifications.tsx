import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { SettingsPage, settingsPageStyles as styles } from "@/components/ui/SettingsPage";
import { getDevicePermission, requestDevicePermission, remoteNotificationsAvailable, deviceNotificationsAvailable } from "@/store/device-notifications";
import { useSettingsStore, type NotificationKind } from "@/store/settings-store";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, AppState, Linking, Switch, Text, View } from "react-native";

const options: [NotificationKind, string][] = [
    ["transaction", "Shared expenses"],
    ["settlement", "Payment requests and settlements"],
    ["friend_request", "Friend requests"],
    ["reminder", "Recurring bills and credit card due dates"],
];

export default function NotificationsScreen() {
    const enabled = useSettingsStore(state => state.notificationsEnabled);
    const setEnabled = useSettingsStore(state => state.setNotificationsEnabled);
    const preferences = useSettingsStore(state => state.notificationPreferences);
    const setPreference = useSettingsStore(state => state.setNotificationPreference);
    const [granted, setGranted] = useState<boolean>();
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const check = () => { void getDevicePermission().then(setGranted).catch(() => setGranted(false)); };
        check();
        const listener = AppState.addEventListener("change", state => { if (state === "active") check(); });
        return () => listener.remove();
    }, []);

    const enable = async (next: boolean) => {
        if (!next) { setEnabled(false); return; }
        setBusy(true);
        try {
            const allowed = await requestDevicePermission();
            setGranted(allowed);
            setEnabled(allowed);
            if (!allowed) Alert.alert("Notifications are blocked", "Allow Budgett notifications in your phone settings.");
        } catch (error) {
            Alert.alert("Could not enable notifications", error instanceof Error ? error.message : "Please try again.");
        } finally {
            setBusy(false);
        }
    };

    return (
        <SettingsPage title="Device notifications">
            <FinanceRow title="In-app inbox" detail="Read shared activity and requests inside Budgett"
                icon="inbox-outline" onPress={() => router.push("/notifications")} />
            <View style={styles.card}>
                <View style={styles.row}>
                    <Text style={[styles.label, { flex: 1 }]}>Device notifications</Text>
                    <Switch accessibilityLabel="Device notifications" value={enabled && !!granted} disabled={busy || granted === undefined || !deviceNotificationsAvailable}
                        onValueChange={next => void enable(next)} />
                </View>
                <Text style={styles.detail}>{deviceNotificationsAvailable
                    ? (remoteNotificationsAvailable ? "Android can deliver shared activity when Budgett is closed."
                        : "Scheduled bills and card reminders can appear when Budgett is closed. Shared activity alerts appear while Budgett is open.")
                    : "Device notifications are available in the mobile app."}</Text>
                {deviceNotificationsAvailable && granted === undefined && <Text style={styles.detail}>Checking device permission…</Text>}
                {deviceNotificationsAvailable && granted === false && <GradientButton title="Open device settings" variant="secondary"
                    onPress={() => void Linking.openSettings()} />}
            </View>
            <View style={styles.card}>
                {options.map(([kind, label]) => <View key={kind} style={styles.row}>
                    <Text style={[styles.detail, { flex: 1 }]}>{label}</Text>
                    <Switch accessibilityLabel={label} value={preferences[kind]} disabled={!enabled || !granted}
                        onValueChange={value => setPreference(kind, value)} />
                </View>)}
            </View>
        </SettingsPage>
    );
}
