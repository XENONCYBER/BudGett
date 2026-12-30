// Financial values remain in the existing Firestore numeric units.
export function requireAmount(value: number, positive = false): number {
    if (!Number.isFinite(value) || (positive && value <= 0)) {
        throw new Error("Enter a valid amount");
    }
    return value;
}

export function contactContribution(entry: {
    type?: string;
    amount: number;
    settled?: boolean;
}): number {
    if (entry.settled) return 0;
    const amount = Math.abs(requireAmount(entry.amount));
    return (entry.type ? entry.type === "gave" : entry.amount >= 0) ? amount : -amount;
}

export function accountDeltas(
    before: { accountId: string; amount: number },
    after: { accountId: string; amount: number }
): Map<string, number> {
    const deltas = new Map<string, number>();
    deltas.set(before.accountId, -requireAmount(before.amount));
    deltas.set(after.accountId, (deltas.get(after.accountId) ?? 0) + requireAmount(after.amount));
    return new Map([...deltas].filter(([, value]) => value !== 0));
}

export function uniqueIds(ids: string[]): string[] {
    return [...new Set(ids)];
}

// Assign leftover minor units in a stable order, with the payer first.
export function equalShares(total: number, count: number): number[] {
    if (!Number.isFinite(total) || total < 0 || !Number.isInteger(count) || count < 1) {
        throw new Error("Invalid split");
    }
    const minor = Math.round(total * 100);
    const base = Math.floor(minor / count);
    const remainder = minor % count;
    return Array.from({ length: count }, (_, i) => (base + (i < remainder ? 1 : 0)) / 100);
}

export function requireMoney(value: number, positive = false): number {
    requireAmount(value, positive);
    const minor = Math.round(value * 100);
    if (!Number.isSafeInteger(minor) || Math.abs(value * 100 - minor) > 0.0000001) {
        throw new Error("Use an amount with at most two decimal places");
    }
    return value;
}

export function parseMoneyInput(text: string): number | undefined {
    const amount = text.trim();
    if (!/^(?:\d+(?:[.,]\d{0,2})?|[.,]\d{1,2})$/.test(amount)) return undefined;
    const value = Number(amount.replace(",", "."));
    try {
        return requireMoney(value);
    } catch {
        return undefined;
    }
}

export function parseExchangeRate(text: string): number | undefined {
    if (!/^(?:\d+(?:[.,]\d{0,10})?|[.,]\d{1,10})$/.test(text.trim())) return undefined;
    const rate = Number(text.trim().replace(",", "."));
    return Number.isFinite(rate) && rate > 0 ? rate : undefined;
}

export function convertTravelAmount(amount: number, rate: number): number | undefined {
    const sourceCents = Math.round(amount * 100);
    if (!Number.isSafeInteger(sourceCents) || sourceCents <= 0 || !(rate > 0 && rate <= Number.MAX_SAFE_INTEGER)) return undefined;
    // The rate accepts up to ten decimals. Round in minor units without binary half-cent drift.
    const scale = BigInt(10_000_000_000);
    const scaledRate = BigInt(rate.toFixed(10).replace(".", ""));
    const cents = Number((BigInt(sourceCents) * scaledRate + scale / BigInt(2)) / scale);
    return Number.isSafeInteger(cents) && cents > 0 ? cents / 100 : undefined;
}

export function remainingSplitAmount(total: number, shares: readonly number[]) {
    return (Math.round(total * 100) - shares.reduce((sum, value) => sum + Math.round(value * 100), 0)) / 100;
}
