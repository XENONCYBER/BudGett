import { db } from "@/config/firebase";
import { doc, getDocFromServer, increment, runTransaction } from "firebase/firestore";
import { walletCurrency, type CurrencyCode } from "./currency";
import { financeCollection, financeUser } from "./finance-accounts";
import { basisForSale, investmentUnits, investmentValueMinor } from "./investment-math";
import { requireMoney } from "./ledger-math";
import { useSettingsStore } from "./settings-store";
import type { Transfer } from "./wallet-transfers";

export type InvestmentPosition = {
    id: string;
    brokerId: string;
    symbol: string;
    name: string;
    currency: CurrencyCode;
    units: number;
    basisMinor: number;
    price: number;
    pricedAt: string;
    realizedMinor: number;
    dividendsMinor: number;
};

export type InvestmentEvent = {
    id: string;
    positionId: string;
    brokerId: string;
    kind: "opening" | "buy" | "sell" | "dividend";
    symbol: string;
    walletId: string;
    units: number;
    amountMinor: number;
    realizedMinor: number;
    currency: CurrencyCode;
    postedAt: string;
};

export function positionKey(brokerId: string, symbol: string) {
    return `${brokerId}:${encodeURIComponent(symbol.trim().toUpperCase())}`;
}

export function newInvestmentEventId(uid: string) {
    return doc(financeCollection(uid, "investmentEvents")).id;
}

type PositionInput = { brokerId: string; symbol: string; name: string; quantity: number; cost: number; price: number };

export async function addOpeningPosition(uid: string, input: PositionInput) {
    financeUser(uid);
    const { brokerId, quantity, price } = input;
    const symbol = input.symbol.trim().toUpperCase();
    const name = input.name.trim();
    if (!/^[A-Z0-9 ._&-]{1,24}$/.test(symbol) || !name || name.length > 70) {
        throw new Error("Enter a name and short symbol for this investment.");
    }
    const basisMinor = Math.round(requireMoney(input.cost) * 100);
    if (basisMinor < 0) throw new Error("Enter a nonnegative total cost basis.");
    const units = quantity === 0 && basisMinor === 0 ? 0 : investmentUnits(quantity);
    investmentValueMinor(units, price);
    const ref = doc(financeCollection(uid, "investmentPositions"), positionKey(brokerId, symbol));
    const broker = doc(db, "accounts", brokerId);
    const fallback = useSettingsStore.getState().currency;
    const pricedAt = new Date().toISOString();
    const position = {
        brokerId, symbol, name, units, basisMinor, price, pricedAt, realizedMinor: 0, dividendsMinor: 0,
    };
    await runTransaction(db, async transaction => {
        const [wallet, snapshot] = await Promise.all([transaction.get(broker), transaction.get(ref)]);
        const data = wallet.data();
        if (!data || data.type !== "broker" || data.userId !== uid) throw new Error("Choose an investment account.");
        const previous = snapshot.data();
        if (previous) {
            if (previous.units === units && previous.basisMinor === basisMinor && previous.price === price && previous.name === name) return;
            throw new Error("This symbol is already in the account. Open the holding to add a trade.");
        }
        const currency = walletCurrency(data, fallback);
        transaction.set(ref, { ...position, currency });
        transaction.update(broker, { hasFinanceRecords: true, currency });
    });
}

export async function updateInvestmentPrice(uid: string, positionId: string, price: number,
    expected?: Pick<InvestmentPosition, "price" | "units">) {
    financeUser(uid);
    const ref = doc(financeCollection(uid, "investmentPositions"), positionId);
    const pricedAt = new Date().toISOString();
    await runTransaction(db, async transaction => {
        const snapshot = (await transaction.get(ref)).data();
        if (!snapshot) throw new Error("Holding unavailable.");
        if (expected && (!Object.is(snapshot.price, expected.price) || snapshot.units !== expected.units)) {
            throw new Error("The holding changed. Review the latest value before pricing it.");
        }
        investmentValueMinor(snapshot.units, price);
        transaction.update(ref, { price, pricedAt });
    });
}

type EventInput = {
    positionId: string; kind: "buy" | "sell" | "dividend"; quantity: number; amount: number; walletId?: string;
};

export async function bookInvestmentEvent(uid: string, eventId: string, input: EventInput,
    expected?: Pick<InvestmentPosition, "units" | "basisMinor">) {
    financeUser(uid);
    const { kind, positionId } = input;
    if (!["buy", "sell", "dividend"].includes(kind)) throw new Error("Invalid investment activity.");
    const units = kind === "dividend" ? 0 : investmentUnits(input.quantity);
    const amountMinor = Math.round(requireMoney(input.amount, true) * 100);
    const positionRef = doc(financeCollection(uid, "investmentPositions"), positionId);
    const eventRef = doc(financeCollection(uid, "investmentEvents"), eventId);
    const signature = JSON.stringify([positionId, kind, units, amountMinor, input.walletId ?? ""]);
    const fallback = useSettingsStore.getState().currency;
    const postedAt = new Date().toISOString();
    try {
        await runTransaction(db, async transaction => {
            const [holdingSnapshot, event] = await Promise.all([transaction.get(positionRef), transaction.get(eventRef)]);
            if (event.exists()) {
                if (event.get("signature") === signature) return;
                throw new Error("This activity was recorded with different details.");
            }
            const holding = holdingSnapshot.data() as InvestmentPosition | undefined;
            if (!holding) throw new Error("Holding unavailable.");
            if (expected && (holding.units !== expected.units || holding.basisMinor !== expected.basisMinor)) {
                throw new Error("The holding changed. Review it before recording activity.");
            }
            const walletId = kind === "dividend" && input.walletId ? input.walletId : holding.brokerId;
            const walletRef = doc(db, "accounts", walletId);
            const wallet = (await transaction.get(walletRef)).data();
            if (!wallet || wallet.userId !== uid || wallet.type === "credit" ||
                (kind !== "dividend" && wallet.type !== "broker") ||
                walletCurrency(wallet, fallback) !== holding.currency) {
                throw new Error(`Choose a ${holding.currency} cash or investment account.`);
            }
            if (kind === "buy" && Math.round(wallet.balance * 100) < amountMinor) {
                throw new Error("Record the cash transfer into this investment account first.");
            }
            const costSold = kind === "sell" ? basisForSale(holding.units, holding.basisMinor, units) : 0;
            const realizedMinor = kind === "sell" ? amountMinor - costSold : 0;
            const nextUnits = holding.units + (kind === "buy" ? units : kind === "sell" ? -units : 0);
            if (!Number.isSafeInteger(nextUnits)) throw new Error("This holding quantity is too large.");
            investmentValueMinor(nextUnits, holding.price);
            transaction.update(positionRef, {
                units: nextUnits,
                basisMinor: increment(kind === "buy" ? amountMinor : -costSold),
                realizedMinor: increment(realizedMinor),
                dividendsMinor: increment(kind === "dividend" ? amountMinor : 0),
            });
            transaction.update(walletRef, {
                balance: increment((kind === "buy" ? -amountMinor : amountMinor) / 100),
                currency: holding.currency, hasFinanceRecords: true,
            });
            transaction.set(eventRef, {
                positionId, brokerId: holding.brokerId, kind, symbol: holding.symbol, walletId, units, amountMinor,
                realizedMinor, currency: holding.currency, postedAt, signature,
            });
        });
    } catch (error) {
        const saved = await getDocFromServer(eventRef).catch(() => undefined);
        if (saved?.data()?.signature !== signature) throw error;
    }
}

export function netInvestmentFunding(transfers: Transfer[], brokerIds: ReadonlySet<string>) {
    const result = new Map<CurrencyCode, number>();
    for (const transfer of transfers) {
        if (transfer.reversedAt) continue;
        const out = brokerIds.has(transfer.sourceId);
        const inBroker = brokerIds.has(transfer.destinationId);
        if (out === inBroker) continue;
        const currency = inBroker ? transfer.destinationCurrency : transfer.sourceCurrency;
        const amount = inBroker ? transfer.received : -transfer.sent;
        result.set(currency, (result.get(currency) ?? 0) + amount);
    }
    return result;
}
