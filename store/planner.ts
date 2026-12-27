import { auth, db } from "@/config/firebase";
import { collection, deleteDoc, doc, increment, onSnapshot, runTransaction, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { requireMoney } from "./ledger-math";
import { dateForDay, dayKey, nextOccurrence, type Frequency } from "./planner-dates";
import { walletCurrency, type CurrencyCode } from "./currency";
import { useSettingsStore } from "./settings-store";

export type Recurrence = {
    id: string;
    title: string;
    amount: number;
    type: "expense" | "income";
    walletId: string;
    category: string;
    frequency: Frequency;
    nextDue: string;
    anchorDay: number;
    currency?: CurrencyCode;
};

export type CategoryBudget = { category: string; amount: number; currency?: CurrencyCode };
type PlannerSection = "recurrences" | "categoryBudgets";

function plannerCollection(uid: string, section: PlannerSection) {
    return collection(db, "users", uid, section);
}

function assertUser(uid: string) {
    if (auth.currentUser?.uid !== uid) throw new Error("Sign in to continue.");
}

export function usePlanner<T extends object>(uid: string | undefined, section: PlannerSection) {
    const [result, setResult] = useState<{ uid: string; entries: (T & { id: string })[]; error?: string }>();
    useEffect(() => {
        if (!uid) return;
        return onSnapshot(plannerCollection(uid, section), snapshot => {
            setResult({ uid, entries: snapshot.docs.map(row => ({ ...row.data() as T, id: row.id })) });
        }, () => setResult({ uid, entries: [], error: "Could not load this list. Check your connection." }));
    }, [uid, section]);

    return result?.uid === uid ? result : undefined;
}

export async function saveRecurrence(uid: string, item: Omit<Recurrence, "id" | "anchorDay">, existing?: Recurrence) {
    assertUser(uid);
    const title = item.title.trim();
    if (!title || title.length > 100) throw new Error("Enter a title of up to 100 characters.");
    requireMoney(item.amount, true);
    const day = dateForDay(item.nextDue);
    if (!["weekly", "monthly", "yearly"].includes(item.frequency)) throw new Error("Choose a frequency.");
    const ref = existing ? doc(plannerCollection(uid, "recurrences"), existing.id) : doc(plannerCollection(uid, "recurrences"));
    const fallback = useSettingsStore.getState().currency;
    await runTransaction(db, async transaction => {
        const wallet = await transaction.get(doc(db, "accounts", item.walletId));
        if (!wallet.exists() || wallet.data().userId !== uid) throw new Error("Choose one of your wallets.");
        if (existing) {
            const current = await transaction.get(ref);
            if (!current.exists() || current.data().nextDue !== existing.nextDue) {
                throw new Error("This entry changed. Reopen it before editing.");
            }
        }
        const anchorDay = existing?.nextDue === item.nextDue ? existing.anchorDay : day.getDate();
        const currency = walletCurrency(wallet.data(), fallback);
        if (item.currency && item.currency !== currency) throw new Error("The selected wallet’s currency changed. Check the amount.");
        transaction.set(ref, { ...item, title, anchorDay, currency }, { merge: true });
    });
}

export async function changeRecurrenceWallet(uid: string, id: string, walletId: string) {
    assertUser(uid);
    const ref = doc(plannerCollection(uid, "recurrences"), id);
    const fallback = useSettingsStore.getState().currency;
    await runTransaction(db, async transaction => {
        const entry = (await transaction.get(ref)).data() as Recurrence | undefined;
        if (!entry) throw new Error("This entry no longer exists.");
        if (entry.walletId === walletId) return;
        const destination = (await transaction.get(doc(db, "accounts", walletId))).data();
        if (!destination || destination.userId !== uid) throw new Error("Choose one of your wallets.");
        const source = entry.currency ? undefined : (await transaction.get(doc(db, "accounts", entry.walletId))).data();
        const currency = walletCurrency(destination, fallback);
        if (walletCurrency(entry, walletCurrency(source, fallback)) !== currency) {
            throw new Error("Edit this recurring entry to set a new amount before changing currencies.");
        }
        transaction.update(ref, { walletId, currency });
    });
}

export async function advanceRecurrence(uid: string, id: string, due: string, post: boolean) {
    assertUser(uid);
    const rule = doc(plannerCollection(uid, "recurrences"), id);
    const fallback = useSettingsStore.getState().currency;
    await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(rule);
        if (!snapshot.exists()) throw new Error("This entry no longer exists.");
        const item = snapshot.data() as Omit<Recurrence, "id">;
        if (item.nextDue !== due) {
            if (item.nextDue > due) return;
            throw new Error("The due date changed.");
        }
        if (due > dayKey(new Date())) throw new Error("This entry is not due yet.");
        const following = nextOccurrence(due, item.frequency, item.anchorDay);
        if (post) {
            const wallet = doc(db, "accounts", item.walletId);
            const transactionRef = doc(db, "transactions", `repeat_${uid}_${id}_${due}`);
            const marker = doc(db, "users", uid, "recurrencePosts", `${id}-${due}`);
            const [account, posted] = await Promise.all([transaction.get(wallet), transaction.get(marker)]);
            if (!posted.exists()) {
                if (!account.exists() || account.data().userId !== uid) throw new Error("Select an available wallet first.");
                const currency = walletCurrency(account.data(), fallback);
                if (item.currency && currency !== item.currency) throw new Error("Edit this entry to confirm the wallet and amount.");
                const amount = requireMoney(item.amount, true) * (item.type === "income" ? 1 : -1);
                const now = new Date().toISOString();
                transaction.set(transactionRef, {
                    title: item.title, category: item.category, type: item.type, amount, accountId: item.walletId,
                    date: dateForDay(due).toISOString(), createdAt: now, updatedAt: now, createdBy: uid,
                    createdByName: auth.currentUser?.displayName ?? "", users: [uid], participants: [], version: 1,
                    recurrenceId: id, recurrenceDue: due, currency,
                });
                transaction.set(marker, { transactionId: transactionRef.id });
                transaction.update(wallet, { balance: increment(amount), currency });
            }
        }
        transaction.update(rule, { nextDue: following });
    });
}

export async function saveBudget(uid: string, item: CategoryBudget, latestId?: string) {
    assertUser(uid);
    requireMoney(item.amount, true);
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(item.category)) throw new Error("Choose a valid category.");
    const currency = walletCurrency(item, useSettingsStore.getState().currency);
    const id = latestId === item.category ? latestId : currency + "_" + item.category;
    await setDoc(doc(plannerCollection(uid, "categoryBudgets"), id), { ...item, currency }, { merge: true });
}

export async function removePlannerEntry(uid: string, section: PlannerSection, id: string) {
    assertUser(uid);
    await deleteDoc(doc(plannerCollection(uid, section), id));
}
