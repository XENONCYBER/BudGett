import assert from "node:assert/strict";
import test from "node:test";
import { defaultActivityFilters, encodeActivityCsv, filterActivity, monthIndexAtOffset } from "../store/activity-report.ts";

const expenses = [
    { id: "december-salary", title: "Produce market", amount: -12, type: "expense", accountId: "salary", category: "custom_food", date: new Date(2026, 11, 28) },
    { id: "january-salary", title: "Produce market", amount: -15, type: "expense", accountId: "salary", category: "custom_food", date: new Date(2027, 0, 1) },
    { id: "december-bills", title: "Produce market", amount: -20, type: "expense", accountId: "bills", category: "custom_food", date: new Date(2026, 11, 28) },
];
const names = new Map([["custom_food", "Groceries"]]);

test("month CSV scope intersects account, search, and date filters", () => {
    const filters = {
        ...defaultActivityFilters,
        accountId: "salary",
        timePeriod: "custom",
        dateRange: { start: new Date(2026, 11, 25), end: new Date(2027, 0, 2) },
    };
    const selectedMonth = new Date(2026, 11, 15);
    assert.deepEqual(
        filterActivity(expenses, [], filters, "groceries", names, selectedMonth).map(row => row.id),
        ["december-salary"],
    );
    assert.deepEqual(
        filterActivity(expenses, [], filters, "groceries", names).map(row => row.id),
        ["january-salary", "december-salary"],
    );
});

test("expense-only export excludes settlements, even when both belong to the wallet", () => {
    const settlement = { id: "payment", receiverName: "Maya", amount: 15, accountId: "salary", timestamp: new Date(2026, 11, 30) };
    const filters = { ...defaultActivityFilters, type: "expenses", accountId: "salary" };
    const rows = filterActivity(expenses, [settlement], filters, "", names, new Date(2026, 11, 1));
    assert.deepEqual(rows.map(row => row.id), ["december-salary"]);
});

test("category-scoped rows exclude uncategorized settlements and use the same report date", () => {
    const settlement = { id: "payment", receiverName: "Maya", amount: 15, accountId: "salary", timestamp: new Date(2026, 11, 28) };
    const filters = { ...defaultActivityFilters, categories: ["custom_food"], timePeriod: "week" };
    const opts = { now: new Date(2027, 0, 3, 12) };
    assert.deepEqual(filterActivity(expenses, [settlement], filters, "", names, undefined, opts).map(row => row.id),
        ["january-salary", "december-salary", "december-bills"]);
});

test("incoming settlement titles identify the payer and CSV keeps both types and currencies", () => {
    const item = { ...expenses[0], title: '=Receipt "notes"', date: new Date(2026, 11, 31) };
    const settlement = { id: "payment", payerName: "Maya", receiverName: "Sam", receiverId: "sam", amount: 15,
        timestamp: new Date(2026, 11, 30) };
    const rows = filterActivity([item], [settlement], defaultActivityFilters, "", names, undefined, { uid: "sam" });
    const csv = encodeActivityCsv(rows, row => ({
        date: row.activityType === "settlement" ? "2026-12-30" : "2026-12-31",
        category: row.activityType === "settlement" ? "Settlement" : "Groceries",
        currency: row.activityType === "settlement" ? "USD" : "INR",
    }));
    assert.equal(csv, [
        "Date,Title,Category,Type,Amount,Currency",
        `"2026-12-31","'=Receipt ""notes""","Groceries","Expense","12.00","INR"`,
        `"2026-12-30","Settlement with Maya","Settlement","Settlement","15.00","USD"`,
    ].join("\r\n"));
});

test("month snapping handles wider items at larger text sizes and clamps both edges", () => {
    assert.equal(monthIndexAtOffset(-60, 112, 4), 0);
    assert.equal(monthIndexAtOffset(178, 112, 4), 2);
    assert.equal(monthIndexAtOffset(178, 185, 4), 1);
    assert.equal(monthIndexAtOffset(850, 185, 4), 3);
});
