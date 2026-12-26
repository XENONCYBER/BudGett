import { db } from "@/config/firebase";
import {
    collection, getDocsFromServer, limit, orderBy, query, startAfter, where,
    type QueryConstraint, type QueryDocumentSnapshot,
} from "firebase/firestore";
import { mapSettlement, mapTransaction, transactionFilters, type Settlement, type Transaction } from "./transaction-store";

const PAGE_SIZE = 100;

// undefined starts a query. null marks a completed cursor.
export type Cursor = QueryDocumentSnapshot | null | undefined;
export type HistoryCursor = readonly [Cursor, Cursor];

async function loadPage(name: string, filters: QueryConstraint[], cursor: Cursor) {
    if (cursor === null) return { docs: [], next: null };
    const page = await getDocsFromServer(query(collection(db, name), ...filters,
        ...(cursor ? [startAfter(cursor)] : []), limit(PAGE_SIZE)));
    return { docs: page.docs, next: page.size === PAGE_SIZE ? page.docs[page.docs.length - 1] : null };
}

export async function loadTransactionPage(uid: string, cursor: HistoryCursor = [undefined, undefined], range: QueryConstraint[] = []) {
    const [created, participated] = await Promise.all(transactionFilters(uid).map((filter, index) =>
        loadPage("transactions", [filter, ...range, orderBy("date", "desc")], cursor[index])));
    const next: HistoryCursor = [created.next, participated.next];
    return { entries: [...created.docs, ...participated.docs].map(mapTransaction), next };
}

export async function loadCompleteTransactionHistory(uid: string, isActive = () => true, start?: string, end?: string): Promise<Transaction[]> {
    const range = [];
    if (start) range.push(where("date", ">=", start));
    if (end) range.push(where("date", "<=", end));
    const byId = new Map<string, Transaction>();
    let cursor: HistoryCursor | undefined;
    while (isActive()) {
        const { entries, next } = await loadTransactionPage(uid, cursor, range);
        for (const entry of entries) byId.set(entry.id, entry);
        if (next.every(item => item === null)) break;
        cursor = next;
    }
    return [...byId.values()].sort((a, b) => b.date.getTime() - a.date.getTime());
}

export async function loadSettlementPage(uid: string, cursor: Cursor) {
    const filters = [where("users", "array-contains", uid), orderBy("timestamp", "desc")];
    const page = await loadPage("settlements", filters, cursor);
    return { entries: page.docs.map(mapSettlement), next: page.next };
}

export async function loadCompleteSettlementHistory(uid: string, isActive: () => boolean): Promise<Settlement[]> {
    const settlements: Settlement[] = [];
    let cursor: Cursor;
    while (isActive()) {
        const page = await loadSettlementPage(uid, cursor);
        settlements.push(...page.entries);
        if (page.next === null) break;
        cursor = page.next;
    }
    return settlements;
}
