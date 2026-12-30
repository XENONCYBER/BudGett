import { db } from "@/config/firebase";
import {
    collection, doc, getDoc, getDocs, increment, query, runTransaction, where,
} from "firebase/firestore";
import { walletCurrency } from "./currency";
import { canLinkMethod, financeCollection } from "./finance-accounts";
import { useSettingsStore } from "./settings-store";
import type { Transaction as PersonalTransaction } from "./transaction-store";
import { accountDeltas, contactContribution, remainingSplitAmount, requireAmount, requireMoney } from "./ledger-math";
import { addFriendDelta, friendshipIdFor } from "./friend-ledger";

export type SplitTargets = {
    friends: { uid: string; name: string; amount: number }[];
    contacts: { id: string; amount: number }[];
};
type NewPersonal = Omit<PersonalTransaction, "id" | "createdAt" | "updatedAt" | "version">;

function linkedSharedEntries(uid: string, id: string) {
    return getDocs(query(collection(db, "sharedTransactions"), where("users", "array-contains", uid),
        where("creatorUid", "==", uid), where("linkedTransactionId", "==", id)));
}

export async function createPersonal(input: NewPersonal, splits?: SplitTargets, methodId?: string) {
    requireMoney(input.amount);
    if (!input.amount) throw new Error("Amount must not be zero");
    const friends = splits?.friends ?? [];
    const contacts = splits?.contacts ?? [];
    const payerShare = remainingSplitAmount(Math.abs(input.amount), [...friends, ...contacts].map(p => requireMoney(p.amount)));
    if ([...friends, ...contacts].some(p => p.amount < 0) ||
        ((friends.length || contacts.length) && (input.amount >= 0 || payerShare < 0))) {
        throw new Error("Split amounts must fit within the expense");
    }
    if (new Set(friends.map(f => f.uid)).size !== friends.length ||
        new Set(contacts.map(c => c.id)).size !== contacts.length) throw new Error("Duplicate split participant");
    if (friends.length + contacts.length > 150) throw new Error("Too many split participants");
    const friendshipIds = await Promise.all(friends.map(f => friendshipIdFor(input.createdBy, f.uid)));
    const ref = doc(collection(db, "transactions"));
    const now = new Date().toISOString();
    const fallback = useSettingsStore.getState().currency;
    const walletRef = doc(db, "accounts", input.accountId);
    await runTransaction(db, async batch => {
        const wallet = (await batch.get(walletRef)).data();
        if (!wallet || wallet.userId !== input.createdBy) throw new Error("Wallet unavailable.");
        if (wallet.type === "broker") throw new Error("Record investment account activity in the portfolio or as a transfer.");
        const currency = walletCurrency(wallet, fallback);
        if (input.currency && input.currency !== currency) throw new Error("The wallet currency changed. Review the amount before saving.");
        if ((friends.length || contacts.length) && currency !== fallback) {
            throw new Error("Shared expenses use your app’s default currency. Choose a wallet in that currency.");
        }
        const method = methodId
            ? (await batch.get(doc(financeCollection(input.createdBy, "paymentMethods"), methodId))).data() : undefined;
        if (methodId && (!method || input.type !== "expense" || !canLinkMethod(wallet) ||
            method.archived || method.walletId !== input.accountId)) {
            throw new Error("Choose a payment method linked to this wallet.");
        }
        batch.set(ref, {
            ...input, currency, date: input.date.toISOString(), version: 1,
            users: [...new Set([input.createdBy, ...input.participants.map(p => p.uid).filter(Boolean)])],
            createdAt: now, updatedAt: now,
        });
        batch.update(walletRef, { balance: increment(input.amount), currency });
        if (method) batch.set(doc(financeCollection(input.createdBy, "paymentTags"), ref.id), {
            walletId: input.accountId, kind: method.kind, label: method.label, lastFour: method.lastFour ?? "",
        });
        friends.forEach((friend, i) => {
            const shared = doc(collection(db, "sharedTransactions"));
            batch.set(shared, {
                title: input.title, category: input.category,
                ...(input.note ? { note: input.note } : {}),
                creatorUid: input.createdBy, creatorName: input.createdByName,
                participantUid: friend.uid, participantName: friend.name, participantAmount: friend.amount,
                amount: Math.abs(input.amount), creatorAmount: payerShare,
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
    });
    return ref.id;
}

export async function editPersonal(id: string, updates: Partial<PersonalTransaction>, expected?: Pick<PersonalTransaction, "amount" | "version">) {
    const ref = doc(db, "transactions", id);
    const initial = await getDoc(ref);
    if (!initial.exists()) throw new Error("Transaction no longer exists");
    const creator = initial.data().createdBy as string;
    const syncLinks = (initial.data().participants?.length ?? 0) > 0 &&
        (updates.title !== undefined || updates.note !== undefined || updates.category !== undefined || updates.amount !== undefined);
    const links = syncLinks ? await Promise.all([
        getDocs(query(collection(db, "contactTransactions"), where("userId", "==", creator), where("linkedTransactionId", "==", id))),
        linkedSharedEntries(creator, id),
    ]) : [];
    const linkedRefs = links.flatMap(result => result.docs.map(d => d.ref));
    if (linkedRefs.length > 150) throw new Error("Too many linked entries to update at once");
    const fallback = useSettingsStore.getState().currency;
    await runTransaction(db, async tx => {
        const [snap, ...linked] = await Promise.all([tx.get(ref), ...linkedRefs.map(link => tx.get(link))]);
        if (!snap.exists()) throw new Error("Transaction no longer exists");
        const old = snap.data();
        if (expected && (old.amount !== expected.amount || (old.version ?? 0) !== (expected.version ?? 0))) {
            throw new Error("This transaction changed while you were editing. Open the latest version and try again.");
        }
        const after = {
            accountId: updates.accountId ?? old.accountId,
            amount: updates.amount ?? old.amount,
        };
        if (!after.accountId) throw new Error("Transaction account is missing");
        if (updates.amount !== undefined && updates.amount !== old.amount) requireMoney(after.amount);
        else requireAmount(after.amount);
        const amountChanged = after.amount !== old.amount;
        const participants = (old.participants ?? []) as PersonalTransaction["participants"];
        const payerShare = amountChanged && participants.length
            ? remainingSplitAmount(Math.abs(after.amount), participants.map(person => requireAmount(person.amount)))
            : undefined;
        if (payerShare !== undefined && (after.amount >= 0 || payerShare < 0)) {
            throw new Error("The total must cover everyone’s existing shares.");
        }
        let currency = old.currency;
        if (after.accountId !== old.accountId) {
            const tagRef = doc(financeCollection(creator, "paymentTags"), id);
            const [source, target, tag] = await Promise.all([
                tx.get(doc(db, "accounts", old.accountId)),
                tx.get(doc(db, "accounts", after.accountId)),
                tx.get(tagRef),
            ]);
            if (source.data()?.userId !== creator || target.data()?.userId !== creator || target.data()?.type === "broker") {
                throw new Error("Wallet unavailable.");
            }
            currency = walletCurrency(old, walletCurrency(source.data(), fallback));
            if (walletCurrency(target.data(), fallback) !== currency) {
                throw new Error("Move transactions only between wallets in the same currency.");
            }
            if (tag.exists()) tx.delete(tagRef);
        }
        const allowed: Record<string, unknown> = currency ? { currency } : {};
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
            if (payerShare !== undefined && entry.ref.parent.id === "sharedTransactions") {
                metadata.amount = Math.abs(after.amount);
                metadata.creatorAmount = payerShare;
            }
            if (Object.keys(metadata).length) tx.update(linkedRefs[index], metadata);
        });
        for (const [accountId, delta] of accountDeltas(
            { accountId: old.accountId, amount: old.amount }, after,
        )) tx.update(doc(db, "accounts", accountId), { balance: increment(delta) });
    });
}

export async function deletePersonal(uid: string, id: string, expected?: Pick<PersonalTransaction, "amount" | "version">) {
    // Discover linked records before the transaction. Linked records are then read
    // again inside it so balance changes use their current values.
    const [contacts, shared] = await Promise.all([
        getDocs(query(collection(db, "contactTransactions"), where("userId", "==", uid), where("linkedTransactionId", "==", id))),
        linkedSharedEntries(uid, id),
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
        if (expected && (old.amount !== expected.amount || (old.version ?? 0) !== (expected.version ?? 0))) {
            throw new Error("This transaction changed. Review the latest amount before deleting it.");
        }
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
        tx.delete(doc(financeCollection(uid, "paymentTags"), id));
        tx.delete(mainRef);
    });
}
