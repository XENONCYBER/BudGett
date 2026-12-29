import { GradientButton } from "@/components/ui/Button";
import { FinanceRow } from "@/components/ui/FinanceRow";
import { OptionSheet } from "@/components/ui/OptionSheet";
import { SettingsPage, useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { getDevicePermissionState, requestDevicePermission, remoteNotificationsAvailable, type DevicePermission } from "@/store/device-notifications";
import { useSettingsStore, type NotificationKind } from "@/store/settings-store";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { AppState, Linking, Switch, Text, View } from "react-native";

const options: [NotificationKind, string][] = [
    ["transaction", "Shared expenses"],
    ["settlement", "Payment requests and settlements"],
    ["friend_request", "Friend requests"],
    ["reminder", "Recurring bills and credit card due dates"],
];

export default function NotificationsScreen() {
    const styles = useSettingsPageStyles();
    const enabled = useSettingsStore(state => state.notificationsEnabled);
    const setEnabled = useSettingsStore(state => state.setNotificationsEnabled);
    const preferences = useSettingsStore(state => state.notificationPreferences);
    const setPreference = useSettingsStore(state => state.setNotificationPreference);
    const [permission, setPermission] = useState<DevicePermission>();
    const [busy, setBusy] = useState(false);
    const [explain, setExplain] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const check = () => { void getDevicePermissionState().then(setPermission).catch(() => {
            setError("Could not check device permissions. Reopen this screen to try again.");
        }); };
        check();
        const listener = AppState.addEventListener("change", state => { if (state === "active") check(); });
        return () => listener.remove();
    }, []);

    const openSettings = () => {
        setExplain(false);
        setError("");
        void Linking.openSettings().catch(() => setError("Open your phone’s Settings app and find Budgett under Notifications."));
    };

    const allow = async () => {
        setExplain(false);
        if (permission === "blocked") { setEnabled(true); openSettings(); return; }
        setBusy(true);
        setError("");
        try {
            const result = await requestDevicePermission();
            setPermission(result);
            setEnabled(result === "granted" || result === "blocked");
        } catch {
            setError("Could not request permission. Try again or open your phone’s notification settings.");
        } finally {
            setBusy(false);
        }
    };
    const stateLabel = permission === undefined ? "Checking device permission…"
        : permission === "unavailable" ? "Device alerts require the mobile app."
        : permission === "blocked" ? "Blocked in your phone’s settings."
        : permission === "can-request" ? "Device permission is needed."
        : enabled ? "Alerts enabled on this device." : "Alerts are off in Budgett.";

    return (
        <SettingsPage title="Device notifications">
            <FinanceRow title="In-app inbox" detail="Read shared activity and requests inside Budgett"
                icon="inbox-outline" onPress={() => router.push("/notifications")} />
            <View style={styles.card}>
                <View style={styles.row}>
                    <Text style={[styles.label, { flex: 1 }]}>Device notifications</Text>
                    <Switch accessibilityLabel="Budgett device alert preferences" value={enabled}
                        disabled={busy || !permission || permission === "unavailable"}
                        onValueChange={next => {
                            if (!next) { setEnabled(false); setError(""); }
                            else if (permission === "granted") setEnabled(true);
                            else setExplain(true);
                        }} />
                </View>
                <Text accessibilityLiveRegion="polite" style={styles.detail}>{stateLabel}</Text>
                {permission === "blocked" && <GradientButton title="Open device settings" variant="secondary" onPress={openSettings} />}
                {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
            </View>
            {permission && permission !== "unavailable" && <View style={styles.card}>
                <Text accessibilityRole="header" style={styles.label}>Delivery on this build</Text>
                <Text style={styles.detail}>Scheduled bills and card reminders can appear with Budgett closed.</Text>
                <Text style={styles.detail}>{remoteNotificationsAvailable
                    ? "Shared activity can also arrive with Budgett closed after this device registers."
                    : "Shared activity alerts are available while Budgett is open."}</Text>
                {options.map(([kind, label]) => <View key={kind} style={styles.row}>
                    <Text style={[styles.detail, { flex: 1 }]}>{label}</Text>
                    <Switch accessibilityLabel={label} value={preferences[kind]} disabled={!enabled || busy}
                        onValueChange={value => setPreference(kind, value)} />
                </View>)}
            </View>}
            <OptionSheet visible={explain} title="Allow Budgett alerts" onClose={() => setExplain(false)}>
                <View style={styles.card}>
                    <Text style={styles.detail}>Turn on device alerts for due dates and shared activity. Your lock screen shows a general message. Open Budgett to see the details.</Text>
                    <Text style={styles.detail}>The in-app inbox stays available either way.</Text>
                    <GradientButton title={permission === "blocked" ? "Open device settings" : "Continue to device permission"} onPress={() => void allow()} />
                    <GradientButton title="Later" variant="secondary" onPress={() => setExplain(false)} />
                </View>
            </OptionSheet>
        </SettingsPage>
    );
}
