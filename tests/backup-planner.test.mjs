import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { dateForDay, nextOccurrence } from "../store/planner-dates.ts";

const hooks = registerHooks({
    resolve(specifier, context, next) {
        if (["/store/backup-format.ts", "/store/statement-format.ts"].some(suffix => context.parentURL?.endsWith(suffix)) &&
            ["./planner-dates", "./ledger-math", "./currency", "./backup-format"].includes(specifier)) {
            return next(specifier + ".ts", context);
        }
        return next(specifier, context);
    },
});
const { parseBudgettCsv, transactionFingerprint } = await import("../store/backup-format.ts");
const { parseStatement, ledgerCandidates } = await import("../store/statement-format.ts");
hooks.deregister();

test("month-end recurrences retain their original billing day", () => {
    assert.equal(nextOccurrence("2024-01-31", "monthly", 31), "2024-02-29");
    assert.equal(nextOccurrence("2024-02-29", "monthly", 31), "2024-03-31");
    assert.equal(nextOccurrence("2024-02-29", "yearly", 29), "2025-02-28");
    assert.equal(nextOccurrence("2025-12-29", "weekly", 29), "2026-01-05");
    assert.throws(() => dateForDay("2025-02-29"));
});

test("CSV preview preserves quoted records and excludes settlement rows", () => {
    const csv = '\uFEFFDate,Title,Category,Type,Amount\r\n12/5/2026,"Pasta, ""lunch""",Food & Drinks,Expense,10.50\r\n2026-12-05,Refund,Other,Income,1.50\r\n2026-12-05,Payment,Other,Settlement,5.00';
    const result = parseBudgettCsv(csv, "DMY");
    assert.deepEqual(result.entries, [
        { day: "2026-05-12", title: 'Pasta, "lunch"', amount: -10.5, category: "Food & Drinks" },
        { day: "2026-12-05", title: "Refund", amount: 1.5, category: "Other" },
    ]);
    assert.equal(result.skippedSettlements, 1);
    assert.equal(parseBudgettCsv(csv, "MDY").entries[0].day, "2026-12-05");
    assert.equal(transactionFingerprint({ ...result.entries[1], title: "  REFUND " }),
        transactionFingerprint(result.entries[1]));
});

test("CSV preview rejects malformed or ambiguous input before writing", () => {
    assert.throws(() => parseBudgettCsv('Date,Title,Category,Type,Amount\n2026-12-01,"Open,Food,Expense,3', "MDY"), /not closed/);
    assert.throws(() => parseBudgettCsv("Date,Title,Category,Type,Amount\n2026-12-01,Food,Food,Expense,3.001", "MDY"), /row 2/);
    assert.throws(() => parseBudgettCsv("Date,Title,Category,Type,Amount\n2026-02-29,Food,Food,Expense,3", "MDY"), /valid date/);
});

test("Bank rows preserve debit direction, distinguish duplicates, and rank exact posting dates", () => {
    const rows = parseStatement("Date,Description,Debit,Credit,Currency\n2026-02-03,Payee,125.50,,USD\n2026-02-03,Payee,125.50,,USD\n2026-02-05,Refund,,5,USD", "DMY", "USD");
    assert.deepEqual(rows.map(row => row.amount), [-125.5, -125.5, 5]);
    assert.notEqual(rows[0].key, rows[1].key);
    assert.deepEqual(ledgerCandidates(rows[0], [
        { day: "2026-02-04", key: "next", label: "Payee", amount: -125.5 },
        { day: "2026-02-03", key: "exact", label: "Payee", amount: -125.5 },
        { day: "2026-02-10", key: "late", label: "Payee", amount: -125.5 },
        { day: "2026-02-03", key: "incoming", label: "Payee", amount: 125.5 },
    ]).map(row => row.key), ["exact", "next"]);
    assert.throws(() => parseStatement("Date,Description,Amount,Currency\n2026-02-03,Payee,-2,INR", "DMY", "USD"), /wallet is in USD/);
});
