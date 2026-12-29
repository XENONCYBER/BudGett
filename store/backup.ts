import { auth, db } from "@/config/firebase";
import { Categories } from "@/constants/theme";
import { collection, doc, getDocFromServer, getDocsFromServer, increment, query, runTransaction, where, writeBatch, type DocumentData } from "firebase/firestore";
import { CATEGORY_ICONS, useCategoryStore, type CustomCategory } from "./category-store";
import { isSharedBackupTransaction, timestampDay, transactionFingerprint, type CsvEntry } from "./backup-format";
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
    outsideScope?: number;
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

function excludeSharedRecords(records: Backup["records"]) {
    const shared = new Set(records.transactions.filter(item => isSharedBackupTransaction(item.data)).map(item => item.id));
    const sharedMatches = records.statementMatches.filter(item => {
        const key = item.data.ledgerKey;
        return typeof key === "string" && (key.startsWith("settlement_") || key.startsWith("settlement-refund_") ||
            (key.startsWith("transaction_") && shared.has(key.slice("transaction_".length))));
    });
    const sharedMatchIds = new Set(sharedMatches.map(item => item.id));
    const tags = records.paymentTags.filter(item => !shared.has(item.id));
    const outsideScope = shared.size + records.paymentTags.length - tags.length + sharedMatches.length;
    records.transactions = records.transactions.filter(item => !shared.has(item.id));
    records.paymentTags = tags;
    records.statementMatches = records.statementMatches.filter(item => !sharedMatchIds.has(item.id));
    return outsideScope;
}

export async function createBackup(uid: string): Promise<Backup> {
    assertUser(uid);
    const result = await Promise.all(kinds.map(kind => readRecords(uid, kind)));
    const records = Object.fromEntries(kinds.map((kind, index) => [kind, result[index]])) as Backup["records"];
    assertUser(uid);
    const currency = useSettingsStore.getState().currency;
    records.accounts = records.accounts.map(account => ({ ...account, data: { ...account.data, currency: walletCurrency(account.data, currency) } }));
    const outsideScope = excludeSharedRecords(records);
    return {
        schema: "budgett-personal", version: 3, uid, currency,
        savedAt: new Date().toISOString(), categories: useCategoryStore.getState().customCategories,
        records, outsideScope,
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
    const rawRecords = Object.fromEntries(kinds.map(kind => {
        const legacy = !legacyKinds.some(previous => previous === kind);
        const items = (input.version < 3 && legacy) || (input.version < 2 && kind === "walletTransfers") ? [] : input.records?.[kind];
        if (!Array.isArray(items)) throw new Error("The backup is missing a record list.");
        const ids = new Set<string>();
        const checked = items.map(({ id, data }) => {
            safeId(id);
            if (ids.has(id)) throw new Error("The backup repeats a record identifier.");
            ids.add(id);
            if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("The backup contains an invalid record.");
            if (kind === "transactions" && data.createdBy !== uid) throw new Error("Invalid transaction owner in backup.");
            return { id, data };
        });
        return [kind, checked] as const;
    })) as Backup["records"];
    const recordedExclusions = Number.isSafeInteger(input.outsideScope) && (input.outsideScope ?? 0) >= 0 ? input.outsideScope ?? 0 : 0;
    const legacySettlements = (input.records as Partial<Record<"settlements", unknown>>).settlements;
    const outsideScope = recordedExclusions + excludeSharedRecords(rawRecords) + (Array.isArray(legacySettlements) ? legacySettlements.length : 0);
    const records = Object.fromEntries(kinds.map(kind => [kind, rawRecords[kind].map(({ id, data }) =>
        ({ id, data: normalizedData(kind, uid, id, data, input.currency) }))])) as Backup["records"];
    if (!Array.isArray(input.categories)) throw new Error("The backup is missing categories.");
    const categories = input.categories.map(item => {
        if (!CATEGORY_ICONS.includes(item.icon) || !/^#[a-f\d]{6}$/i.test(item.color)) throw new Error("Invalid custom category in backup.");
        return { id: safeId(item.id), name: safeText(item.name, 120), icon: item.icon, color: item.color, createdAt: new Date(safeDate(item.createdAt)) };
    });
    return { ...input, categories, records, outsideScope };
}

export async function previewRestore(uid: string, content: Backup) {
    assertUser(uid);
    if (content.uid !== uid) throw new Error("Choose a Budgett personal backup made from this account.");
    const existing = await Promise.all(kinds.map(kind => readRecords(uid, kind)));
    assertUser(uid);
    const known = existing.map(list => new Set(list.map(item => item.id)));
    const liveCurrency = useSettingsStore.getState().currency;
    const restoredWallets = new Map(content.records.accounts.map(item =>
        [item.id, { currency: walletCurrency(item.data, content.currency), type: item.data.type }]));
    for (const item of existing[0]) {
        restoredWallets.set(item.id, { currency: walletCurrency(item.data, liveCurrency), type: item.data.type });
    }
    const compatible = (id: string, expected?: CurrencyCode, type?: string) => {
        const wallet = restoredWallets.get(id);
        return wallet && (!expected || wallet.currency === expected) && (!type || wallet.type === type);
    };
    const available = Object.fromEntries(kinds.map((kind, index) => [kind,
        new Map(existing[index].map(item => [item.id, item.data]))])) as Record<Kind, Map<string, DocumentData>>;
    let unavailable = 0;
    let duplicates = 0;
    const records = Object.fromEntries(kinds.map((kind, index) => [kind, content.records[kind].filter(item => {
        if (known[index].has(item.id)) { duplicates++; return false; }
        if ((kind === "transactions" && !compatible(item.data.accountId, item.data.currency)) ||
            (kind === "recurrences" && !compatible(item.data.walletId, item.data.currency)) ||
            ((kind === "paymentMethods" || kind === "paymentTags" || kind === "statementMatches") &&
                !compatible(item.data.walletId, item.data.currency)) ||
            (kind === "cardStatements" && !compatible(item.data.walletId, item.data.currency, "credit")) ||
            (kind === "paymentTags" && available.transactions.get(item.id)?.accountId !== item.data.walletId) ||
            (kind === "investmentPositions" && !compatible(item.data.brokerId, item.data.currency, "broker")) ||
            (kind === "investmentEvents" && (available.investmentPositions.get(item.data.positionId)?.brokerId !== item.data.brokerId ||
                !compatible(item.data.walletId, item.data.currency, item.data.kind === "dividend" ? undefined : "broker"))) ||
            (kind === "walletTransfers" && (!compatible(item.data.sourceId, item.data.sourceCurrency) ||
                !compatible(item.data.destinationId, item.data.destinationCurrency) ||
                (!!item.data.statementId && available.cardStatements.get(item.data.statementId)?.walletId !== item.data.destinationId))) ||
            (kind === "statementMatches" && !restoreMatchHasMovement(item.data, available))) {
            unavailable++;
            return false;
        }
        available[kind].set(item.id, item.data);
        return true;
    })])) as Backup["records"];
    const localCategories = new Set(useCategoryStore.getState().customCategories.map(item => item.id));
    const categories = content.categories.filter(item => !localCategories.has(item.id));
    duplicates += content.categories.length - categories.length;
    const additions = kinds.reduce((total, kind) => total + records[kind].length, categories.length);
    return { records, categories, unavailable, duplicates, additions, outsideScope: content.outsideScope ?? 0 };
}

function restoreMatchHasMovement(match: DocumentData, available: Record<Kind, Map<string, DocumentData>>) {
    const key: string = match.ledgerKey;
    if (key.startsWith("transaction_")) {
        const row = available.transactions.get(key.slice("transaction_".length));
        return !!row && row.accountId === match.walletId && !isSharedBackupTransaction(row);
    }
    if (key.startsWith("investment_")) return available.investmentEvents.get(key.slice("investment_".length))?.walletId === match.walletId;
    const reversal = key.startsWith("transfer-reversal_");
    if (!reversal && !key.startsWith("transfer_")) return false;
    const transfer = available.walletTransfers.get(key.slice(reversal ? "transfer-reversal_".length : "transfer_".length));
    return transfer && (!reversal || transfer.reversedAt) && (transfer.sourceId === match.walletId || transfer.destinationId === match.walletId);
}

export async function restoreBackup(uid: string, content: Backup) {
    const pending = await previewRestore(uid, content);
    const restoreWriteId = doc(collection(db, "accounts")).id;
    let restored = 0;
    for (const kind of kinds) {
        const target = recordsCollection(uid, kind);
        const rows = pending.records[kind];
        const batchSize = ["walletTransfers", "cardStatements", "paymentTags"].includes(kind) ? 10 : 100;
        for (let index = 0; index < rows.length; index += batchSize) {
            assertUser(uid);
            let slice = rows.slice(index, index + batchSize);
            if (kind !== "accounts" && kind !== "transactions") {
                restored += await runTransaction(db, async transaction => {
                    assertUser(uid);
                    const refs = slice.map(item => doc(target, item.id));
                    const current = await Promise.all(refs.map(ref => transaction.get(ref)));
                    let inserted = 0;
                    assertUser(uid);
                    for (const [i, item] of slice.entries()) {
                        if (current[i].exists()) continue;
                        transaction.set(refs[i], { ...item.data, restoreWriteId });
                        inserted++;
                    }
                    return inserted;
                });
                continue;
            }
            while (slice.length) {
                assertUser(uid);
                const batch = writeBatch(db);
                for (const item of slice) batch.set(doc(target, item.id), { ...item.data, restoreWriteId });
                try {
                    await batch.commit();
                    restored += slice.length;
                    break;
                } catch (error) {
                    if ((error as { code?: string }).code !== "permission-denied") throw error;
                    // Top-level records enforce create-only restore writes through their rules.
                    // A concurrent import can create an ID between preview and commit.
                    const existing = new Set((await readRecords(uid, kind)).map(item => item.id));
                    const missing = slice.filter(item => !existing.has(item.id));
                    if (missing.length === slice.length) throw error;
                    slice = missing;
                }
            }
        }
    }
    assertUser(uid);
    useCategoryStore.setState(state => {
        const byId = new Map(state.customCategories.map(item => [item.id, item]));
        for (const item of pending.categories) {
            if (byId.has(item.id)) continue;
            byId.set(item.id, item);
            restored++;
        }
        return { customCategories: [...byId.values()] };
    });
    return restored;
}

export async function previewCsv(uid: string, walletId: string, entries: CsvEntry[]) {
    assertUser(uid);
    const [existing, wallet] = await Promise.all([readRecords(uid, "transactions"), getDocFromServer(doc(db, "accounts", walletId))]);
    assertUser(uid);
    if (wallet.data()?.userId !== uid || wallet.data()?.type === "broker") throw new Error("Choose an available spending account.");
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

export async function importCsv(uid: string, walletId: string, entries: CsvEntry[], expectedCurrency: CurrencyCode) {
    const fresh = await previewCsv(uid, walletId, entries);
    if (fresh.currency !== expectedCurrency) throw new Error("The account currency changed. Preview the CSV again.");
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
            assertUser(uid);
            const [wallet, ...markers] = await Promise.all([transaction.get(target), ...slice.map(row => transaction.get(row.marker))]);
            assertUser(uid);
            if (!wallet.exists() || wallet.data().userId !== uid || wallet.data().type === "broker") throw new Error("Choose an available spending account.");
            if (walletCurrency(wallet.data(), useSettingsStore.getState().currency) !== expectedCurrency) {
                throw new Error("The account currency changed. Preview the CSV again.");
            }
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
