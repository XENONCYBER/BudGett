import { budgettBackendEnabled, budgettFunctions } from "@/config/backend";
import { auth } from "@/config/firebase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { httpsCallable } from "firebase/functions";
import { Platform } from "react-native";
import { remainingStatement, type CardStatement } from "./finance-accounts";
import { dateForDay } from "./planner-dates";
import type { Recurrence } from "./planner";
import { useSettingsStore, type NotificationKind } from "./settings-store";

export const deviceNotificationsAvailable = Platform.OS === "android" || Platform.OS === "ios";
export const remoteNotificationsAvailable = budgettBackendEnabled && Platform.OS === "android" &&
    Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

const channels = {
    transaction: "Shared expenses",
    settlement: "Settlements",
    friend_request: "Friend requests",
    reminder: "Bills and credit cards",
};
const registrationKey = "budgett-notification-device";
const reminderPrefix = "budgett-recurring-";
const cardPrefix = "budgett-card-due-";
let nativeModule: Promise<typeof import("expo-notifications")> | undefined;

export async function notificationsApi() {
    if (!deviceNotificationsAvailable) throw new Error("Device notifications are available in the mobile app.");
    nativeModule ??= import("expo-notifications").then(Notifications => {
        Notifications.setNotificationHandler({
            handleNotification: async notification => {
                const { notificationsEnabled, notificationPreferences } = useSettingsStore.getState();
                const kind = notification.request.content.data.kind as NotificationKind | undefined;
                const permitted = notificationsEnabled && !!auth.currentUser && (!kind || notificationPreferences[kind] !== false);
                return { shouldShowBanner: permitted, shouldShowList: permitted, shouldPlaySound: permitted, shouldSetBadge: false };
            },
        });
        return Notifications;
    });
    return nativeModule;
}

export async function prepareNotificationChannels() {
    const api = await notificationsApi();
    if (Platform.OS === "android") {
        await Promise.all(Object.entries(channels).map(([kind, name]) =>
            api.setNotificationChannelAsync("budgett-" + kind, { name, importance: api.AndroidImportance.DEFAULT })));
    }
    return api;
}

export async function getDevicePermission() {
    if (!deviceNotificationsAvailable) return false;
    return (await (await notificationsApi()).getPermissionsAsync()).granted;
}

export async function requestDevicePermission() {
    const api = await prepareNotificationChannels();
    const existing = await api.getPermissionsAsync();
    return existing.granted || (existing.canAskAgain && (await api.requestPermissionsAsync()).granted);
}

export async function showDeviceNotification(kind: NotificationKind, title: string, body: string, screen: string) {
    const state = useSettingsStore.getState();
    if (!auth.currentUser || !state.notificationsEnabled || !state.notificationPreferences[kind] || !(await getDevicePermission())) return;
    const api = await prepareNotificationChannels();
    await api.scheduleNotificationAsync({
        content: { title, body, data: { screen, kind } },
        trigger: Platform.OS === "android" ? { channelId: "budgett-" + kind } : null,
    });
}

let reminderWork = Promise.resolve();

export function scheduleFinanceReminders(uid: string | undefined, entries: Recurrence[], statements: CardStatement[] = []) {
    if (!deviceNotificationsAvailable) return Promise.resolve();
    const task = reminderWork.catch(() => {}).then(async () => {
        if (uid && auth.currentUser?.uid !== uid) return;
        const settings = useSettingsStore.getState();
        const api = await notificationsApi();
        const enabled = !!uid && settings.notificationsEnabled && settings.notificationPreferences.reminder && await getDevicePermission();
        const plans = new Map<string, { date: Date; card: boolean }>();
        if (enabled) {
            const now = Date.now();
            for (const item of entries) {
                const date = dateForDay(item.nextDue);
                date.setHours(9, 0, 0, 0);
                if (date.getTime() > now && date.getTime() - now < 90 * 86400000) {
                    plans.set(`${reminderPrefix}${uid}-${item.id}-${item.nextDue}`, { date, card: false });
                }
            }
            for (const statement of statements) {
                if (remainingStatement(statement) <= 0) continue;
                for (const lead of [3, 0]) {
                    const date = dateForDay(statement.dueOn);
                    date.setDate(date.getDate() - lead);
                    date.setHours(9, 0, 0, 0);
                    if (date.getTime() > now && date.getTime() - now < 90 * 86400000) {
                        plans.set(`${cardPrefix}${uid}-${statement.id}-${statement.dueOn}-${lead}`, { date, card: true });
                    }
                }
            }
        }
        const scheduled = new Map([...plans].sort((a, b) => a[1].date.getTime() - b[1].date.getTime()).slice(0, 48));
        const existing = (await api.getAllScheduledNotificationsAsync()).filter(item => (item.identifier.startsWith(reminderPrefix) || item.identifier.startsWith(cardPrefix)));
        await Promise.all(existing.filter(item => !scheduled.has(item.identifier)).map(item => api.cancelScheduledNotificationAsync(item.identifier)));
        for (const item of existing) scheduled.delete(item.identifier);
        const next = [...scheduled];
        if (next.length) await prepareNotificationChannels();
        for (const [identifier, { date, card }] of next) {
            if (auth.currentUser?.uid !== uid) break;
            await api.scheduleNotificationAsync({
                identifier,
                content: card
                    ? { title: "Credit card payment due soon", body: "Open Budgett to review your statement.", data: { screen: "cards", kind: "reminder" } }
                    : { title: "Recurring entry due", body: "Open Budgett to review your bills and income.", data: { screen: "planner", kind: "reminder" } },
                trigger: { type: api.SchedulableTriggerInputTypes.DATE, date, channelId: "budgett-reminder" },
            });
        }
    });
    reminderWork = task;
    return task;
}

let registrationWork = Promise.resolve();

function updateRemoteDevice(token: string, enabled: boolean) {
    const preferences = useSettingsStore.getState().notificationPreferences;
    return httpsCallable(budgettFunctions, "updateNotificationDevice")({ token, enabled, preferences });
}

export function syncRemoteDevice(uid: string, rotatedToken?: string) {
    if (!remoteNotificationsAvailable) return Promise.resolve();
    const task = registrationWork.catch(() => {}).then(async () => {
        if (auth.currentUser?.uid !== uid) return;
        const previous = await AsyncStorage.getItem(registrationKey);
        const saved: { uid: string; token: string } | null = previous ? JSON.parse(previous) : null;
        if (!useSettingsStore.getState().notificationsEnabled || !(await getDevicePermission())) {
            if (saved?.uid === uid) {
                await updateRemoteDevice(saved.token, false);
                await AsyncStorage.removeItem(registrationKey);
            }
            return;
        }
        const api = await prepareNotificationChannels();
        const token = rotatedToken ?? (await api.getDevicePushTokenAsync()).data;
        if (typeof token !== "string" || auth.currentUser?.uid !== uid) return;
        await updateRemoteDevice(token, true);
        if (saved?.uid === uid && saved.token !== token) await updateRemoteDevice(saved.token, false);
        await AsyncStorage.setItem(registrationKey, JSON.stringify({ uid, token }));
    });
    registrationWork = task;
    return task;
}

export async function detachDeviceNotifications(uid: string) {
    await scheduleFinanceReminders(undefined, []).catch(() => {});
    if (!remoteNotificationsAvailable) return;
    await registrationWork.catch(() => {});
    const previous = await AsyncStorage.getItem(registrationKey);
    const saved: { uid: string; token: string } | null = previous ? JSON.parse(previous) : null;
    if (saved?.uid !== uid) return;
    try {
        await updateRemoteDevice(saved.token, false);
    } finally {
        await AsyncStorage.removeItem(registrationKey);
    }
}
