type SpendingEntry = { category?: string; amount: number; date: Date };
type Limit = { category: string; amount: number };

export function selectBudgetLimits<T extends Limit & { id: string; currency?: unknown }>(
  entries: readonly T[], currency: string, currencyFor: (entry: T) => string,
) {
  const result = new Map<string, T>();
  for (const entry of entries) {
    if (currencyFor(entry) !== currency || !Number.isFinite(entry.amount) || entry.amount <= 0) continue;
    if (!result.has(entry.category) || entry.id === `${currency}_${entry.category}`) result.set(entry.category, entry);
  }
  return result;
}

export function monthCashFlow(entries: readonly (SpendingEntry & { type: string })[], month: Date) {
  const year = month.getFullYear();
  const index = month.getMonth();
  const days = new Date(year, index + 1, 0).getDate();
  const daily = Array.from({ length: days }, () => ({ expense: 0, income: 0 }));
  let last = month.getDate();
  for (const item of entries) {
    if (!Number.isFinite(item.amount) || item.date.getFullYear() !== year || item.date.getMonth() !== index) continue;
    const day = item.date.getDate();
    daily[day - 1][item.amount < 0 || item.type === "expense" ? "expense" : "income"] += Math.round(Math.abs(item.amount) * 100);
    last = Math.max(last, day);
  }
  let expense = 0;
  let income = 0;
  const points = daily.slice(0, last).map(day => ({ expense: (expense += day.expense) / 100, income: (income += day.income) / 100 }));
  return { expense: expense / 100, income: income / 100, points };
}

export function budgetReport(limits: readonly Limit[], expenses: readonly SpendingEntry[], month: Date, now: Date) {
  const year = month.getFullYear();
  const index = month.getMonth();
  const days = new Date(year, index + 1, 0).getDate();
  const isCurrent = year === now.getFullYear() && index === now.getMonth();
  const isFuture = new Date(year, index, 1) > now;
  const daysRemaining = isCurrent ? days - now.getDate() + 1 : isFuture ? days : 0;
  const byCategory = new Map<string, number>();
  const byDay = Array<number>(days).fill(0);
  const minor = (value: number) => Math.round(value * 100);

  for (const entry of expenses) {
    if (entry.date.getFullYear() !== year || entry.date.getMonth() !== index) continue;
    const amount = minor(Math.abs(entry.amount));
    const category = entry.category || "other";
    byCategory.set(category, (byCategory.get(category) ?? 0) + amount);
    byDay[entry.date.getDate() - 1] += amount;
  }

  const planned = limits.reduce((sum, limit) => sum + minor(limit.amount), 0);
  const spent = byDay.reduce((sum, amount) => sum + amount, 0);
  const budgeted = new Set(limits.map(limit => limit.category));
  const unbudgeted = [...byCategory].reduce((sum, [category, amount]) => budgeted.has(category) ? sum : sum + amount, 0);
  const remaining = planned - spent;
  const daily = daysRemaining ? Math.floor(Math.max(0, remaining) / daysRemaining) / 100 : undefined;
  let cumulative = 0;

  return {
    planned: planned / 100,
    spent: spent / 100,
    unbudgeted: unbudgeted / 100,
    remaining: remaining / 100,
    daily,
    daysRemaining,
    pace: byDay.slice(0, isCurrent ? now.getDate() : isFuture ? 0 : days).map((value, i) => ({
      day: i + 1, amount: (cumulative += value) / 100,
    })),
    categories: limits.map(limit => ({
      ...limit,
      spent: (byCategory.get(limit.category) ?? 0) / 100,
      remaining: (minor(limit.amount) - (byCategory.get(limit.category) ?? 0)) / 100,
    })),
  };
}
