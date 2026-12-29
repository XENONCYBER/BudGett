import { auth, db } from "@/config/firebase";
import {
    collection, doc, getDocFromServer, getDocsFromServer, query, runTransaction, where, type DocumentData,
} from "firebase/firestore";
import { isCurrency, walletCurrency, type CurrencyCode } from "./currency";
import { dateForDay } from "./planner-dates";
import { timestampDay } from "./backup-format";
import { statementDayDistance, type LedgerLine, type StatementLine } from "./statement-format";
import { financeCollection } from "./finance-accounts";
import { transfersCollection } from "./wallet-transfers";

type Movement = "transaction" | "transfer" | "transfer-reversal" | "settlement" | "settlement-refund" | "investment";
export type ReconcilableEntry = LedgerLine & { id: string; kind: Movement };
export type StatementMatch = {
    walletId: string;
    statementKey: string;
    ledgerKey: string;
    day: string;
    description: string;
    amount: number;
    matchedAt: string;
};
type StatementLinks = { byStatement: Map<string, StatementMatch>; byLedger: Map<string, StatementMatch> };

function assertUser(uid: string) {
    if (auth.currentUser?.uid !== uid) throw new Error("Sign in to continue.");
}

function linksCollection(uid: string) {
    return collection(db, "users", uid, "statementMatches");
}

function ledgerEntry(id: string, kind: Movement, data: DocumentData, uid: string, walletId: string, currency: CurrencyCode): ReconcilableEntry | undefined {
    if (!data) return;
    let record: { day: string; label: string; amount: number };
    if (kind === "transaction") {
        if (data.createdBy !== uid || data.accountId !== walletId || (isCurrency(data.currency) && data.currency !== currency)) return;
        record = { day: timestampDay(data.date), label: data.title, amount: data.amount };
    } else if (kind === "transfer" || kind === "transfer-reversal") {
        const outgoing = data.sourceId === walletId;
        if (!outgoing && data.destinationId !== walletId) return;
        if ((outgoing ? data.sourceCurrency : data.destinationCurrency) !== currency) return;
        const reversal = kind === "transfer-reversal";
        record = {
            day: timestampDay(reversal ? data.reversedAt : data.postedAt),
            label: reversal ? "Transfer reversal" : `Transfer ${outgoing ? "to " + data.destinationName : "from " + data.sourceName}`,
            amount: (outgoing ? -data.sent : data.received) * (reversal ? -1 : 1),
        };
    } else if (kind === "investment") {
        if (data.walletId !== walletId || data.currency !== currency || !["buy", "sell", "dividend"].includes(data.kind)) return;
        record = {
            day: timestampDay(data.postedAt), label: `${data.kind === "dividend" ? "Dividend" : data.kind === "buy" ? "Investment purchase" : "Investment sale"} · ${data.symbol}`,
            amount: (data.kind === "buy" ? -data.amountMinor : data.amountMinor) / 100,
        };
    } else {
        if (data.payerId !== uid || data.accountId !== walletId ||
            (isCurrency(data.currency) && data.currency !== currency) || data.status === "requested") return;
        const refund = kind === "settlement-refund";
        if (refund && (data.status !== "rejected" || !data.resolvedAt)) return;
        if (!refund && data.status === "rejected" && !data.resolvedAt) return;
        record = {
            day: timestampDay(refund ? data.resolvedAt : data.timestamp),
            label: refund ? "Settlement refund" : `Payment to ${data.receiverName || "friend"}`,
            amount: data.amount * (refund ? 1 : -1),
        };
    }
    if (!record.day || !Number.isFinite(record.amount) || !record.amount) return;
    return { ...record, id, kind, key: `${kind}_${id}` };
}

export async function previewStatement(uid: string, walletId: string, currency: CurrencyCode, statement: StatementLine[]) {
    assertUser(uid);
    if (!statement.length) throw new Error("Choose a statement with transaction rows.");
    const days = statement.map(item => item.day).sort();
    const start = dateForDay(days[0]);
    start.setDate(start.getDate() - 3);
    start.setHours(0, 0, 0, 0);
    const end = dateForDay(days[days.length - 1]);
    end.setDate(end.getDate() + 4);
    end.setHours(0, 0, 0, 0);
    const range = (field: string) => [where(field, ">=", start.toISOString()), where(field, "<", end.toISOString())];
    const payments = collection(db, "settlements");
    const result = await Promise.allSettled([
        getDocsFromServer(query(collection(db, "transactions"), where("createdBy", "==", uid), ...range("date"))),
        getDocsFromServer(query(transfersCollection(uid), ...range("postedAt"))),
        getDocsFromServer(query(transfersCollection(uid), ...range("reversedAt"))),
        getDocsFromServer(query(payments, where("users", "array-contains", uid))),
        getDocsFromServer(query(financeCollection(uid, "investmentEvents"), ...range("postedAt"))),
        getDocsFromServer(query(linksCollection(uid), where("walletId", "==", walletId))),
    ]);
    assertUser(uid);
    const labels = ["transactions", "transfers", "transfer reversals", "settlements", "investment movements", "confirmed matches"];
    const unavailable = labels.filter((_, index) => result[index].status === "rejected");
    const [transactions, transfers, reversed, settlements, invested, saved] = result.map(snapshot =>
        snapshot.status === "fulfilled" ? snapshot.value.docs : []);
    const ledger = [
        ...transactions.map(row => ledgerEntry(row.id, "transaction", row.data(), uid, walletId, currency)),
        ...transfers.map(row => ledgerEntry(row.id, "transfer", row.data(), uid, walletId, currency)),
        ...reversed.map(row => ledgerEntry(row.id, "transfer-reversal", row.data(), uid, walletId, currency)),
        ...invested.map(row => ledgerEntry(row.id, "investment", row.data(), uid, walletId, currency)),
        ...settlements.flatMap(row => (["settlement", "settlement-refund"] as const).map(
            kind => ledgerEntry(row.id, kind, row.data(), uid, walletId, currency),
        )),
    ].filter((entry): entry is ReconcilableEntry => !!entry && dateForDay(entry.day) >= start && dateForDay(entry.day) < end);
    const matches: StatementLinks = { byStatement: new Map(), byLedger: new Map() };
    for (const row of saved) {
        const match = row.data() as StatementMatch;
        if (row.id.startsWith("s_")) matches.byStatement.set(match.statementKey, match);
        else if (row.id.startsWith("l_")) matches.byLedger.set(match.ledgerKey, match);
    }
    return { ledger, ...matches, unavailable, matchesAvailable: result[5].status === "fulfilled" };
}

export async function confirmStatementMatch(uid: string, walletId: string, currency: CurrencyCode, statement: StatementLine, entry: ReconcilableEntry) {
    assertUser(uid);
    const links = linksCollection(uid);
    const statementRef = doc(links, "s_" + walletId + "_" + statement.key);
    const ledgerRef = doc(links, "l_" + walletId + "_" + entry.key);
    const movement = entry.kind === "transaction" ? doc(db, "transactions", entry.id)
        
        : entry.kind.startsWith("transfer") ? doc(transfersCollection(uid), entry.id)
        : entry.kind === "investment" ? doc(financeCollection(uid, "investmentEvents"), entry.id) : doc(db, "settlements", entry.id);
    const match: StatementMatch = {
        walletId, statementKey: statement.key, ledgerKey: entry.key, day: statement.day,
        description: statement.description, amount: statement.amount, matchedAt: new Date().toISOString(),
    };
    try {
        return await runTransaction(db, async transaction => {
            const [source, wallet, matchedStatement, matchedLedger] = await Promise.all([
                transaction.get(movement), transaction.get(doc(db, "accounts", walletId)), transaction.get(statementRef), transaction.get(ledgerRef),
            ]);
            if (wallet.data()?.userId !== uid || walletCurrency(wallet.data(), currency) !== currency) throw new Error("This wallet changed.");
            const current = ledgerEntry(entry.id, entry.kind, source.data() ?? {}, uid, walletId, currency);
            if (!current || current.day !== entry.day || Math.round(current.amount * 100) !== Math.round(statement.amount * 100) ||
                statementDayDistance(current.day, statement.day) > 3) throw new Error("The ledger entry changed. Refresh the statement.");
            if (matchedStatement.exists() || matchedLedger.exists()) {
                if (matchedStatement.data()?.ledgerKey === entry.key && matchedLedger.data()?.statementKey === statement.key) {
                    return matchedStatement.data() as StatementMatch;
                }
                throw new Error("This entry was already matched elsewhere. Refresh the statement.");
            }
            transaction.set(statementRef, match);
            transaction.set(ledgerRef, match);
            return match;
        });
    } catch (error) {
        const [a, b] = await Promise.all([getDocFromServer(statementRef), getDocFromServer(ledgerRef)]).catch(() => []);
        if (a?.data()?.ledgerKey === entry.key && b?.data()?.statementKey === statement.key) return a.data() as StatementMatch;
        throw error;
    }
}

export async function undoStatementMatch(uid: string, match: StatementMatch) {
    assertUser(uid);
    const links = linksCollection(uid);
    const statement = doc(links, "s_" + match.walletId + "_" + match.statementKey);
    const ledger = doc(links, "l_" + match.walletId + "_" + match.ledgerKey);
    await runTransaction(db, async transaction => {
        const [a, b] = await Promise.all([transaction.get(statement), transaction.get(ledger)]);
        if (a.data()?.ledgerKey !== match.ledgerKey || b.data()?.statementKey !== match.statementKey) return;
        transaction.delete(statement);
        transaction.delete(ledger);
    });
}
