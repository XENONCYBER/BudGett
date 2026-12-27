import type { Settlement, Transaction } from "./transaction-store";

type FilterType = "all" | "expenses" | "income" | "settlements";
export type TimePeriod = "all" | "today" | "week" | "month" | "year" | "custom";

interface DateRange {
  start: Date | null;
  end: Date | null;
}

export interface ActivityFilters {
  type: FilterType;
  timePeriod: TimePeriod;
  dateRange: DateRange;
  categories: string[];
  accountId: string;
  minAmount: number | null;
  maxAmount: number | null;
}

export const defaultActivityFilters: ActivityFilters = {
  type: "all",
  dateRange: { start: null, end: null },
  timePeriod: "all",
  categories: [],
  accountId: "",
  minAmount: null,
  maxAmount: null,
};

export function getDateRange(period: TimePeriod, customRange: DateRange): DateRange {
  const now = new Date();
  const start = new Date();

  switch (period) {
    case "today":
      start.setHours(0, 0, 0, 0);
      return { start, end: now };
    case "week":
      start.setDate(now.getDate() - 7);
      return { start, end: now };
    case "month":
      start.setMonth(now.getMonth() - 1);
      return { start, end: now };
    case "year":
      start.setFullYear(now.getFullYear() - 1);
      return { start, end: now };
    case "custom":
      return customRange;
    default:
      return { start: null, end: null };
  }
}

export function filterActivity(transactions: Transaction[], settlements: Settlement[], filters: ActivityFilters,
  searchQuery: string, categoryNames: ReadonlyMap<string, string>, month?: Date) {
  // Combine transactions and settlements
  let allActivity = [
    ...transactions.map((t) => ({
      ...t,
      activityType: "transaction" as const,
      isExpense: t.amount < 0 || t.type === "expense",
    })),
    ...settlements.map((s) => ({
      ...s,
      activityType: "settlement" as const,
      date: s.timestamp,
      title: `Settlement with ${s.receiverName || "friend"}`,
      category: "other",
      isExpense: false,
    })),
  ];

  // Filter by type
  if (filters.type !== "all") {
    allActivity = allActivity.filter((item) => {
      if (filters.type === "expenses")
        return item.activityType === "transaction" && item.isExpense;
      if (filters.type === "income")
        return item.activityType === "transaction" && !item.isExpense;
      if (filters.type === "settlements")
        return item.activityType === "settlement";
      return true;
    });
  }

  if (month) {
    const start = new Date(month.getFullYear(), month.getMonth(), 1);
    const end = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    allActivity = allActivity.filter(item => item.date >= start && item.date < end);
  }

  // Relative and custom filters apply to both export scopes.
  const dateRange = getDateRange(filters.timePeriod, filters.dateRange);
  if (dateRange.start || dateRange.end) {
    allActivity = allActivity.filter((item) => {
      const itemDate = new Date(item.date);
      if (dateRange.start && itemDate < dateRange.start) return false;
      if (dateRange.end && itemDate > dateRange.end) return false;
      return true;
    });
  }

  // Filter by categories
  if (filters.categories.length > 0) {
    allActivity = allActivity.filter((item) => {
      if (item.activityType === "settlement") return true;
      return filters.categories.includes(item.category);
    });
  }

  if (filters.accountId) {
    allActivity = allActivity.filter(item => item.accountId === filters.accountId);
  }

  // Filter by amount range
  if (filters.minAmount !== null || filters.maxAmount !== null) {
    allActivity = allActivity.filter((item) => {
      const amount = Math.abs(item.amount);
      if (filters.minAmount !== null && amount < filters.minAmount)
        return false;
      if (filters.maxAmount !== null && amount > filters.maxAmount)
        return false;
      return true;
    });
  }

  // Filter by search query
  if (searchQuery.trim()) {
    const query = searchQuery.trim().toLowerCase();
    allActivity = allActivity.filter((item) => {
      const title = item.title?.toLowerCase() || "";
      const category =
        item.activityType === "transaction"
          ? (categoryNames.get(item.category) ?? "").toLowerCase()
          : "";
      return title.includes(query) || category.includes(query);
    });
  }

  // Sort by date
  return allActivity.sort(
    (a, b) => b.date.getTime() - a.date.getTime()
  );
}

