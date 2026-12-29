import { db } from "@/config/firebase";
import { collection, doc, increment, runTransaction } from "firebase/firestore";
import { addFriendDelta, friendshipIdFor } from "./friend-ledger";
import { remainingSplitAmount, requireAmount, requireMoney } from "./ledger-math";
import { walletCurrency } from "./currency";
import { useSettingsStore } from "./settings-store";
import type { Settlement } from "./transaction-store";

export async function recordSettlement(uid: string, input: Omit<Settlement, "id">, operationId: string) {
    const amount = requireMoney(input.amount, true);
    const currency = input.currency ?? useSettingsStore.getState().currency;
    const requested = input.status === "requested";
    if (!requested && input.status !== "pending") throw new Error("Invalid settlement status");
    if (input.payerId === input.receiverId ||
        (requested ? input.receiverId !== uid : input.payerId !== uid)) {
        throw new Error("Invalid settlement participants");
    }
    const other = requested ? input.payerId : input.receiverId;
    const friendshipId = await friendshipIdFor(uid, other);
    const ref = doc(collection(db, "settlements"), uid + "_" + operationId);
    const receipt = doc(db, "users", uid, "settlementSubmissions", operationId);
    await runTransaction(db, async tx => {
        if ((await tx.get(receipt)).exists()) return;
        const friendRef = doc(db, "friendships", friendshipId);
        const friend = await tx.get(friendRef);
        if (!friend.exists()) throw new Error("Friendship no longer exists");
        const balance = Math.round(requireAmount(friend.data().balances?.[uid] ?? 0) * 100) / 100;
        if (requested ? balance <= 0 : balance >= 0) throw new Error("Balance direction has changed");
        if (amount > Math.abs(balance)) throw new Error("Amount exceeds the outstanding balance");
        if (!requested) {
            if (!input.accountId) throw new Error("Select a payment account");
            const account = await tx.get(doc(db, "accounts", input.accountId));
            if (!account.exists() || account.data().userId !== uid) throw new Error("Payment account is unavailable");
            if (walletCurrency(account.data(), currency) !== currency) throw new Error("Choose a wallet in the settlement currency.");
        }
        let requestRef: ReturnType<typeof doc> | undefined;
        let requestRemaining = 0;
        if (input.requestId) {
            if (requested) throw new Error("Invalid payment request");
            requestRef = doc(db, "settlements", input.requestId);
            const request = await tx.get(requestRef);
            if (!request.exists() || request.data().status !== "requested" ||
                request.data().payerId !== uid || request.data().receiverId !== other ||
                walletCurrency(request.data(), currency) !== currency) {
                throw new Error("Payment request is no longer available");
            }
            requestRemaining = remainingSplitAmount(requireMoney(request.data().amount, true), [amount]);
            if (requestRemaining < 0) throw new Error("Amount exceeds the requested balance");
        }
        const now = new Date();
        tx.set(receipt, { settlementId: ref.id });
        tx.set(ref, {
            payerId: input.payerId, payerName: input.payerName,
            receiverId: input.receiverId, receiverName: input.receiverName,
            amount, currency, kind: requested ? "request" : "payment", status: input.status, timestamp: input.timestamp.toISOString(),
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
            tx.update(doc(db, "accounts", input.accountId!), { balance: increment(-amount), currency });
        }
    });
    return ref.id;
}

export async function resolveSettlement(uid: string, id: string, status: Settlement["status"]) {
    if (status !== "completed" && status !== "rejected") throw new Error("Invalid settlement transition");
    const ref = doc(db, "settlements", id);
    await runTransaction(db, async tx => {
        const snapshot = await tx.get(ref);
        if (!snapshot.exists()) throw new Error("Settlement no longer exists");
        const current = snapshot.data();
        if (current.payerId !== uid && current.receiverId !== uid) throw new Error("Settlement is unavailable");
        if (current.status === status) return;
        if (current.status === "requested") {
            if (status === "completed") throw new Error("Record a payment to complete this request");
        } else if (current.status === "pending" && current.receiverId === uid) {
            if (status === "rejected") throw new Error("Automatic wallet refunds require Budgett’s settlement server.");
        } else {
            throw new Error("This settlement cannot be resolved.");
        }
        tx.update(ref, { status, resolvedAt: new Date().toISOString() });
    });
}
