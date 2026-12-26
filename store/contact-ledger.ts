import { db } from "@/config/firebase";
import {
    collection, doc, getDocs, increment, query, runTransaction, where, writeBatch,
} from "firebase/firestore";
import { contactContribution, requireAmount, requireMoney, uniqueIds } from "./ledger-math";

type EntryInput = {
    type: "gave" | "received";
    amount: number;
    description?: string;
    note?: string;
    linkedTransactionId?: string;
};
type Change =
    | { kind: "delete" }
    | { kind: "settled"; settled: boolean }
    | { kind: "edit"; data: Partial<Pick<EntryInput, "type" | "amount" | "description" | "note">> };

export async function createContactEntry(userId: string, contactId: string, data: EntryInput) {
    requireMoney(data.amount, true);
    const entry = doc(collection(db, "contactTransactions"));
    const batch = writeBatch(db);
    const now = new Date().toISOString();
    batch.set(entry, {
        userId, contactId, type: data.type, amount: data.amount,
        description: data.description ?? "", note: data.note ?? "",
        date: now, settled: false,
        ...(data.linkedTransactionId ? { linkedTransactionId: data.linkedTransactionId } : {}),
    });
    batch.update(doc(db, "contacts", contactId), {
        balance: increment(contactContribution(data)), updatedAt: now,
    });
    await batch.commit();
    return entry.id;
}

export async function changeContactEntries(userId: string, ids: string[], change: Change) {
    const unique = uniqueIds(ids);
    if (!unique.length) return;
    // One write per entry plus at most one balance update per contact.
    if (unique.length > 200) throw new Error("Select at most 200 entries at a time");
    if (change.kind === "edit" && change.data.amount !== undefined) requireMoney(change.data.amount, true);
    await runTransaction(db, async (tx) => {
        const refs = unique.map(id => doc(db, "contactTransactions", id));
        const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
        const deltas = new Map<string, number>();
        const changes: { index: number; data?: Record<string, unknown> }[] = [];
        snapshots.forEach((snap, index) => {
            if (!snap.exists()) throw new Error("Contact entry no longer exists");
            const old = snap.data();
            if (old.userId !== userId) throw new Error("Contact entry is unavailable");
            if (old.linkedTransactionId && (change.kind === "delete" ||
                (change.kind === "edit" && ((change.data.amount !== undefined && change.data.amount !== old.amount) ||
                    (change.data.type !== undefined && change.data.type !== old.type))))) {
                throw new Error("Linked shares cannot be changed separately; remove and recreate the original transaction");
            }
            if (change.kind === "settled" && !!old.settled === change.settled) return;
            const updates: Record<string, unknown> = {};
            if (change.kind === "settled") updates.settled = change.settled;
            if (change.kind === "edit") {
                for (const [key, value] of Object.entries(change.data)) {
                    if (value !== undefined) updates[key] = value;
                }
            }
            const next = { ...old, ...updates };
            const delta = (change.kind === "delete" ? 0 : contactContribution(next as any)) - contactContribution(old as any);
            if (delta) deltas.set(old.contactId, (deltas.get(old.contactId) ?? 0) + delta);
            changes.push({ index, data: change.kind === "delete" ? undefined : updates });
        });
        const now = new Date().toISOString();
        for (const { index, data } of changes) {
            if (data) tx.update(refs[index], data);
            else tx.delete(refs[index]);
        }
        for (const [contactId, delta] of deltas) {
            if (delta) tx.update(doc(db, "contacts", contactId), { balance: increment(delta), updatedAt: now });
        }
    });
}

export async function linkedContactEntryIds(userId: string, linkedTransactionId: string) {
    const result = await getDocs(query(collection(db, "contactTransactions"),
        where("userId", "==", userId), where("linkedTransactionId", "==", linkedTransactionId)));
    return result.docs.map(d => d.id);
}

export async function settleContact(userId: string, contactId: string, amount?: number) {
    const entry = doc(collection(db, "contactTransactions"));
    await runTransaction(db, async tx => {
        const ref = doc(db, "contacts", contactId);
        const snapshot = await tx.get(ref);
        if (!snapshot.exists() || snapshot.data().userId !== userId) throw new Error("Contact not found");
        const balance = requireAmount(snapshot.data().balance ?? 0);
        const value = requireMoney(amount ?? Math.abs(balance), true);
        if (value > Math.abs(balance)) throw new Error("Amount exceeds the outstanding balance");
        const now = new Date().toISOString();
        tx.set(entry, {
            userId, contactId, type: balance > 0 ? "received" : "gave",
            amount: value, description: "Settlement", date: now, settled: true,
        });
        tx.update(ref, { balance: increment(balance > 0 ? -value : value), updatedAt: now });
    });
}

export async function deleteContactWithHistory(userId: string, contactId: string) {
    const entries = await getDocs(query(collection(db, "contactTransactions"),
        where("userId", "==", userId), where("contactId", "==", contactId)));
    if (entries.size > 200) throw new Error("Contact has too many entries to delete at once");
    await runTransaction(db, async tx => {
        const ref = doc(db, "contacts", contactId);
        const [contact, ...history] = await Promise.all([
            tx.get(ref), ...entries.docs.map(entry => tx.get(entry.ref)),
        ]);
        if (!contact.exists()) return;
        if (contact.data().userId !== userId) throw new Error("Contact unavailable");
        if ((contact.data().balance ?? 0) !== 0) throw new Error("Settle the contact balance before deleting");
        if (history.some(entry => entry.exists() && entry.data().linkedTransactionId)) {
            throw new Error("This contact has entries linked to a personal transaction");
        }
        for (const entry of entries.docs) tx.delete(entry.ref);
        tx.delete(ref);
    });
}
