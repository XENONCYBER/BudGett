import { entryCurrency, type CurrencyCode } from "./currency";
import { dateForDay, dayKey } from "./planner-dates";
import type { Transaction } from "./transaction-store";

export type ReportFlow = "incoming" | "outgoing";
export type ReportRange = { start?: Date; end?: Date };
export type ReportPeriod = "month" | "week" | "rollingMonth" | "threeMonths" | "sixMonths" | "year" | "all" | "custom";

export function reportRange(period: ReportPeriod, today: string, custom?: { from: string; to: string }): ReportRange {
    const end = dateForDay(period === "custom" && custom ? custom.to : today);
    end.setHours(23, 59, 59, 999);
    if (period === "all") return { end };

    const start = dateForDay(period === "custom" && custom ? custom.from : today);
    if (period === "month") start.setDate(1);
    if (period === "week") start.setDate(start.getDate() - 6);
    const months = period === "rollingMonth" ? 1 : period === "threeMonths" ? 3 : period === "sixMonths" ? 6 : period === "year" ? 12 : 0;
    if (months) {
        const day = start.getDate();
        start.setDate(1);
        start.setMonth(start.getMonth() - months);
        const last = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
        start.setDate(Math.min(day, last));
    }
    start.setHours(0, 0, 0, 0);
    return { start, end };
}

export function reportEntries(entries: readonly Transaction[], scope: ReportRange & {
    flow: ReportFlow;
    currency: CurrencyCode;
    fallback: CurrencyCode;
    wallets: ReadonlyMap<string, { currency?: unknown }>;
    owner?: string;
}) {
    return entries.filter(entry => {
        if (scope.owner && entry.createdBy !== scope.owner) return false;
        if (!Number.isFinite(entry.amount) || entry.amount === 0 || !Number.isFinite(entry.date.getTime())) return false;
        if ((scope.start && entry.date < scope.start) || (scope.end && entry.date > scope.end)) return false;
        if (entryCurrency(entry, scope.wallets, scope.fallback) !== scope.currency) return false;
        const spending = entry.type === "expense" || entry.amount < 0;
        return spending === (scope.flow === "outgoing");
    });
}

export const reportCategory = (entry: Pick<Transaction, "category">) => entry.category || "other";

export function categoryBreakdown(entries: readonly Transaction[]) {
    const categories = new Map<string, number>();
    let total = 0;
    for (const entry of entries) {
        const amount = Math.abs(entry.amount);
        const key = reportCategory(entry);
        categories.set(key, (categories.get(key) ?? 0) + amount);
        total += amount;
    }
    return {
        total,
        categories: [...categories].map(([key, amount]) => ({ key, amount, share: amount / total }))
            .sort((a, b) => b.amount - a.amount || a.key.localeCompare(b.key)),
    };
}

export function reportTrend(entries: readonly Transaction[], range: ReportRange, complete: boolean) {
    const firstEntry = entries.reduce<Date | undefined>((first, entry) => !first || entry.date < first ? entry.date : first, undefined);
    const start = range.start ?? firstEntry;
    const end = range.end;
    if (!start || !end || !entries.length || end < start) return [];
    const days = (end.getTime() - start.getTime()) / 86400000;
    const step = days < 32 ? "day" : days <= 730 ? "month" : "year";
    const bucketDate = (date: Date) => new Date(date.getFullYear(), step === "year" ? 0 : date.getMonth(),
        step === "day" ? date.getDate() : 1, 12);
    const labels: Intl.DateTimeFormatOptions = step === "day" ? { month: "short", day: "numeric" } :
        step === "month" ? { month: "short", year: "numeric" } : { year: "numeric" };
    const buckets = new Map<string, { key: string; label: string; amount: number }>();
    const add = (date: Date, value: number) => {
        const key = dayKey(date);
        const bucket = buckets.get(key);
        if (bucket) bucket.amount += value;
        else buckets.set(key, { key, label: date.toLocaleDateString(undefined, labels), amount: value });
    };
    if (complete) {
        const cursor = bucketDate(start);
        const last = bucketDate(end);
        while (cursor <= last) {
            add(cursor, 0);
            if (step === "day") cursor.setDate(cursor.getDate() + 1);
            else if (step === "month") cursor.setMonth(cursor.getMonth() + 1);
            else cursor.setFullYear(cursor.getFullYear() + 1);
        }
    }
    for (const entry of entries) add(bucketDate(entry.date), Math.abs(entry.amount));
    return [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
}
