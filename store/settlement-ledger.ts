import { db } from "@/config/firebase";
import { collection, doc, getDoc, increment, runTransaction } from "firebase/firestore";
import { addFriendDelta, friendshipIdFor } from "./friend-ledger";
import { requireAmount, requireMoney } from "./ledger-math";
import type { Settlement } from "./transaction-store";

export async function recordSettlement(uid: string, input: Omit<Settlement, "id">) {
    const amount = requireMoney(input.amount, true);
    const requested = input.status === "requested";
    if (!requested && input.status !== "pending") throw new Error("Invalid settlement status");
    if (input.payerId === input.receiverId ||
        (requested ? input.receiverId !== uid : input.payerId !== uid)) {
        throw new Error("Invalid settlement participants");
    }
    const other = requested ? input.payerId : input.receiverId;
    const friendshipId = await friendshipIdFor(uid, other);
    const ref = doc(collection(db, "settlements"));
    await runTransaction(db, async tx => {
        const friendRef = doc(db, "friendships", friendshipId);
        const friend = await tx.get(friendRef);
        if (!friend.exists()) throw new Error("Friendship no longer exists");
        const balance = requireAmount(friend.data().balances?.[uid] ?? 0);
        if (requested ? balance <= 0 : balance >= 0) throw new Error("Balance direction has changed");
        if (amount > Math.abs(balance)) throw new Error("Amount exceeds the outstanding balance");
        if (!requested) {
            if (!input.accountId) throw new Error("Select a payment account");
            const account = await tx.get(doc(db, "accounts", input.accountId));
            if (!account.exists() || account.data().userId !== uid) throw new Error("Payment account is unavailable");
        }
        let requestRef: ReturnType<typeof doc> | undefined;
        let requestRemaining = 0;
        if (input.requestId) {
            if (requested) throw new Error("Invalid payment request");
            requestRef = doc(db, "settlements", input.requestId);
            const request = await tx.get(requestRef);
            if (!request.exists() || request.data().status !== "requested" ||
                request.data().payerId !== uid || request.data().receiverId !== other) {
                throw new Error("Payment request is no longer available");
            }
            requestRemaining = requireAmount(request.data().amount, true) - amount;
            if (requestRemaining < 0) throw new Error("Amount exceeds the requested balance");
        }
        const now = new Date();
        tx.set(ref, {
            payerId: input.payerId, payerName: input.payerName,
            receiverId: input.receiverId, receiverName: input.receiverName,
            amount, status: input.status, timestamp: input.timestamp.toISOString(),
            users: [input.payerId, input.receiverId],
            expiresAt: new Date(now.getTime() + 15 * 86400000).toISOString(),
            autoApproved: false,
            ...(input.note ? { note: input.note } : {}),
            ...(input.accountId ? { accountId: input.accountId } : {}),
            ...(input.requestId ? { requestId: input.requestId } : {}),
        });
        if (requestRef) {
            if (requestRemaining === 0) tx.update(requestRef, { status: "completed" });
            else tx.update(requestRef, { amount: requestRemaining });
        }
        if (!requested) {
            addFriendDelta(tx, friendshipId, uid, other, amount);
            tx.update(doc(db, "accounts", input.accountId!), { balance: increment(-amount) });
        }
    });
    return ref.id;
}

export async function resolveSettlement(uid: string, id: string, status: Settlement["status"]) {
    if (status !== "completed" && status !== "rejected") throw new Error("Invalid settlement transition");
    const ref = doc(db, "settlements", id);
    const initial = await getDoc(ref);
    if (!initial.exists()) throw new Error("Settlement no longer exists");
    const data = initial.data();
    const other = data.payerId === uid ? data.receiverId : data.receiverId === uid ? data.payerId : null;
    if (!other) throw new Error("Settlement is unavailable");
    const friendshipId = await friendshipIdFor(uid, other);
    await runTransaction(db, async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error("Settlement no longer exists");
        const current = snap.data();
        if (current.status === status) return;
        if (current.status !== "pending" && current.status !== "requested") {
            throw new Error("Settlement has already been resolved");
        }
        if (current.status === "requested" && status === "completed") {
            throw new Error("Record a payment to complete this request");
        }
        if (current.status === "pending" && current.receiverId !== uid) {
            throw new Error("Only the recipient can resolve a payment");
        }
        if (current.status === "pending" && status === "rejected") {
            const requestRef = current.requestId ? doc(db, "settlements", current.requestId) : null;
            const request = requestRef ? await tx.get(requestRef) : null;
            const amount = requireAmount(current.amount, true);
            if (!current.accountId) throw new Error("Original payment account is missing");
            // The payment was applied when recorded. Reverse it once on rejection.
            addFriendDelta(tx, friendshipId, uid, other, amount);
            tx.update(doc(db, "accounts", current.accountId), { balance: increment(amount) });
            if (requestRef && request?.exists()) {
                const prior = request.data();
                if (prior.status === "completed" || prior.status === "requested") {
                    tx.update(requestRef, {
                        status: "requested",
                        amount: prior.status === "completed" ? amount : requireAmount(prior.amount) + amount,
                    });
                }
            }
        }
        tx.update(ref, { status });
    });
}
