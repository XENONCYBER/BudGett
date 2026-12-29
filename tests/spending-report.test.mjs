import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hooks = registerHooks({
    resolve(specifier, context, next) {
        if (context.parentURL?.endsWith("/store/spending-report.ts") &&
            ["./currency", "./planner-dates"].includes(specifier)) {
            return next(specifier + ".ts", context);
        }
        return next(specifier, context);
    },
});
const { categoryBreakdown, reportEntries, reportRange, reportTrend } = await import("../store/spending-report.ts");
hooks.deregister();

const date = (month, day) => new Date(2027, month - 1, day, 12);
const wallets = new Map([["salary", { currency: "INR" }], ["broker", { currency: "USD" }]]);
const entries = [
    { id: "rent", date: date(1, 1), category: "rent", amount: -100, currency: "INR", createdBy: "owner" },
    { id: "food", date: date(1, 3), category: "custom_food", amount: -50, accountId: "salary", createdBy: "owner" },
    { id: "shared", date: date(1, 4), category: "custom_food", amount: -50, currency: "INR", createdBy: "friend" },
    { id: "other-currency", date: date(1, 4), category: "rent", amount: -50, accountId: "broker", createdBy: "owner" },
    { id: "salary", date: date(1, 3), category: "other", amount: 400, currency: "INR", createdBy: "owner" },
    { id: "previous-month", date: new Date(2026, 11, 31, 12), category: "rent", amount: -30, currency: "INR", createdBy: "owner" },
];
const range = reportRange("month", "2027-01-04");
const scope = { ...range, flow: "outgoing", currency: "INR", fallback: "INR", wallets };

test("the report and category drill use the same flow, currency, period and denominator", () => {
    const spending = reportEntries(entries, scope);
    const report = categoryBreakdown(spending);
    assert.equal(report.total, 200);
    const food = report.categories.find(item => item.key === "custom_food");
    assert.deepEqual(food, { key: "custom_food", amount: 100, share: 0.5 });
    assert.deepEqual(spending.filter(item => item.category === food.key).map(item => item.id), ["food", "shared"]);
    assert.equal(categoryBreakdown(reportEntries(entries, { ...scope, flow: "incoming" })).total, 400);
    assert.equal(categoryBreakdown(reportEntries(entries, { ...scope, owner: "owner" })).total, 150);
});

test("incomplete trends show observed dates; complete trends include days with zero activity", () => {
    const spending = reportEntries(entries, scope);
    assert.deepEqual(reportTrend(spending, range, false).map(item => [item.key, item.amount]),
        [["2027-01-01", 100], ["2027-01-03", 50], ["2027-01-04", 50]]);
    assert.deepEqual(reportTrend(spending, range, true).map(item => item.amount), [100, 0, 50, 50]);
});

test("calendar ranges include the whole selected last day and clamp the start to shorter months", () => {
    const selected = reportRange("custom", "2027-03-31", { from: "2027-02-01", to: "2027-02-28" });
    assert.equal(selected.end.getHours(), 23);
    assert.equal(selected.end.getMilliseconds(), 999);
    const lastYear = reportRange("year", "2028-02-29");
    assert.equal(lastYear.start.getFullYear(), 2027);
    assert.equal(lastYear.start.getMonth(), 1);
    assert.equal(lastYear.start.getDate(), 28);
    const lastMonth = reportRange("rollingMonth", "2027-03-31");
    assert.equal(lastMonth.start.getMonth(), 1);
    assert.equal(lastMonth.start.getDate(), 28);
});
