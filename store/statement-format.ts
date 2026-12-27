import { readCsv, type DateOrder } from "./backup-format";
import { dateForDay } from "./planner-dates";
import { requireMoney } from "./ledger-math";
import type { CurrencyCode } from "./currency";

export type StatementLine = { key: string; day: string; description: string; amount: number };
export type LedgerLine = { key: string; day: string; label: string; amount: number };

function dateKey(value: string, order: DateOrder) {
    const split = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
    const [month, day] = split ? (order === "MDY" ? [split[1], split[2]] : [split[2], split[1]]) : ["", ""];
    const result = split ? `${split[3]}-${month.padStart(2, "0")}-${day.padStart(2, "0")}` : value;
    dateForDay(result);
    return result;
}

function amountFor(value: string) {
    if (!value) return 0;
    const normalized = value.replace(/^\((.*)\)$/, "-$1");
    if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(normalized)) {
        throw new Error("Use amounts like -125.50 or 1,250.00.");
    }
    return requireMoney(Number(normalized.replace(/,/g, "")));
}

export function parseStatement(text: string, order: DateOrder, currency: CurrencyCode): StatementLine[] {
    const [headers, ...rows] = readCsv(text);
    const names = headers?.map(field => field.trim().toLowerCase().replace(/[_-]/g, " ")) ?? [];
    const column = (...choices: string[]) => names.findIndex(name => choices.includes(name));
    const date = column("date", "transaction date", "posting date", "posted date");
    const detail = column("description", "title", "narration", "details", "memo", "payee");
    const amount = column("amount", "transaction amount", "signed amount");
    const debit = column("debit", "withdrawal", "withdrawals");
    const credit = column("credit", "deposit", "deposits");
    const unit = column("currency", "currency code");
    if (date < 0 || detail < 0 || (amount < 0 && (debit < 0 || credit < 0))) {
        throw new Error("Choose a CSV with Date and Description, plus a signed Amount or separate Debit and Credit columns.");
    }
    if (!rows.length) throw new Error("The statement has no transaction rows.");
    if (rows.length > 2000) throw new Error("Choose a shorter statement with at most 2,000 rows.");
    const occurrences = new Map<string, number>();
    return rows.map((row, index) => {
        try {
            if (row.length !== names.length) throw new Error("The number of columns differs from the header.");
            const get = (at: number) => row[at]?.trim() ?? "";
            if (get(unit) && get(unit).toUpperCase() !== currency) throw new Error(`This wallet is in ${currency}.`);
            const day = dateKey(get(date), order);
            const description = get(detail);
            if (!description || description.length > 120) throw new Error("Use a description of up to 120 characters.");
            const debitValue = Math.abs(amountFor(get(debit)));
            const creditValue = Math.abs(amountFor(get(credit)));
            if (amount < 0 && debitValue && creditValue) throw new Error("Fill either Debit or Credit for each row.");
            const signed = amount >= 0 ? amountFor(get(amount)) : creditValue - debitValue;
            if (signed === 0) throw new Error("Enter a nonzero transaction amount.");
            const signature = JSON.stringify([day, Math.round(signed * 100), description.normalize("NFC").toLowerCase()]);
            const occurrence = (occurrences.get(signature) ?? 0) + 1;
            occurrences.set(signature, occurrence);
            return { key: encodeURIComponent(signature) + "-" + occurrence, day, description, amount: signed };
        } catch (error) {
            throw new Error(`Statement row ${index + 2}: ${error instanceof Error ? error.message : "Invalid entry."}`);
        }
    });
}

export function statementDayDistance(first: string, second: string) {
    const utc = (day: string) => Date.parse(day + "T12:00:00Z");
    return Math.abs(utc(first) - utc(second)) / 86400000;
}

export function ledgerCandidates<T extends LedgerLine>(statement: StatementLine, ledger: T[]): T[] {
    const cents = Math.round(statement.amount * 100);
    return ledger.filter(row => Math.round(row.amount * 100) === cents && statementDayDistance(row.day, statement.day) <= 3)
        .sort((a, b) => statementDayDistance(a.day, statement.day) - statementDayDistance(b.day, statement.day) || a.key.localeCompare(b.key));
}
