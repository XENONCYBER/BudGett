import { dateForDay, dayKey } from "./planner-dates";
import { requireMoney } from "./ledger-math";
import { isCurrency, type CurrencyCode } from "./currency";

export type CsvEntry = { day: string; title: string; amount: number; category: string; currency?: CurrencyCode };
export type DateOrder = "MDY" | "DMY";

export function isSharedBackupTransaction(data: { participants?: unknown; users?: unknown; createdBy?: unknown }) {
    return (Array.isArray(data.participants) && data.participants.length > 0) ||
        (Array.isArray(data.users) && data.users.some(user => user !== data.createdBy));
}

export function readCsv(text: string): string[][] {
    const input = text.replace(/^\uFEFF/, "");
    const rows: string[][] = [];
    let row: string[] = [];
    let field = "";
    let quoted = false;
    let closed = false;
    const finishField = () => { row.push(field); field = ""; closed = false; };
    const finishRow = () => {
        finishField();
        if (row.some(value => value.trim())) rows.push(row);
        row = [];
    };
    for (let index = 0; index < input.length; index++) {
        const char = input[index];
        if (quoted) {
            if (char === '"' && input[index + 1] === '"') { field += '"'; index++; }
            else if (char === '"') { quoted = false; closed = true; }
            else field += char;
        } else if (char === ",") finishField();
        else if (char === "\r" || char === "\n") {
            if (char === "\r" && input[index + 1] === "\n") index++;
            finishRow();
        } else if (char === '"') {
            if (field || closed) throw new Error("A CSV row contains an unexpected quotation mark.");
            quoted = true;
        } else {
            if (closed) throw new Error("Unexpected text after a quoted CSV field.");
            field += char;
        }
    }
    if (quoted) throw new Error("A quoted CSV field was not closed.");
    finishRow();
    return rows;
}

export function parseBudgettCsv(text: string, order: DateOrder) {
    const [headers, ...rows] = readCsv(text);
    const fields = headers?.map(field => field.trim().toLowerCase()) ?? [];
    const names = ["date", "title", "type", "amount", "category"];
    const positions = names.map(name => fields.indexOf(name));
    const currencyColumn = fields.indexOf("currency");
    if (positions.some(index => index < 0) || new Set(fields).size !== fields.length) {
        throw new Error("Choose a CSV with Date, Title, Type, Amount, and Category columns.");
    }
    let skippedSettlements = 0;
    const entries = rows.flatMap((row, index): CsvEntry[] => {
        try {
            if (row.length !== fields.length) throw new Error("wrong number of columns");
            const [date, rawTitle, type, rawAmount, category] = positions.map(at => row[at].trim());
            if (type.toLowerCase() === "settlement") {
                skippedSettlements++;
                return [];
            }
            if (!["expense", "income"].includes(type.toLowerCase())) throw new Error("unknown transaction type");
            const title = rawTitle.replace(/^'(?=\s*[=+@-])/, "");
            if (!title || title.length > 200) throw new Error("transaction title must contain 1–200 characters");
            const legacy = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(date);
            const [month, day] = legacy ? (order === "MDY" ? [legacy[1], legacy[2]] : [legacy[2], legacy[1]]) : ["", ""];
            const key = legacy ? `${legacy[3]}-${month.padStart(2, "0")}-${day.padStart(2, "0")}` : date;
            dateForDay(key);
            if (!/^\d+(\.\d{1,2})?$/.test(rawAmount)) throw new Error("amount must be a number with up to two decimal places");
            const amount = requireMoney(Number(rawAmount), true) * (type.toLowerCase() === "expense" ? -1 : 1);
            const currency = row[currencyColumn]?.trim().toUpperCase();
            if (currency && !isCurrency(currency)) throw new Error("unknown currency code");
            return [{ day: key, title, amount, category, ...(isCurrency(currency) ? { currency } : {}) }];
        } catch (error) {
            throw new Error(`CSV row ${index + 2}: ${error instanceof Error ? error.message : "invalid entry"}.`);
        }
    });
    return { entries, skippedSettlements };
}

export function transactionFingerprint(tx: { day: string; title: string; amount: number }) {
    return JSON.stringify([tx.day, tx.title.normalize("NFC").trim().toLowerCase(), Math.round(tx.amount * 100)]);
}

export function timestampDay(iso: string) {
    const date = new Date(iso);
    if (!Number.isFinite(date.getTime())) return "";
    return dayKey(date);
}
