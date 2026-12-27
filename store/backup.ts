import { auth, db } from "@/config/firebase";
import { Categories } from "@/constants/theme";
import { collection, doc, getDocFromServer, getDocsFromServer, increment, query, runTransaction, where, writeBatch, type DocumentData } from "firebase/firestore";
import { CATEGORY_ICONS, useCategoryStore, type CustomCategory } from "./category-store";
import { timestampDay, transactionFingerprint, type CsvEntry } from "./backup-format";
import { isCurrency, walletCurrency, type CurrencyCode } from "./currency";
import { requireMoney } from "./ledger-math";
import { dateForDay } from "./planner-dates";
import { useSettingsStore } from "./settings-store";

const idPattern = /^[A-Za-z0-9_.:%~!()'&*-]{1,1450}$/;
const personalKinds = ["accounts", "transactions", "recurrences", "categoryBudgets"] as const;
const legacyKinds = [...personalKinds, "walletTransfers"] as const;
const kinds = [...personalKinds, "paymentMethods", "paymentTags", "cardStatements", "walletTransfers",
    "investmentPositions", "investmentEvents", "statementMatches"] as const;
type Kind = typeof kinds[number];
type RecordItem = { id: string; data: DocumentData };
type Backup = {
    schema: "budgett-personal";
    version: 1 | 2 | 3;
    uid: string;
    currency: CurrencyCode;
    savedAt: string;
    categories: CustomCategory[];
    records: Record<Kind, RecordItem[]>;
};

function assertUser(uid: string) {
    if (auth.currentUser?.uid !== uid) throw new Error("The signed-in account changed.");
}

function recordsCollection(uid: string, kind: Kind) {
    return kind === "accounts" || kind === "transactions" ? collection(db, kind) : collection(db, "users", uid, kind);
}

async function readRecords(uid: string, kind: Kind) {
    const source = recordsCollection(uid, kind);
    const request = kind === "accounts" ? query(source, where("userId", "==", uid))
        : kind === "transactions" ? query(source, where("createdBy", "==", uid)) : source;
    const snapshot = await getDocsFromServer(request);
    return snapshot.docs.map(item => ({ id: item.id, data: item.data() }));
}

export async function createBackup(uid: string): Promise<Backup> {
    assertUser(uid);
    const result = await Promise.all(kinds.map(kind => readRecords(uid, kind)));
    const records = Object.fromEntries(kinds.map((kind, index) => [kind, result[index]])) as Backup["records"];
    assertUser(uid);
    const currency = useSettingsStore.getState().currency;
    records.accounts = records.accounts.map(account => ({ ...account, data: { ...account.data, currency: walletCurrency(account.data, currency) } }));
    return {
        schema: "budgett-personal", version: 3, uid, currency,
        savedAt: new Date().toISOString(), categories: useCategoryStore.getState().customCategories,
        records,
    };
}

function safeDate(value: unknown) {
    let date: Date;
    if (typeof value === "string") date = new Date(value);
    else if (value instanceof Date) date = value;
    else if (value && typeof value === "object" && "seconds" in value && typeof value.seconds === "number") {
        const nanos = "nanoseconds" in value && typeof value.nanoseconds === "number" ? value.nanoseconds : 0;
        date = new Date(value.seconds * 1000 + nanos / 1e6);
    } else throw new Error("The backup contains an invalid date.");
    if (!Number.isFinite(date.getTime())) throw new Error("The backup contains an invalid date.");
    return date.toISOString();
}

function safeId(value: unknown): string {
    if (typeof value !== "string" || (!idPattern.test(value) || value === "." || value === "..")) throw new Error("The backup contains an invalid record identifier.");
    return value;
}

function safeText(value: unknown, max = 500) {
    if (typeof value !== "string" || !value.trim() || value.length > max) throw new Error("The backup contains an invalid label.");
    return value.trim();
}

function amount(value: unknown, positive = false) {
    if (typeof value !== "number" || !Number.isFinite(value) || (positive && value <= 0) || Math.abs(value) > Number.MAX_SAFE_INTEGER / 100) {
        throw new Error("The backup contains an invalid amount.");
    }
    // Older Budgett records may predate validation to two decimal places.
    return value;
}

function safeInteger(value: unknown, signed = false) {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || (!signed && value < 0)) {
        throw new Error("The backup contains an invalid amount or quantity.");
    }
    return value;
}

function normalizedData(kind: Kind, uid: string, id: string, data: DocumentData, fallback: CurrencyCode): DocumentData {
    if (kind === "accounts") {
        if (data.userId !== uid || !["upi", "cash", "bank", "custom", "credit", "broker"].includes(data.type)) throw new Error("Invalid wallet in backup.");
        return {
            userId: uid, name: safeText(data.name, 200), type: data.type, balance: amount(data.balance),
            icon: safeText(data.icon || "wallet", 80), color: /^#[a-f\d]{6}$/i.test(data.color) ? data.color : "#938F99",
            createdAt: safeDate(data.createdAt), isDefault: false, currency: walletCurrency(data, fallback),
            ...(data.hasTransfers === true ? { hasTransfers: true } : {}),
            ...(data.hasFinanceRecords === true ? { hasFinanceRecords: true } : {}),
            ...(typeof data.purpose === "string" ? { purpose: data.purpose.slice(0, 40) } : {}),
            ...(data.type === "credit" && data.creditLimit != null && data.creditLimit !== 0
                ? { creditLimit: requireMoney(data.creditLimit, true) } : {}),
        };
    }
    if (kind === "transactions") {
        if (data.createdBy !== uid) throw new Error("Invalid transaction owner in backup.");
        const value = amount(data.amount);
        return {
            createdBy: uid, createdByName: auth.currentUser?.displayName ?? "", users: [uid], participants: [],
            title: safeText(data.title, 500),
            type: data.type === "expense" || data.type === "income" ? data.type : (value < 0 ? "expense" : "income"),
            amount: value,
            category: safeId(data.category || "other"), accountId: safeId(data.accountId || "default"),
            date: safeDate(data.date), createdAt: safeDate(data.createdAt || data.date),
            updatedAt: safeDate(data.updatedAt || data.date), version: 1,
            note: typeof data.note === "string" ? data.note.slice(0, 2000) : null,
            ...(isCurrency(data.currency) ? { currency: data.currency } : {}),
        };
    }
    if (kind === "recurrences") {
        dateForDay(data.nextDue);
        if (!["weekly", "monthly", "yearly"].includes(data.frequency) ||
            !["income", "expense"].includes(data.type) || !Number.isInteger(data.anchorDay) ||
            data.anchorDay < 1 || data.anchorDay > 31) throw new Error("Invalid recurring entry in backup.");
        return {
            title: safeText(data.title, 100), amount: requireMoney(data.amount, true), frequency: data.frequency,
            nextDue: data.nextDue, anchorDay: data.anchorDay, type: data.type,
            walletId: safeId(data.walletId), category: safeId(data.category),
            ...(isCurrency(data.currency) ? { currency: data.currency } : {}),
        };
    }
    if (kind === "walletTransfers") {
        const sourceId = safeId(data.sourceId);
        const destinationId = safeId(data.destinationId);
        const sent = requireMoney(data.sent, true);
        const received = requireMoney(data.received, true);
        if (sourceId === destinationId || !isCurrency(data.sourceCurrency) || !isCurrency(data.destinationCurrency) ||
            (data.sourceCurrency === data.destinationCurrency && sent !== received)) {
            throw new Error("Invalid wallet transfer in backup.");
        }
        return {
            sourceId, destinationId, sent, received, sourceName: safeText(data.sourceName), destinationName: safeText(data.destinationName),
            sourceCurrency: data.sourceCurrency, destinationCurrency: data.destinationCurrency, postedAt: safeDate(data.postedAt),
            note: typeof data.note === "string" ? data.note.slice(0, 200) : "",
            ...(data.reversedAt ? { reversedAt: safeDate(data.reversedAt) } : {}),
            ...(data.statementId ? { statementId: safeId(data.statementId) } : {}),
        };
    }
    if (kind === "paymentMethods" || kind === "paymentTags") {
        if (data.kind !== "debit" && data.kind !== "upi") throw new Error("Invalid payment method.");
        const label = safeText(data.label, 50);
        if (/\d{5,}/.test(label)) throw new Error("Invalid payment method nickname.");
        return {
            walletId: safeId(data.walletId), label, kind: data.kind,
            lastFour: data.kind === "debit" && /^\d{4}$/.test(data.lastFour) ? data.lastFour : "",
            ...(kind === "paymentMethods" ? { archived: data.archived === true } : {}),
        };
    }
    if (kind === "cardStatements") {
        const closed = dateForDay(data.closedOn);
        const due = dateForDay(data.dueOn);
        const balance = requireMoney(data.amount, true);
        const minimum = requireMoney(data.minimum ?? 0);
        if (due <= closed || (data.opensOn && dateForDay(data.opensOn) > closed) ||
            minimum < 0 || minimum > balance || !isCurrency(data.currency)) throw new Error("Invalid card statement.");
        return {
            walletId: safeId(data.walletId), opensOn: data.opensOn ?? "", closedOn: data.closedOn, dueOn: data.dueOn, amount: balance, minimum,
            paidMinor: safeInteger(data.paidMinor), currency: data.currency,
        };
    }
    if (kind === "investmentPositions" || kind === "investmentEvents") {
        if (!isCurrency(data.currency)) throw new Error("Invalid investment currency.");
        const common = { brokerId: safeId(data.brokerId), symbol: safeText(data.symbol, 24), currency: data.currency, units: safeInteger(data.units) };
        if (kind === "investmentPositions") {
            if (typeof data.price !== "number" || data.price < 0 || !Number.isFinite(data.price)) throw new Error("Invalid holding price.");
            return {
                ...common, name: safeText(data.name, 70), basisMinor: safeInteger(data.basisMinor), price: data.price,
                pricedAt: safeDate(data.pricedAt), realizedMinor: safeInteger(data.realizedMinor, true),
                dividendsMinor: safeInteger(data.dividendsMinor),
            };
        }
        if (!["buy", "sell", "dividend", "opening"].includes(data.kind)) throw new Error("Invalid investment activity.");
        return {
            ...common, kind: data.kind, positionId: safeId(data.positionId), walletId: safeId(data.walletId),
            amountMinor: safeInteger(data.amountMinor), realizedMinor: safeInteger(data.realizedMinor, true),
            postedAt: safeDate(data.postedAt), signature: typeof data.signature === "string" ? data.signature.slice(0, 1000) : "",
        };
    }
    if (kind === "statementMatches") {
        dateForDay(data.day);
        return {
            walletId: safeId(data.walletId), statementKey: safeId(data.statementKey), ledgerKey: safeId(data.ledgerKey),
            day: data.day, description: safeText(data.description, 120), amount: requireMoney(data.amount), matchedAt: safeDate(data.matchedAt),
        };
    }
    const category = safeId(data.category);
    if (id !== category && (!isCurrency(data.currency) || id !== data.currency + "_" + category)) {
        throw new Error("Invalid category budget in backup.");
    }
    return { category, amount: requireMoney(data.amount, true), currency: walletCurrency(data, fallback) };
}

export function parseBackup(text: string, uid: string): Backup {
    assertUser(uid);
    const input = JSON.parse(text) as Backup;
    if (input?.schema !== "budgett-personal" || ![1, 2, 3].includes(input.version) || input.uid !== uid) {
        throw new Error("Choose a Budgett personal backup made from this account.");
    }
    if (!isCurrency(input.currency)) throw new Error("The backup has an unsupported currency.");
    const records = Object.fromEntries(kinds.map(kind => {
        const legacy = !legacyKinds.some(previous => previous === kind);
        const items = (input.version < 3 && legacy) || (input.version < 2 && kind === "walletTransfers") ? [] : input.records?.[kind];
        if (!Array.isArray(items)) throw new Error("The backup is missing a record list.");
        const ids = new Set<string>();
        const checked = items.map(({ id, data }) => {
            safeId(id);
            if (ids.has(id)) throw new Error("The backup repeats a record identifier.");
            ids.add(id);
            return { id, data: normalizedData(kind, uid, id, data, input.currency) };
        });
        return [kind, checked] as const;
    })) as Backup["records"];
    if (!Array.isArray(input.categories)) throw new Error("The backup is missing categories.");
    const categories = input.categories.map(item => {
        if (!CATEGORY_ICONS.includes(item.icon) || !/^#[a-f\d]{6}$/i.test(item.color)) throw new Error("Invalid custom category in backup.");
        return { id: safeId(item.id), name: safeText(item.name, 120), icon: item.icon, color: item.color, createdAt: new Date(safeDate(item.createdAt)) };
    });
    return { ...input, categories, records };
}

export async function previewRestore(uid: string, content: Backup) {
    assertUser(uid);
    const existing = await Promise.all(kinds.map(kind => readRecords(uid, kind)));
    assertUser(uid);
    const known = existing.map(list => new Set(list.map(item => item.id)));
    const restoredWallets = new Map([...content.records.accounts, ...existing[0]].map(item =>
        [item.id, walletCurrency(item.data, content.currency)]));
    const compatible = (wallet: string, expected?: CurrencyCode) =>
        restoredWallets.has(wallet) && (!expected || restoredWallets.get(wallet) === expected);
    const allIds = (kind: Kind) => new Set([...content.records[kind], ...existing[kinds.indexOf(kind)]].map(item => item.id));
    const transactionIds = allIds("transactions");
    const statementIds = allIds("cardStatements");
    const holdings = allIds("investmentPositions");
    let missingWallet = 0;
    const records = Object.fromEntries(kinds.map((kind, index) => [kind, content.records[kind].filter(item => {
        if (known[index].has(item.id)) return false;
        if ((kind === "transactions" && !compatible(item.data.accountId, item.data.currency)) ||
            (kind === "recurrences" && !compatible(item.data.walletId, item.data.currency)) ||
            ((kind === "paymentMethods" || kind === "paymentTags" || kind === "statementMatches" || kind === "cardStatements") &&
                !compatible(item.data.walletId, item.data.currency)) ||
            (kind === "paymentTags" && !transactionIds.has(item.id)) ||
            (kind === "investmentPositions" && !compatible(item.data.brokerId, item.data.currency)) ||
            (kind === "investmentEvents" && (!holdings.has(item.data.positionId) || !compatible(item.data.walletId, item.data.currency))) ||
            (kind === "walletTransfers" && (!compatible(item.data.sourceId, item.data.sourceCurrency) ||
                !compatible(item.data.destinationId, item.data.destinationCurrency) ||
                (!!item.data.statementId && !statementIds.has(item.data.statementId))))) {
            missingWallet++;
            return false;
        }
        return true;
    })])) as Backup["records"];
    const localCategories = new Set(useCategoryStore.getState().customCategories.map(item => item.id));
    const categories = content.categories.filter(item => !localCategories.has(item.id));
    return { records, categories, missingWallet };
}

export async function restoreBackup(uid: string, content: Backup) {
    const pending = await previewRestore(uid, content);
    const restoreWriteId = doc(collection(db, "accounts")).id;
    for (const kind of kinds) {
        const target = recordsCollection(uid, kind);
        const rows = pending.records[kind];
        const batchSize = ["walletTransfers", "cardStatements", "paymentTags"].includes(kind) ? 10 : 100;
        for (let index = 0; index < rows.length; index += batchSize) {
            assertUser(uid);
            const batch = writeBatch(db);
            for (const item of rows.slice(index, index + batchSize)) {
                batch.set(doc(target, item.id), { ...item.data, restoreWriteId });
            }
            await batch.commit();
        }
    }
    assertUser(uid);
    useCategoryStore.setState(state => {
        const byId = new Map(pending.categories.map(item => [item.id, item]));
        for (const item of state.customCategories) byId.set(item.id, item);
        return { customCategories: [...byId.values()] };
    });
    return kinds.reduce((total, kind) => total + pending.records[kind].length, pending.categories.length);
}

export async function previewCsv(uid: string, walletId: string, entries: CsvEntry[]) {
    assertUser(uid);
    const [existing, wallet] = await Promise.all([readRecords(uid, "transactions"), getDocFromServer(doc(db, "accounts", walletId))]);
    assertUser(uid);
    if (wallet.data()?.userId !== uid) throw new Error("Choose an available wallet.");
    const currency = walletCurrency(wallet.data(), useSettingsStore.getState().currency);
    if (entries.some(item => item.currency && item.currency !== currency)) {
        throw new Error(`This CSV contains transactions outside the wallet currency (${currency}).`);
    }
    const fingerprints = new Set(existing.filter(item => item.data.accountId === walletId).map(({ data }) =>
        transactionFingerprint({ day: timestampDay(data.date), title: String(data.title ?? ""), amount: data.amount })));
    let duplicates = 0;
    const newEntries = entries.filter(item => {
        const key = transactionFingerprint(item);
        if (fingerprints.has(key)) { duplicates++; return false; }
        fingerprints.add(key);
        return true;
    });
    return { newEntries, duplicates, currency };
}

export async function importCsv(uid: string, walletId: string, entries: CsvEntry[]) {
    const fresh = await previewCsv(uid, walletId, entries);
    let count = 0;
    const target = doc(db, "accounts", walletId);
    const categoryList = [
        ...Object.entries(Categories).map(([id, value]) => [id, value.label] as const),
        ...useCategoryStore.getState().customCategories.map(value => [value.id, value.name] as const),
    ];
    for (let index = 0; index < fresh.newEntries.length; index += 50) {
        assertUser(uid);
        const slice = fresh.newEntries.slice(index, index + 50).map(entry => {
            const key = encodeURIComponent(JSON.stringify([walletId, transactionFingerprint(entry)]));
            // Use the same characters on every device, including for non-ASCII titles.
            if (key.length > 1450) throw new Error("A CSV title is too long to import safely.");
            return {
                entry, ref: doc(collection(db, "transactions")), marker: doc(db, "users", uid, "csvImports", key),
                category: categoryList.find(([id, name]) => [id, name.toLowerCase()].includes(entry.category.toLowerCase()))?.[0] ?? "other",
            };
        });
        count += await runTransaction(db, async transaction => {
            const [wallet, ...markers] = await Promise.all([transaction.get(target), ...slice.map(row => transaction.get(row.marker))]);
            if (!wallet.exists() || wallet.data().userId !== uid) throw new Error("Choose an available wallet.");
            if (walletCurrency(wallet.data(), fresh.currency) !== fresh.currency) throw new Error("The wallet currency changed. Preview the CSV again.");
            let deltaCents = 0;
            let inserted = 0;
            const now = new Date().toISOString();
            for (const [i, { entry, ref, marker, category }] of slice.entries()) {
                if (markers[i].exists()) continue;
                transaction.set(ref, {
                    accountId: walletId, title: entry.title, date: dateForDay(entry.day).toISOString(), category,
                    type: entry.amount < 0 ? "expense" : "income", amount: entry.amount, currency: fresh.currency, createdAt: now, updatedAt: now,
                    createdBy: uid, createdByName: auth.currentUser?.displayName ?? "", users: [uid], participants: [], version: 1,
                });
                transaction.set(marker, { transactionId: ref.id, importedAt: now });
                deltaCents += Math.round(entry.amount * 100);
                inserted++;
            }
            if (inserted) transaction.update(target, { balance: increment(deltaCents / 100), currency: fresh.currency });
            return inserted;
        });
    }
    return count;
}
