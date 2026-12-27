export function dayKey(date: Date): string {
    return [String(date.getFullYear()).padStart(4, "0"), String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")].join("-");
}

export function dateForDay(key: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) throw new Error("Enter a date as YYYY-MM-DD.");
    const [year, month, day] = key.split("-").map(Number);
    const date = new Date(year, month - 1, day, 12);
    if (year < 1900 || dayKey(date) !== key) throw new Error("Enter a valid date.");
    return date;
}

export type Frequency = "weekly" | "monthly" | "yearly";

export function nextOccurrence(key: string, frequency: Frequency, anchorDay: number): string {
    const date = dateForDay(key);
    if (frequency === "weekly") {
        date.setDate(date.getDate() + 7);
        return dayKey(date);
    }
    if (!(anchorDay >= 1 && anchorDay <= 31 && Number.isInteger(anchorDay))) throw new Error("Invalid recurrence day.");
    const month = date.getMonth() + (frequency === "monthly" ? 1 : 12);
    const days = new Date(date.getFullYear(), month + 1, 0).getDate();
    return dayKey(new Date(date.getFullYear(), month, Math.min(days, anchorDay)));
}

export function formatDay(key: string): string {
    const date = new Date(`${key}T12:00:00`);
    if (!Number.isFinite(date.getTime())) return key;
    return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
