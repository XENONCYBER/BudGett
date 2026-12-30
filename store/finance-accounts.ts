import { auth, db } from "@/config/firebase";
import { collection, doc, getDocFromServer, onSnapshot, orderBy, query, runTransaction, limit } from "firebase/firestore";
import { walletCurrency, type CurrencyCode } from "./currency";
import { requireMoney } from "./ledger-math";
import { dateForDay } from "./planner-dates";
import { useEffect, useState } from "react";
import { useSettingsStore } from "./settings-store";

export type PaymentMethod = { id: string; walletId: string; label: string; kind: "upi" | "debit"; lastFour?: string; archived?: boolean };

export function paymentMethodLabel(method: { label: string; lastFour?: string }) {
    return /^\d{4}$/.test(method.lastFour ?? "") ? `${method.label} · •••• ${method.lastFour}` : method.label;
}
export type CardStatement = {
    id: string;
    walletId: string;
    opensOn?: string;
    closedOn: string;
    dueOn: string;
    amount: number;
    minimum?: number;
    paidMinor: number;
    currency: CurrencyCode;
};

type FinanceSection = "paymentMethods" | "paymentTags" | "cardStatements" | "investmentPositions" | "investmentEvents" | "walletTransfers" | "statementMatches";
export type FinanceResult<T> = { uid: string; items: T[]; fromCache: boolean; error?: string };

export function financeCollection(uid: string, section: FinanceSection) {
    return collection(db, "users", uid, section);
}

export function useFinanceRecords<T>(uid: string | undefined, section: FinanceSection, recent?: number) {
    const [result, setResult] = useState<FinanceResult<T>>();
    useEffect(() => {
        if (!uid) return;
        const collectionRef = financeCollection(uid, section);
        const source = recent ? query(collectionRef, orderBy("postedAt", "desc"), limit(recent)) : collectionRef;
        let first = true;
        return onSnapshot(source, { includeMetadataChanges: true }, snapshot => {
            const changed = first || snapshot.docChanges().length > 0;
            first = false;
            const fromCache = snapshot.metadata.fromCache;
            setResult(previous => {
                if (!changed && previous?.uid === uid && !previous.error) {
                    return previous.fromCache === fromCache ? previous : { ...previous, fromCache };
                }
                return { uid, fromCache, items: snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as T) };
            });
        }, () => setResult({ uid, items: [], fromCache: true, error: "Could not load these records. Check your connection." }));
    }, [uid, section, recent]);
    return result && result.uid === uid ? result : undefined;
}

export function financeUser(uid: string) {
    if (auth.currentUser?.uid !== uid) throw new Error("Sign in to continue.");
}

export { remainingStatement } from "./account-overview";

export function canLinkMethod(wallet: { type?: unknown }) {
    return wallet.type === "bank" || wallet.type === "upi" || wallet.type === "custom";
}

export async function savePaymentMethod(uid: string, input: Omit<PaymentMethod, "id" | "archived">, existing?: PaymentMethod) {
    financeUser(uid);
    const label = input.label.trim();
    if (!label || label.length > 50 || /\d{5,}/.test(label) || label.replace(/\D/g, "").length >= 12) {
        throw new Error("Use a short nickname without a card number.");
    }
    if (input.kind !== "upi" && input.kind !== "debit") throw new Error("Choose UPI or debit card.");
    if (input.lastFour && (input.kind !== "debit" || !/^\d{4}$/.test(input.lastFour))) {
        throw new Error("Enter only the last four digits.");
    }
    const ref = existing ? doc(financeCollection(uid, "paymentMethods"), existing.id) : doc(financeCollection(uid, "paymentMethods"));
    await runTransaction(db, async transaction => {
        const walletRef = doc(db, "accounts", input.walletId);
        const wallet = (await transaction.get(walletRef)).data();
        if (!wallet || wallet.userId !== uid || !canLinkMethod(wallet)) throw new Error("Choose a bank wallet.");
        if (existing) {
            const current = (await transaction.get(ref)).data();
            if (!current || current.archived || current.walletId !== input.walletId || current.kind !== input.kind) {
                throw new Error("Create a new method to link it to a different wallet.");
            }
        }
        transaction.set(ref, { walletId: input.walletId, kind: input.kind, label, lastFour: input.lastFour ?? "", archived: false }, { merge: true });
        transaction.update(walletRef, { hasFinanceRecords: true });
    });
}

export async function archivePaymentMethod(uid: string, id: string) {
    financeUser(uid);
    const ref = doc(financeCollection(uid, "paymentMethods"), id);
    await runTransaction(db, async transaction => {
        if ((await transaction.get(ref)).exists()) transaction.update(ref, { archived: true });
    });
}

type StatementInput = Omit<CardStatement, "id" | "currency" | "paidMinor">;

export async function saveCardStatement(uid: string, input: StatementInput, existing?: CardStatement) {
    financeUser(uid);
    requireMoney(input.amount, true);
    if (input.opensOn && dateForDay(input.opensOn) > dateForDay(input.closedOn)) {
        throw new Error("The billing period must start on or before the closing date.");
    }
    if (dateForDay(input.dueOn) <= dateForDay(input.closedOn)) throw new Error("The due date must follow the statement closing date.");
    if (input.minimum !== undefined && (requireMoney(input.minimum) < 0 || input.minimum > input.amount)) {
        throw new Error("The minimum due must fit within the statement balance.");
    }
    if (existing && (existing.walletId !== input.walletId || existing.closedOn !== input.closedOn)) {
        throw new Error("Create a new statement for a different closing date.");
    }
    const fallback = useSettingsStore.getState().currency;
    const ref = doc(financeCollection(uid, "cardStatements"), existing?.id ?? input.walletId + "_" + input.closedOn);
    await runTransaction(db, async transaction => {
        const walletRef = doc(db, "accounts", input.walletId);
        const [statement, account] = await Promise.all([transaction.get(ref), transaction.get(walletRef)]);
        const wallet = account.data();
        if (!wallet || wallet.type !== "credit" || wallet.userId !== uid) throw new Error("Choose one of your credit cards.");
        const previous = statement.data() as CardStatement | undefined;
        if (!existing && previous) throw new Error("A statement already exists for this card and closing date.");
        if (existing && (!previous || previous.walletId !== existing.walletId ||
            previous.closedOn !== existing.closedOn || previous.amount !== existing.amount ||
            previous.minimum !== existing.minimum || previous.dueOn !== existing.dueOn ||
            (previous.opensOn ?? "") !== (existing.opensOn ?? ""))) {
            throw new Error("This statement changed. Reopen it before editing.");
        }
        const currency = walletCurrency(wallet, fallback);
        transaction.set(ref, {
            walletId: input.walletId, currency, opensOn: input.opensOn ?? "", closedOn: input.closedOn, dueOn: input.dueOn,
            amount: input.amount, minimum: input.minimum ?? 0, paidMinor: previous?.paidMinor ?? 0,
        }, { merge: true });
        transaction.update(walletRef, { currency, hasFinanceRecords: true });
    });
}

export async function removeCardStatement(uid: string, id: string) {
    financeUser(uid);
    const ref = doc(financeCollection(uid, "cardStatements"), id);
    await runTransaction(db, async transaction => {
        const statement = (await transaction.get(ref)).data();
        if (!statement) return;
        if (statement.paidMinor > 0) throw new Error("This statement has recorded payments.");
        transaction.delete(ref);
    });
}

export async function getCardStatement(uid: string, id: string) {
    financeUser(uid);
    const snapshot = await getDocFromServer(doc(financeCollection(uid, "cardStatements"), id));
    if (!snapshot.exists()) throw new Error("Statement unavailable.");
    return { ...snapshot.data() as Omit<CardStatement, "id">, id };
}
