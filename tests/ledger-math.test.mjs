import test from "node:test";
import assert from "node:assert/strict";
import { accountDeltas, contactContribution, convertTravelAmount, equalShares, parseExchangeRate, parseMoneyInput, remainingSplitAmount,
    requireAmount, requireMoney, uniqueIds } from "../store/ledger-math.ts";

test("travel conversions use wallet units per travel unit and round to wallet cents", () => {
    assert.equal(parseExchangeRate("89,125"), 89.125);
    assert.equal(convertTravelAmount(10, 89.125), 891.25);
    assert.equal(convertTravelAmount(0.03, 0.5), 0.02);
    assert.equal(convertTravelAmount(0.5, 0.29), 0.15);
    assert.equal(convertTravelAmount(0.01, 0.1), undefined);
    assert.equal(convertTravelAmount(1e15, 100), undefined);
    for (const invalid of ["0", "-1", "", "1e2", "1,000.20"]) assert.equal(parseExchangeRate(invalid), undefined);
});

test("account edits reverse the old account and apply the new one", () => {
    assert.deepEqual([...accountDeltas({ accountId: "a", amount: -100 }, { accountId: "b", amount: -120 })],
        [["a", 100], ["b", -120]]);
    assert.deepEqual([...accountDeltas({ accountId: "a", amount: -100 }, { accountId: "a", amount: -120 })],
        [["a", -20]]);
    assert.deepEqual([...accountDeltas({ accountId: "a", amount: 100 }, { accountId: "a", amount: 100 })], []);
});

test("contact contributions account for direction and settled state", () => {
    assert.equal(contactContribution({ type: "gave", amount: 50 }), 50);
    assert.equal(contactContribution({ type: "received", amount: 50 }), -50);
    assert.equal(contactContribution({ type: "gave", amount: 50, settled: true }), 0);
    assert.equal(contactContribution({ amount: -20 }), -20);
});

test("capture accepts decimal comma and rejects empty, negative, or imprecise amounts", () => {
    assert.equal(parseMoneyInput("0"), 0);
    assert.equal(parseMoneyInput("15,27"), 15.27);
    assert.equal(parseMoneyInput(".25"), 0.25);
    for (const value of ["", "  ", ".", "-5", "1.005", "1e5", "90071992547410"]) {
        assert.equal(parseMoneyInput(value), undefined);
    }
});

test("the split remainder uses cents for exact allocations, including an over-allocation", () => {
    assert.equal(remainingSplitAmount(30.01, [10, 10]), 10.01);
    assert.equal(remainingSplitAmount(0.3, [0.1, 0.2]), 0);
    assert.equal(remainingSplitAmount(0.3, [0.1, 0.21]), -0.01);
});

test("equal splits distribute all minor units deterministically", () => {
    assert.deepEqual(equalShares(100, 3), [33.34, 33.33, 33.33]);
    assert.deepEqual(equalShares(0.01, 3), [0.01, 0, 0]);
    assert.deepEqual(equalShares(12, 2), [6, 6]);
    assert.throws(() => equalShares(-1, 2));
    assert.throws(() => equalShares(1, 0));
});

test("invalid amounts and duplicate IDs", () => {
    assert.throws(() => requireAmount(NaN));
    assert.throws(() => requireAmount(Infinity));
    assert.throws(() => requireAmount(0, true));
    assert.deepEqual(uniqueIds(["a", "a", "b"]), ["a", "b"]);
});

test("new monetary amounts use whole minor units", () => {
    assert.equal(requireMoney(0.1 + 0.2), 0.1 + 0.2);
    assert.equal(requireMoney(-12.34), -12.34);
    assert.throws(() => requireMoney(1.001));
    assert.throws(() => requireMoney(Infinity));
    assert.throws(() => requireMoney(0, true));
});
