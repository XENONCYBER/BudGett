import { db } from "@/config/firebase";
import { collection, doc, getDoc, runTransaction, writeBatch } from "firebase/firestore";
import type { SharedTransaction } from "./shared-transaction-store";
import { addFriendDelta, friendshipIdFor } from "./friend-ledger";
import { requireAmount, requireMoney, uniqueIds } from "./ledger-math";

type NewShared = Omit<SharedTransaction, "id" | "createdAt" | "expiresAt" | "status" | "autoApproved">;
type Change = { kind: "edit"; data: { title?: string; note?: string; participantAmount?: number } }
    | { kind: "delete" } | { kind: "settled"; settled: boolean };

export async function createSharedEntry(data: NewShared) {
    requireMoney(data.participantAmount);
    const friendshipId = await friendshipIdFor(data.creatorUid, data.participantUid);
    const ref = doc(collection(db, "sharedTransactions"));
    const now = new Date();
    const batch = writeBatch(db);
    batch.set(ref, {
        title: data.title, category: data.category,
        creatorUid: data.creatorUid, creatorName: data.creatorName,
        participantUid: data.participantUid, participantName: data.participantName,
        participantAmount: data.participantAmount,
        users: [data.creatorUid, data.participantUid],
        status: "pending", autoApproved: false,
        createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + 15 * 86400000).toISOString(),
        ...(data.note ? { note: data.note } : {}),
        ...(data.linkedTransactionId ? { linkedTransactionId: data.linkedTransactionId } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.creatorAmount !== undefined ? { creatorAmount: data.creatorAmount } : {}),
    });
    addFriendDelta(batch, friendshipId, data.creatorUid, data.participantUid, data.participantAmount);
    await batch.commit();
    return ref.id;
}

export async function changeSharedEntries(uid: string, ids: string[], change: Change) {
    const unique = uniqueIds(ids);
    if (!unique.length) return;
    if (unique.length > 150) throw new Error("Select at most 150 entries at a time");
    if (change.kind === "edit" && change.data.participantAmount !== undefined) {
        requireMoney(change.data.participantAmount);
    }
    const refs = unique.map(id => doc(db, "sharedTransactions", id));
    const initial = await Promise.all(refs.map(ref => getDoc(ref)));
    const friendIds = new Map<string, string>();
    for (const snap of initial) {
        if (!snap.exists()) throw new Error("Shared entry no longer exists");
        const data = snap.data();
        const other = data.creatorUid === uid ? data.participantUid :
            data.participantUid === uid ? data.creatorUid : null;
        if (!other) throw new Error("Shared entry is unavailable");
        if (!friendIds.has(other)) friendIds.set(other, await friendshipIdFor(uid, other));
    }
    await runTransaction(db, async tx => {
        const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
        const deltas = new Map<string, number>();
        const changes: { index: number; updates?: Record<string, unknown> }[] = [];
        snapshots.forEach((snap, index) => {
            if (!snap.exists()) throw new Error("Shared entry no longer exists");
            const data = snap.data();
            const creator = data.creatorUid === uid;
            const other = creator ? data.participantUid : data.participantUid === uid ? data.creatorUid : null;
            if (!other || !friendIds.has(other)) throw new Error("Friendship changed; retry");
            if (change.kind !== "settled" && !creator) throw new Error("Only the creator can change this entry");
            if (data.linkedTransactionId && (change.kind === "delete" ||
                (change.kind === "edit" && change.data.participantAmount !== undefined &&
                    change.data.participantAmount !== data.participantAmount))) {
                throw new Error("Linked shares cannot be changed separately; remove and recreate the original transaction");
            }
            if (change.kind === "settled" && !!data.settled === change.settled) return;
            const old = requireAmount(data.participantAmount) * (creator ? 1 : -1);
            let delta = 0;
            let updates: Record<string, unknown> | undefined;
            if (change.kind === "delete") {
                delta = data.settled ? 0 : -old;
            } else if (change.kind === "settled") {
                delta = change.settled ? -old : old;
                updates = { settled: change.settled };
            } else {
                updates = {};
                for (const [key, value] of Object.entries(change.data)) {
                    if (value !== undefined) updates[key] = value;
                }
                if (!data.settled && change.data.participantAmount !== undefined) {
                    delta = change.data.participantAmount - old;
                }
            }
            if (delta) deltas.set(other, (deltas.get(other) ?? 0) + delta);
            changes.push({ index, updates });
        });
        for (const { index, updates } of changes) {
            if (updates) tx.update(refs[index], updates);
            else tx.delete(refs[index]);
        }
        for (const [other, delta] of deltas) {
            addFriendDelta(tx, friendIds.get(other)!, uid, other, delta);
        }
    });
}
