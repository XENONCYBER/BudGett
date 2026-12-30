import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { budgetReport, monthCashFlow, selectBudgetLimits } from "../store/budget-report.ts";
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
const { isSharedBackupTransaction, parseBudgettCsv, transactionFingerprint } = await import("../store/backup-format.ts");
const { parseStatement, ledgerCandidates } = await import("../store/statement-format.ts");
hooks.deregister();

test("month-end recurrences retain their original billing day", () => {
    assert.equal(nextOccurrence("2024-01-31", "monthly", 31), "2024-02-29");
    assert.equal(nextOccurrence("2024-02-29", "monthly", 31), "2024-03-31");
    assert.equal(nextOccurrence("2024-02-29", "yearly", 29), "2025-02-28");
    assert.equal(nextOccurrence("2025-12-29", "weekly", 29), "2026-01-05");
    assert.throws(() => dateForDay("2025-02-29"));
});

test("a monthly budget counts unbudgeted spending and never rounds the daily allowance up", () => {
    const month = dateForDay("2026-12-01");
    const limits = [{ category: "food", amount: 100.01 }, { category: "travel", amount: 50 }];
    const result = budgetReport(limits, [
        { category: "food", amount: -60.01, date: dateForDay("2026-12-11") },
        { category: "utilities", amount: -12, date: dateForDay("2026-12-28") },
        { category: "food", amount: -300, date: dateForDay("2026-11-30") },
    ], month, dateForDay("2026-12-29"));
    assert.equal(result.planned, 150.01);
    assert.equal(result.spent, 72.01);
    assert.equal(result.remaining, 78);
    assert.equal(result.unbudgeted, 12);
    assert.equal(result.daysRemaining, 3);
    assert.equal(result.daily, 26);
    assert.equal(result.categories[0].remaining, 40);
    assert.deepEqual(result.pace.at(-1), { day: 29, amount: 72.01 });

    const fractional = budgetReport([{ category: "food", amount: 1 }], [], month, dateForDay("2026-12-26"));
    assert.equal(fractional.daily, 0.16);
    assert.equal(budgetReport(limits, [], month, dateForDay("2027-01-01")).daily, undefined);
    assert.equal(budgetReport(limits, [{ category: "food", amount: -200, date: month }], month, month).daily, 0);
});

test("monthly cash flow keeps daily cumulative spending and income in the active month", () => {
    const flow = monthCashFlow([
        { amount: -10.01, type: "expense", date: dateForDay("2026-12-01") },
        { amount: 20, type: "income", date: dateForDay("2026-12-02") },
        { amount: 0.09, type: "expense", date: dateForDay("2026-12-02") },
        { amount: 100, type: "income", date: dateForDay("2026-11-30") },
    ], dateForDay("2026-12-03"));
    assert.deepEqual(flow, { expense: 10.1, income: 20, points: [
        { expense: 10.01, income: 0 },
        { expense: 10.1, income: 20 },
        { expense: 10.1, income: 20 },
    ] });
});

test("budget limits use the active currency and prefer its canonical category record", () => {
    const entries = [
        { id: "food", category: "food", amount: 60 },
        { id: "EUR_food", category: "food", currency: "EUR", amount: 90 },
        { id: "USD_food", category: "food", currency: "USD", amount: 120 },
        { id: "USD_travel", category: "travel", currency: "USD", amount: 0 },
        { id: "health", category: "health", amount: 30 },
    ];
    const limits = selectBudgetLimits(entries, "USD", entry => entry.currency ?? "USD");
    assert.deepEqual([...limits.values()], [entries[2], entries[4]]);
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

test("Personal backup recognizes older shared rows as well as current split participants", () => {
    assert.equal(isSharedBackupTransaction({ createdBy: "owner", users: ["owner"], participants: [] }), false);
    assert.equal(isSharedBackupTransaction({ createdBy: "owner" }), false);
    assert.equal(isSharedBackupTransaction({ createdBy: "owner", users: ["owner", "friend"] }), true);
    assert.equal(isSharedBackupTransaction({ createdBy: "owner", participants: [{ contactId: "private-contact" }] }), true);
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
