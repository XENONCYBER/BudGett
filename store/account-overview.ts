import type { Account } from "./account-store";
import { walletCurrency, type CurrencyCode } from "./currency";
import type { CardStatement } from "./finance-accounts";
import { investmentValueMinor } from "./investment-math";
import type { InvestmentPosition } from "./investments";

export const accountTypeLabels: Record<Account["type"], string> = {
    bank: "Bank account", cash: "Cash", upi: "UPI wallet",
    credit: "Credit card", broker: "Broker account", custom: "Other wallet",
};

export function remainingStatement(statement: Pick<CardStatement, "amount" | "paidMinor">) {
    return Math.max(0, Math.round(statement.amount * 100) - (statement.paidMinor || 0)) / 100;
}

export function unpaidStatements(statements: readonly CardStatement[]) {
    return statements.filter(item => remainingStatement(item) > 0)
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.id.localeCompare(b.id));
}

type Summary = { cash: number; debt: number; cardCredit: number; broker: number; holdings: number; incomplete: boolean };

export function summarizeBalances(accounts: readonly Account[], positions: readonly InvestmentPosition[], fallback: CurrencyCode) {
    const summary = new Map<CurrencyCode, Summary>();
    function get(code: CurrencyCode) {
        const existing = summary.get(code);
        if (existing) return existing;
        const row: Summary = { cash: 0, debt: 0, cardCredit: 0, broker: 0, holdings: 0, incomplete: false };
        summary.set(code, row);
        return row;
    }

    for (const wallet of accounts) {
        const row = get(walletCurrency(wallet, fallback));
        const balance = wallet.balance;
        if (!Number.isFinite(balance)) {
            row.incomplete = true;
            continue;
        }
        if (wallet.type === "credit") {
            row.debt += Math.max(0, -balance);
            row.cardCredit += Math.max(0, balance);
        } else if (wallet.type === "broker") {
            row.broker += balance;
        } else {
            row.cash += balance;
        }
    }
    for (const holding of positions) {
        const row = get(walletCurrency(holding, fallback));
        try {
            row.holdings += investmentValueMinor(holding.units, holding.price) / 100;
        } catch {
            row.incomplete = true;
        }
    }
    return summary;
}

export function estimatedNetWorth(summary: Summary) {
    return summary.cash + summary.broker + summary.holdings + summary.cardCredit - summary.debt;
}
