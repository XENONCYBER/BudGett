export const CURRENCIES = {
    INR: { code: "INR", symbol: "₹", name: "Indian Rupee", locale: "en-IN" },
    USD: { code: "USD", symbol: "$", name: "US Dollar", locale: "en-US" },
    EUR: { code: "EUR", symbol: "€", name: "Euro", locale: "de-DE" },
    GBP: { code: "GBP", symbol: "£", name: "British Pound", locale: "en-GB" },
    AED: { code: "AED", symbol: "د.إ", name: "UAE Dirham", locale: "en-AE" },
    AUD: { code: "AUD", symbol: "A$", name: "Australian Dollar", locale: "en-AU" },
    CAD: { code: "CAD", symbol: "C$", name: "Canadian Dollar", locale: "en-CA" },
    CHF: { code: "CHF", symbol: "CHF", name: "Swiss Franc", locale: "de-CH" },
    CNY: { code: "CNY", symbol: "¥", name: "Chinese Yuan", locale: "zh-CN" },
    HKD: { code: "HKD", symbol: "HK$", name: "Hong Kong Dollar", locale: "en-HK" },
    IDR: { code: "IDR", symbol: "Rp", name: "Indonesian Rupiah", locale: "id-ID" },
    JPY: { code: "JPY", symbol: "¥", name: "Japanese Yen", locale: "ja-JP" },
    KRW: { code: "KRW", symbol: "₩", name: "South Korean Won", locale: "ko-KR" },
    MYR: { code: "MYR", symbol: "RM", name: "Malaysian Ringgit", locale: "ms-MY" },
    NZD: { code: "NZD", symbol: "NZ$", name: "New Zealand Dollar", locale: "en-NZ" },
    PHP: { code: "PHP", symbol: "₱", name: "Philippine Peso", locale: "en-PH" },
    SAR: { code: "SAR", symbol: "SAR", name: "Saudi Riyal", locale: "en-SA" },
    SGD: { code: "SGD", symbol: "S$", name: "Singapore Dollar", locale: "en-SG" },
    THB: { code: "THB", symbol: "฿", name: "Thai Baht", locale: "th-TH" },
    TRY: { code: "TRY", symbol: "₺", name: "Turkish Lira", locale: "tr-TR" },
    VND: { code: "VND", symbol: "₫", name: "Vietnamese Dong", locale: "vi-VN" },
    ZAR: { code: "ZAR", symbol: "R", name: "South African Rand", locale: "en-ZA" },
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
