import { PermissionsAndroid, Platform, Vibration } from "react-native";
import { useSettingsStore } from "./settings-store";

export async function playTransactionFeedback() {
    if (Platform.OS !== "android" || !useSettingsStore.getState().hapticEnabled) return;
    try {
        // Android treats VIBRATE as a normal permission, outside RN's dangerous-permission constants.
        const permission = "android.permission.VIBRATE" as Parameters<typeof PermissionsAndroid.check>[0];
        if (await PermissionsAndroid.check(permission) &&
            useSettingsStore.getState().hapticEnabled) Vibration.vibrate(12);
    } catch {
        // Vibration is supplemental. A successful save still shows confirmation.
    }
}
