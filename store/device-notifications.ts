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
export type DevicePermission = "granted" | "can-request" | "blocked" | "unavailable";
let nativeModule: Promise<typeof import("expo-notifications")> | undefined;

export async function notificationsApi() {
    if (!deviceNotificationsAvailable) throw new Error("Device notifications are available in the mobile app.");
    nativeModule ??= import("expo-notifications").then(Notifications => {
        Notifications.setNotificationHandler({
            handleNotification: async notification => {
                const { notificationsEnabled, notificationPreferences } = useSettingsStore.getState();
                const { kind, recipientUid } = notification.request.content.data ?? {};
                const uid = auth.currentUser?.uid;
                const permitted = notificationsEnabled && !!uid && (!recipientUid || recipientUid === uid) &&
                    (typeof kind !== "string" || notificationPreferences[kind as NotificationKind] !== false);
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
    return await getDevicePermissionState() === "granted";
}

export async function getDevicePermissionState(): Promise<DevicePermission> {
    if (!deviceNotificationsAvailable) return "unavailable";
    const api = await notificationsApi();
    const permission = await api.getPermissionsAsync();
    if (permission.granted || permission.ios?.status === api.IosAuthorizationStatus.PROVISIONAL) return "granted";
    return permission.canAskAgain ? "can-request" : "blocked";
}

export async function requestDevicePermission() {
    const api = await prepareNotificationChannels();
    if (await getDevicePermissionState() === "can-request") await api.requestPermissionsAsync();
    return getDevicePermissionState();
}

export async function showDeviceNotification(kind: NotificationKind, title: string, body: string, screen: string) {
    const uid = auth.currentUser?.uid;
    const state = useSettingsStore.getState();
    if (!uid || !state.notificationsEnabled || !state.notificationPreferences[kind] || !(await getDevicePermission())) return;
    const api = await prepareNotificationChannels();
    const settings = useSettingsStore.getState();
    if (auth.currentUser?.uid !== uid || !settings.notificationsEnabled || !settings.notificationPreferences[kind]) return;
    await api.scheduleNotificationAsync({
        content: { title, body, data: { screen, kind, recipientUid: uid } },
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
            const add = (key: string, day: string, lead: number, card: boolean) => {
                let date: Date;
                try { date = dateForDay(day); }
                catch { return; } // A malformed older record shouldn't block other reminders.
                date.setDate(date.getDate() - lead);
                date.setHours(9, 0, 0, 0);
                if (date.getTime() > now && date.getTime() - now < 90 * 86400000) {
                    plans.set(key, { date, card });
                }
            };
            for (const item of entries) {
                add(`${reminderPrefix}${uid}-${item.id}-${item.nextDue}`, item.nextDue, 0, false);
            }
            for (const statement of statements) {
                if (!(remainingStatement(statement) > 0)) continue;
                for (const lead of [3, 0]) {
                    add(`${cardPrefix}${uid}-${statement.id}-${statement.dueOn}-${lead}`, statement.dueOn, lead, true);
                }
            }
        }
        const scheduled = new Map([...plans].sort((a, b) => a[1].date.getTime() - b[1].date.getTime()).slice(0, 48));
        const existing = (await api.getAllScheduledNotificationsAsync()).filter(item => (item.identifier.startsWith(reminderPrefix) || item.identifier.startsWith(cardPrefix)));
        await Promise.all(existing.map(item => {
            const plan = scheduled.get(item.identifier);
            const data = item.content.data;
            if (plan && data?.scheduledAt === plan.date.getTime() && data?.recipientUid === uid) {
                scheduled.delete(item.identifier);
                return;
            }
            return api.cancelScheduledNotificationAsync(item.identifier);
        }));
        const next = [...scheduled];
        if (next.length) await prepareNotificationChannels();
        for (const [identifier, { date, card }] of next) {
            const current = useSettingsStore.getState();
            if (auth.currentUser?.uid !== uid || !current.notificationsEnabled || !current.notificationPreferences.reminder) break;
            const data = { screen: card ? "cards" : "planner", kind: "reminder", recipientUid: uid, scheduledAt: date.getTime() };
            await api.scheduleNotificationAsync({
                identifier,
                content: card
                    ? { title: "Credit card payment due soon", body: "Open Budgett to review your statement.", data }
                    : { title: "Recurring entry due", body: "Open Budgett to review your bills and income.", data },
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
