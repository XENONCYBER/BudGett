import { db } from "@/config/firebase";
import {
    collection, doc, getDoc, getDocs, increment, query, runTransaction, where, writeBatch,
} from "firebase/firestore";
import { useNotificationStore } from "./notification-store";
import type { Transaction as PersonalTransaction } from "./transaction-store";
import { accountDeltas, contactContribution, requireAmount, requireMoney } from "./ledger-math";
import { addFriendDelta, friendshipIdFor } from "./friend-ledger";

export type SplitTargets = {
    friends: { uid: string; name: string; amount: number }[];
    contacts: { id: string; amount: number }[];
};
type NewPersonal = Omit<PersonalTransaction, "id" | "createdAt" | "updatedAt" | "version">;

export async function createPersonal(input: NewPersonal, splits?: SplitTargets) {
    requireMoney(input.amount);
    if (!input.amount) throw new Error("Amount must not be zero");
    const friends = splits?.friends ?? [];
    const contacts = splits?.contacts ?? [];
    const totalShares = [...friends, ...contacts].reduce((sum, p) => sum + requireMoney(p.amount), 0);
    if ([...friends, ...contacts].some(p => p.amount < 0) ||
        ((friends.length || contacts.length) && (input.amount >= 0 || totalShares > Math.abs(input.amount) + 0.000001))) {
        throw new Error("Split amounts must fit within the expense");
    }
    if (new Set(friends.map(f => f.uid)).size !== friends.length ||
        new Set(contacts.map(c => c.id)).size !== contacts.length) throw new Error("Duplicate split participant");
    if (friends.length + contacts.length > 150) throw new Error("Too many split participants");
    const friendshipIds = await Promise.all(friends.map(f => friendshipIdFor(input.createdBy, f.uid)));
    const ref = doc(collection(db, "transactions"));
    const now = new Date().toISOString();
    const batch = writeBatch(db);
    batch.set(ref, {
        ...input, date: input.date.toISOString(), version: 1,
        users: [...new Set([input.createdBy, ...input.participants.map(p => p.uid).filter(Boolean)])],
        createdAt: now, updatedAt: now,
    });
    batch.update(doc(db, "accounts", input.accountId), { balance: increment(input.amount) });
    friends.forEach((friend, i) => {
        const shared = doc(collection(db, "sharedTransactions"));
        batch.set(shared, {
            title: input.title, category: input.category,
            ...(input.note ? { note: input.note } : {}),
            creatorUid: input.createdBy, creatorName: input.createdByName,
            participantUid: friend.uid, participantName: friend.name, participantAmount: friend.amount,
            amount: Math.abs(input.amount), creatorAmount: Math.max(0, Math.abs(input.amount) - totalShares),
            linkedTransactionId: ref.id, users: [input.createdBy, friend.uid],
            status: "pending", autoApproved: false, createdAt: now,
            expiresAt: new Date(Date.now() + 15 * 86400000).toISOString(),
        });
        addFriendDelta(batch, friendshipIds[i], input.createdBy, friend.uid, friend.amount);
    });
    contacts.forEach(contact => {
        batch.set(doc(collection(db, "contactTransactions")), {
            userId: input.createdBy, contactId: contact.id, type: "gave", amount: contact.amount,
            description: input.title, note: input.note ?? "", date: now,
            settled: false, linkedTransactionId: ref.id,
        });
        batch.update(doc(db, "contacts", contact.id), {
            balance: increment(contact.amount), updatedAt: now,
        });
    });
    await batch.commit();
    for (const friend of friends) {
        useNotificationStore.getState().addNotification({
            type: "transaction", title: "Split Created",
            message: `You split "${input.title}" with ${friend.name}`,
            data: { linkedTransactionId: ref.id, amount: friend.amount },
            relatedTransactionId: ref.id, fromUid: input.createdBy,
        });
    }
    return ref.id;
}

export async function editPersonal(id: string, updates: Partial<PersonalTransaction>) {
    const ref = doc(db, "transactions", id);
    const initial = await getDoc(ref);
    if (!initial.exists()) throw new Error("Transaction no longer exists");
    const creator = initial.data().createdBy as string;
    const syncLinks = (initial.data().participants?.length ?? 0) > 0 &&
        (updates.title !== undefined || updates.note !== undefined || updates.category !== undefined);
    const links = syncLinks ? await Promise.all([
        getDocs(query(collection(db, "contactTransactions"), where("userId", "==", creator), where("linkedTransactionId", "==", id))),
        getDocs(query(collection(db, "sharedTransactions"), where("creatorUid", "==", creator), where("linkedTransactionId", "==", id))),
    ]) : [];
    const linkedRefs = links.flatMap(result => result.docs.map(d => d.ref));
    if (linkedRefs.length > 150) throw new Error("Too many linked entries to update at once");
    await runTransaction(db, async tx => {
        const [snap, ...linked] = await Promise.all([tx.get(ref), ...linkedRefs.map(link => tx.get(link))]);
        if (!snap.exists()) throw new Error("Transaction no longer exists");
        const old = snap.data();
        const after = {
            accountId: updates.accountId ?? old.accountId,
            amount: updates.amount ?? old.amount,
        };
        if (!after.accountId) throw new Error("Transaction account is missing");
        if (updates.amount !== undefined && updates.amount !== old.amount) requireMoney(after.amount);
        else requireAmount(after.amount);
        if ((old.participants?.length ?? 0) > 0 &&
            (after.amount !== old.amount || after.accountId !== old.accountId)) {
            throw new Error("Split transaction amounts and accounts cannot be changed here");
        }
        const allowed: Record<string, unknown> = {};
        for (const key of ["title", "amount", "category", "note", "type", "accountId"] as const) {
            if (updates[key] !== undefined) allowed[key] = updates[key];
        }
        if (updates.date) allowed.date = updates.date.toISOString();
        tx.update(ref, { ...allowed, updatedAt: new Date().toISOString(), version: (old.version ?? 0) + 1 });
        linked.forEach((entry, index) => {
            if (!entry.exists()) return;
            const metadata: Record<string, unknown> = {};
            if (updates.title !== undefined) metadata[entry.ref.parent.id === "contactTransactions" ? "description" : "title"] = updates.title;
            if (updates.note !== undefined) metadata.note = updates.note ?? "";
            if (updates.category !== undefined && entry.ref.parent.id === "sharedTransactions") metadata.category = updates.category;
            if (Object.keys(metadata).length) tx.update(linkedRefs[index], metadata);
        });
        for (const [accountId, delta] of accountDeltas(
            { accountId: old.accountId, amount: old.amount }, after,
        )) tx.update(doc(db, "accounts", accountId), { balance: increment(delta) });
    });
}

export async function deletePersonal(uid: string, id: string) {
    // Discover linked records before the transaction. Linked records are then read
    // again inside it so balance changes use their current values.
    const [contacts, shared] = await Promise.all([
        getDocs(query(collection(db, "contactTransactions"), where("userId", "==", uid), where("linkedTransactionId", "==", id))),
        getDocs(query(collection(db, "sharedTransactions"), where("creatorUid", "==", uid), where("linkedTransactionId", "==", id))),
    ]);
    if (contacts.size + shared.size > 150) throw new Error("Too many linked entries to delete at once");
    const friendIds = new Map<string, string>();
    for (const s of shared.docs) {
        const other = s.data().participantUid;
        if (!friendIds.has(other)) friendIds.set(other, await friendshipIdFor(uid, other));
    }
    await runTransaction(db, async tx => {
        const mainRef = doc(db, "transactions", id);
        const refs = [...contacts.docs.map(d => d.ref), ...shared.docs.map(d => d.ref)];
        const [main, ...linked] = await Promise.all([tx.get(mainRef), ...refs.map(ref => tx.get(ref))]);
        if (!main.exists() || main.data().createdBy !== uid) throw new Error("Transaction no longer exists");
        const old = main.data();
        if (!old.accountId) throw new Error("Transaction account is missing");
        const now = new Date().toISOString();
        linked.forEach((snap, i) => {
            if (!snap.exists()) return;
            const data = snap.data();
            if (data.settled) throw new Error("Restore settled linked entries before deleting this transaction");
            if (i < contacts.size) {
                tx.update(doc(db, "contacts", data.contactId), {
                    balance: increment(-contactContribution(data as any)), updatedAt: now,
                });
            } else {
                const friendId = friendIds.get(data.participantUid);
                if (!friendId) throw new Error("Linked friendship is unavailable");
                addFriendDelta(tx, friendId, uid, data.participantUid, -requireAmount(data.participantAmount));
            }
            tx.delete(refs[i]);
        });
        tx.update(doc(db, "accounts", old.accountId), { balance: increment(-requireAmount(old.amount)) });
        tx.delete(mainRef);
    });
}
