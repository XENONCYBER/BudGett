import { auth, db } from "@/config/firebase";
import { collection, limit, onSnapshot, orderBy, query, where, type Query, type DocumentData } from "firebase/firestore";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";
import {
    deviceNotificationsAvailable, notificationsApi, remoteNotificationsAvailable,
    scheduleFinanceReminders, showDeviceNotification, syncRemoteDevice,
} from "./device-notifications";
import { useFinanceRecords, type CardStatement } from "./finance-accounts";
import { usePlanner, type Recurrence } from "./planner";
import { useSettingsStore } from "./settings-store";

function routeForNotification(screen: unknown) {
    if (screen === "settlements") return "/settle";
    if (screen === "cards") return "/settings/accounts/overview?panel=cards";
    if (screen === "planner") return "/settings/planner";
    return null;
}

export function useDeviceNotifications(uid: string | undefined) {
    const router = useRouter();
    const enabled = useSettingsStore(state => state.notificationsEnabled);
    const preferences = useSettingsStore(state => state.notificationPreferences);
    const remindersUid = enabled && preferences.reminder && deviceNotificationsAvailable ? uid : undefined;
    const recurring = usePlanner<Recurrence>(remindersUid, "recurrences");
    const cards = useFinanceRecords<CardStatement>(remindersUid, "cardStatements");
    const statements = cards?.error ? undefined : cards?.items;
    const entries = recurring?.error ? undefined : recurring?.entries;

    useEffect(() => {
        if (!deviceNotificationsAvailable || !uid) return;
        let active = true;
        let remove: (() => void) | undefined;
        let lastHandled: string | undefined;
        const refresh = () => {
            if (!active || AppState.currentState !== "active") return;
            void syncRemoteDevice(uid).catch(() => {});
        };
        void notificationsApi().then(api => {
            if (!active) return;
            const open = (response: ReturnType<typeof api.getLastNotificationResponse>) => {
                if (!active || !response || auth.currentUser?.uid !== uid) return;
                const { request, date } = response.notification;
                if (request.identifier === lastHandled) return;
                lastHandled = request.identifier;
                api.clearLastNotificationResponse();
                const { screen, kind, recipientUid } = request.content.data ?? {};
                if (!enabled || (recipientUid && recipientUid !== uid)) return;
                // Expo SDK 54 serializes the Android date in milliseconds and iOS in seconds.
                const deliveredAt = date > 0 && date < 1e11 ? date * 1000 : date;
                if (deliveredAt && Date.now() - deliveredAt > 15 * 86400000) { router.push("/notifications"); return; }
                if (screen === "people") {
                    router.push({ pathname: "/(tabs)/friends", params: kind === "friend_request" ? { section: "requests" } : {} });
                } else {
                    router.push(routeForNotification(screen) ?? "/notifications");
                }
            };
            if (enabled) open(api.getLastNotificationResponse());
            else api.clearLastNotificationResponse();
            const tap = api.addNotificationResponseReceivedListener(open);
            const rotation = remoteNotificationsAvailable && enabled ? api.addPushTokenListener(token => {
                if (typeof token.data === "string") void syncRemoteDevice(uid, token.data).catch(() => {});
            }) : undefined;
            remove = () => { tap.remove(); rotation?.remove(); };
            refresh();
        }).catch(() => {});
        const subscription = AppState.addEventListener("change", refresh);
        return () => { active = false; subscription.remove(); remove?.(); };
    }, [uid, enabled, preferences, router]);

    useEffect(() => {
        if (!deviceNotificationsAvailable || !uid) return;
        const reconcile = () => {
            if (enabled && preferences.reminder && (!entries || !statements)) return;
            void scheduleFinanceReminders(uid, entries ?? [], statements ?? []).catch(() => {});
        };
        reconcile();
        const listener = AppState.addEventListener("change", state => { if (state === "active") reconcile(); });
        return () => listener.remove();
    }, [uid, enabled, preferences.reminder, entries, statements]);

    useEffect(() => {
        if (!deviceNotificationsAvailable || remoteNotificationsAvailable || !uid || !enabled) return;
        const friendRequest = query(collection(db, "friendRequests"), where("toUid", "==", uid));
        const shared = query(collection(db, "sharedTransactions"), where("users", "array-contains", uid),
            orderBy("createdAt", "desc"), limit(30));
        const settlements = query(collection(db, "settlements"), where("users", "array-contains", uid),
            orderBy("timestamp", "desc"), limit(30));
        // Do not replay historical notifications when the app signs in or reconnects.
        const listen = (source: Query, handle: (row: DocumentData, prior?: string) => void) => {
            let seen: Map<string, string> | undefined;
            return onSnapshot(source, { includeMetadataChanges: true }, snapshot => {
                if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
                const next = new Map<string, string>();
                for (const row of snapshot.docs) {
                    const data = row.data();
                    next.set(row.id, data.status);
                    const previous = seen?.get(row.id);
                    if (seen && previous !== data.status && AppState.currentState === "active" && auth.currentUser?.uid === uid) {
                        handle(data, previous);
                    }
                }
                seen = next;
            }, () => {});
        };
        const recent = (value: unknown) => typeof value === "string" && Date.now() - Date.parse(value) < 86400000;
        const stops = [
            ...(preferences.friend_request ? [listen(friendRequest, (row, old) => {
                if (!old && row.status === "pending" && recent(row.createdAt)) {
                    void showDeviceNotification("friend_request", "New friend request", "Open Budgett to review it.", "people").catch(() => {});
                }
            })] : []),
            ...(preferences.transaction ? [listen(shared, (row, old) => {
                if (!old && row.status === "pending" && row.participantUid === uid && recent(row.createdAt)) {
                    void showDeviceNotification("transaction", "New shared expense", "Open Budgett to see your share.", "people").catch(() => {});
                }
            })] : []),
            ...(preferences.settlement ? [listen(settlements, (row, old) => {
                if (!old && recent(row.timestamp) &&
                    ((row.status === "pending" && row.receiverId === uid) || (row.status === "requested" && row.payerId === uid))) {
                    void showDeviceNotification("settlement", "New settlement activity", "Open Budgett to review it.", "settlements").catch(() => {});
                } else if (old === "pending" && row.payerId === uid && ["completed", "rejected"].includes(row.status)) {
                    void showDeviceNotification("settlement", "Settlement updated", "Open Budgett to see the result.", "settlements").catch(() => {});
                }
            })] : []),
        ];
        return () => stops.forEach(stop => stop());
    }, [uid, enabled, preferences]);
}
