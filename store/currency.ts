export const CURRENCIES = {
    INR: { code: "INR", symbol: "₹", name: "Indian Rupee", locale: "en-IN" },
    USD: { code: "USD", symbol: "$", name: "US Dollar", locale: "en-US" },
    EUR: { code: "EUR", symbol: "€", name: "Euro", locale: "de-DE" },
    GBP: { code: "GBP", symbol: "£", name: "British Pound", locale: "en-GB" },
} as const;

export type CurrencyCode = keyof typeof CURRENCIES;

const formatters: Partial<Record<CurrencyCode, Intl.NumberFormat>> = {};

export function isCurrency(value: unknown): value is CurrencyCode {
    return typeof value === "string" && Object.hasOwn(CURRENCIES, value);
}

export function walletCurrency(wallet: { currency?: unknown } | undefined, fallback: CurrencyCode): CurrencyCode {
    return isCurrency(wallet?.currency) ? wallet.currency : fallback;
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
    const locale = CURRENCIES[currency].locale;
    formatters[currency] ??= new Intl.NumberFormat(locale, {
        style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 2,
    });
    return formatters[currency].format(amount);
}

export function formatCurrencyTotals(totals: ReadonlyMap<CurrencyCode, number>, fallback: CurrencyCode): string {
    return totals.size > 0
        ? [...totals].map(([currency, amount]) => formatMoney(amount, currency)).join("  ·  ")
        : formatMoney(0, fallback);
}

export function entryCurrency(
    entry: { currency?: unknown; accountId: string },
    accounts: ReadonlyMap<string, { currency?: unknown }>,
    fallback: CurrencyCode,
): CurrencyCode {
    return walletCurrency(entry, walletCurrency(accounts.get(entry.accountId), fallback));
}
