import assert from "node:assert/strict";
import test from "node:test";
import { defaultActivityFilters, filterActivity } from "../store/activity-report.ts";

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
