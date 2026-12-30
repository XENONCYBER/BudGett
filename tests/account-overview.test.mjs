import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { CURRENCIES, formatMoney } from "../store/currency.ts";
import { moveWallet, walletDropIndex } from "../components/finance/wallet-order.ts";

test("wallet drag targets snap and clamp while arrows and dragging use the same insertion order", () => {
    const wallets = ["cash", "bank", "card", "travel"];
    assert.equal(walletDropIndex(1, 35, 72, wallets.length), 1);
    assert.equal(walletDropIndex(1, 36, 72, wallets.length), 2);
    assert.equal(walletDropIndex(2, -600, 72, wallets.length), 0);
    assert.equal(walletDropIndex(0, 600, 72, wallets.length), 3);
    assert.deepEqual(moveWallet(wallets, 0, 3), ["bank", "card", "travel", "cash"]);
    assert.deepEqual(moveWallet(wallets, 3, 0), ["travel", "cash", "bank", "card"]);
    assert.equal(moveWallet(wallets, 0, -1), wallets);
    assert.deepEqual(wallets, ["cash", "bank", "card", "travel"]);
});

test("the app, Firestore rules and settlement backend support the same currency codes", () => {
    const rules = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
    const settlements = readFileSync(new URL("../functions/settlements.js", import.meta.url), "utf8");
    const codes = text => [...text.matchAll(/'([A-Z]{3})'/g)].map(match => match[1]).sort();
    const expected = Object.keys(CURRENCIES).sort();
    assert.deepEqual(codes(rules.match(/function validCurrency\(code\)\s*\{([^}]+)\}/)[1]), expected);
    assert.deepEqual(codes(settlements.match(/!\[([^\]]+)\]\.includes\(currency\)/)[1]), expected);
    for (const code of expected) assert.ok(formatMoney(12.34, code));
});

const hooks = registerHooks({
    resolve(specifier, context, next) {
        if (context.parentURL?.endsWith("/store/account-overview.ts") &&
            ["./currency", "./investment-math"].includes(specifier)) {
            return next(specifier + ".ts", context);
        }
        return next(specifier, context);
    },
});
const { estimatedNetWorth, summarizeBalances, unpaidStatements, remainingStatement } = await import("../store/account-overview.ts");
hooks.deregister();

const accounts = [
    { type: "bank", balance: 38800, currency: "INR" },
    { type: "bank", balance: 7940, currency: "INR" },
    { type: "cash", balance: 1580 },
    { type: "credit", balance: -8450, currency: "INR" },
    { type: "broker", balance: 200, currency: "USD" },
];
const holdings = [{ currency: "USD", units: 2_000_000, price: 620 }];

test("the reference balances keep wallet cash, debt, broker cash, and holding value distinct", () => {
    const totals = summarizeBalances(accounts, holdings, "INR");
    assert.deepEqual([...totals.keys()], ["INR", "USD"]);
    assert.equal(totals.get("INR").cash, 48320);
    assert.equal(totals.get("INR").debt, 8450);
    assert.equal(estimatedNetWorth(totals.get("INR")), 39870);
    assert.equal(totals.get("USD").cash, 0);
    assert.equal(totals.get("USD").broker, 200);
    assert.equal(totals.get("USD").holdings, 1240);
    assert.equal(estimatedNetWorth(totals.get("USD")), 1440);
});

test("a funded UPI wallet adds cash, and positive credit offsets net worth independently of debt", () => {
    const totals = summarizeBalances([
        ...accounts, { type: "upi", balance: 950, currency: "INR" }, { type: "credit", balance: 200, currency: "INR" },
    ], holdings, "INR");
    assert.equal(totals.get("INR").cash, 49270);
    assert.equal(totals.get("INR").cardCredit, 200);
    assert.equal(totals.get("INR").debt, 8450);
    assert.equal(estimatedNetWorth(totals.get("INR")), 41020);
});

test("an invalid legacy price flags only its own currency and preserves other recorded values", () => {
    const totals = summarizeBalances(accounts, [...holdings, { currency: "USD", units: 1_000_000, price: -2 }], "INR");
    assert.equal(totals.get("USD").incomplete, true);
    assert.equal(totals.get("USD").holdings, 1240);
    assert.equal(totals.get("INR").incomplete, false);
});

test("the nearest statement excludes paid statements and shows the remaining amount", () => {
    const list = [
        { id: "upcoming", dueOn: "2027-02-01", amount: 400, paidMinor: 0 },
        { id: "cleared", dueOn: "2027-01-01", amount: 50, paidMinor: 5000 },
        { id: "partial", dueOn: "2027-01-18", amount: 5000, paidMinor: 75000 },
    ];
    const due = unpaidStatements(list);
    assert.deepEqual(due.map(item => item.id), ["partial", "upcoming"]);
    assert.equal(remainingStatement(due[0]), 4250);
});
