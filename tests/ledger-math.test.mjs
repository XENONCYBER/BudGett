import test from "node:test";
import assert from "node:assert/strict";
import { accountDeltas, contactContribution, equalShares, requireAmount, requireMoney, uniqueIds } from "../store/ledger-math.ts";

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
