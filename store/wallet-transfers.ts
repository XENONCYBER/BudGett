import { auth, db } from "@/config/firebase";
import { collection, doc, getDocFromServer, increment, limit, onSnapshot, orderBy, query, runTransaction, where } from "firebase/firestore";
import { walletCurrency, type CurrencyCode } from "./currency";
import { requireMoney } from "./ledger-math";
import { useSettingsStore } from "./settings-store";
import { financeCollection } from "./finance-accounts";
import { dateForDay, dayKey } from "./planner-dates";

export interface Transfer {
    id: string;
    sourceId: string;
    destinationId: string;
    sourceName: string;
    destinationName: string;
    sent: number;
    received: number;
    sourceCurrency: CurrencyCode;
    destinationCurrency: CurrencyCode;
    postedAt: string;
    note: string;
    reversedAt?: string;
    statementId?: string;
}

export type NewTransfer = Pick<Transfer, "sourceId" | "destinationId" | "sent" | "received" | "sourceCurrency" |
    "destinationCurrency" | "note" | "statementId"> & { day?: string };

export function transfersCollection(uid: string) {
    return collection(db, "users", uid, "walletTransfers");
}

export function subscribeTransfers(uid: string, onData: (rows: Transfer[], fromCache: boolean) => void, onError: () => void, destinationId?: string) {
    const ref = transfersCollection(uid);
    const source = destinationId ? query(ref, where("destinationId", "==", destinationId))
        : query(ref, orderBy("postedAt", "desc"), limit(50));
    return onSnapshot(source, { includeMetadataChanges: true }, snap => onData(snap.docs
        .map(item => ({ ...item.data() as Omit<Transfer, "id">, id: item.id }))
        .sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? "")), snap.metadata.fromCache), onError);
}

export function newTransferId(uid: string) {
    return doc(transfersCollection(uid)).id;
}

function requireUser(uid: string) {
    if (auth.currentUser?.uid !== uid) throw new Error("Sign in to continue.");
}

export async function postTransfer(uid: string, id: string, input: NewTransfer) {
    requireUser(uid);
    if (!input.sourceId || !input.destinationId || input.sourceId === input.destinationId) {
        throw new Error("Choose two different wallets.");
    }
    const sent = requireMoney(input.sent, true);
    const received = requireMoney(input.received, true);
    const note = input.note.trim();
    if (note.length > 200) throw new Error("Use a note of up to 200 characters.");
    const fallback = useSettingsStore.getState().currency;
    const now = new Date();
    if (input.day && input.day > dayKey(now)) throw new Error("Choose the date the transfer took place.");
    const postedAt = input.day ? dateForDay(input.day).toISOString() : now.toISOString();
    const transferRef = doc(transfersCollection(uid), id);
    const sameTransfer = (record: Partial<Transfer> | undefined) =>
        record?.sourceId === input.sourceId && record.destinationId === input.destinationId &&
        record.sent === sent && record.received === received && record.sourceCurrency === input.sourceCurrency &&
        record.destinationCurrency === input.destinationCurrency && record.note === note && record.statementId === input.statementId &&
        (!input.day || record.postedAt === postedAt);
    try {
        await runTransaction(db, async transaction => {
            const sourceRef = doc(db, "accounts", input.sourceId);
            const destinationRef = doc(db, "accounts", input.destinationId);
            const [prior, source, destination] = await Promise.all([
                transaction.get(transferRef), transaction.get(sourceRef), transaction.get(destinationRef),
            ]);
            if (prior.exists()) {
                if (sameTransfer(prior.data())) return;
                throw new Error("This transfer was already saved with different details.");
            }
            const from = source.data();
            const to = destination.data();
            if (!from || !to || from.userId !== uid || to.userId !== uid) throw new Error("A wallet is unavailable.");
            if (from.type === "credit") throw new Error("Choose a cash or bank account to fund this transfer.");
            const sourceCurrency = walletCurrency(from, fallback);
            const destinationCurrency = walletCurrency(to, fallback);
            if (sourceCurrency !== input.sourceCurrency || destinationCurrency !== input.destinationCurrency) {
                throw new Error("A wallet’s currency changed. Check the amounts and try again.");
            }
            if (sourceCurrency === destinationCurrency && sent !== received) {
                throw new Error("Both wallets use the same currency. Enter the same amount for each side.");
            }
            const statement = input.statementId
                ? await transaction.get(doc(financeCollection(uid, "cardStatements"), input.statementId)) : null;
            if (statement && (to.type !== "credit" || !statement.exists() ||
                statement.get("walletId") !== input.destinationId || statement.get("currency") !== destinationCurrency)) {
                throw new Error("Choose a statement for the destination credit card.");
            }
            transaction.set(transferRef, {
                sourceId: input.sourceId, destinationId: input.destinationId, sent, received, note, postedAt, sourceCurrency, destinationCurrency,
                sourceName: from.name, destinationName: to.name,
                ...(statement ? { statementId: statement.id } : {}),
            });
            if (statement) transaction.update(statement.ref, { paidMinor: increment(Math.round(received * 100)) });
            transaction.update(sourceRef, { balance: increment(-sent), currency: sourceCurrency, hasTransfers: true });
            transaction.update(destinationRef, { balance: increment(received), currency: destinationCurrency, hasTransfers: true });
        });
    } catch (error) {
        // With create-only rules, a concurrent identical commit can fail before the SDK retries.
        const saved = await getDocFromServer(transferRef).catch(() => undefined);
        if (!sameTransfer(saved?.data())) throw error;
    }
}

export async function reverseTransfer(uid: string, id: string) {
    requireUser(uid);
    const reversedAt = new Date().toISOString();
    const ref = doc(transfersCollection(uid), id);
    try {
        await runTransaction(db, async transaction => {
            const snapshot = await transaction.get(ref);
            if (!snapshot.exists()) throw new Error("Transfer unavailable.");
            const transfer = snapshot.data() as Transfer;
            if (transfer.reversedAt) return;
            const sourceRef = doc(db, "accounts", transfer.sourceId);
            const destinationRef = doc(db, "accounts", transfer.destinationId);
            const [source, destination, statement] = await Promise.all([
                transaction.get(sourceRef), transaction.get(destinationRef),
                transfer.statementId ? transaction.get(doc(financeCollection(uid, "cardStatements"), transfer.statementId)) : null,
            ]);
            if (source.data()?.userId !== uid || destination.data()?.userId !== uid) throw new Error("A wallet is unavailable.");
            const payment = Math.round(transfer.received * 100);
            if (transfer.statementId && (!statement?.exists() || statement.get("walletId") !== transfer.destinationId ||
                statement.get("currency") !== transfer.destinationCurrency || statement.get("paidMinor") < payment)) {
                throw new Error("The original card statement payment could not be verified.");
            }
            if (statement) transaction.update(statement.ref, { paidMinor: increment(-payment) });
            transaction.update(sourceRef, { balance: increment(requireMoney(transfer.sent, true)) });
            transaction.update(destinationRef, { balance: increment(-requireMoney(transfer.received, true)) });
            transaction.update(ref, { reversedAt });
        });
    } catch (error) {
        const saved = await getDocFromServer(ref).catch(() => undefined);
        if (!saved?.data()?.reversedAt) throw error;
    }
}

export async function assignPaymentToStatement(uid: string, id: string, statementId: string) {
    requireUser(uid);
    const ref = doc(transfersCollection(uid), id);
    const statementRef = doc(financeCollection(uid, "cardStatements"), statementId);
    try {
        await runTransaction(db, async transaction => {
            const [transfer, statement] = await Promise.all([transaction.get(ref), transaction.get(statementRef)]);
            const payment = transfer.data() as Transfer | undefined;
            if (!payment || payment.reversedAt || !statement.exists() || statement.get("walletId") !== payment.destinationId ||
                statement.get("currency") !== payment.destinationCurrency) {
                throw new Error("Choose an existing payment to this credit card.");
            }
            if (payment.statementId === statementId) return;
            if (payment.statementId) throw new Error("This payment is already applied to a different statement.");
            transaction.update(ref, { statementId });
            transaction.update(statementRef, { paidMinor: increment(Math.round(requireMoney(payment.received, true) * 100)) });
        });
    } catch (error) {
        const saved = await getDocFromServer(ref).catch(() => undefined);
        if (saved?.data()?.statementId !== statementId || saved.data()?.reversedAt) throw error;
    }
}
