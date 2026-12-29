type SpendingEntry = { category?: string; amount: number; date: Date };
type Limit = { category: string; amount: number };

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
