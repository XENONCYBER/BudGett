import test from "node:test";
import assert from "node:assert/strict";
import { basisForSale, investmentUnits, investmentValueMinor } from "../store/investment-math.ts";

test("fractional holdings retain precision and round market value to cents", () => {
    const units = investmentUnits(0.333333);
    assert.equal(units, 333333);
    assert.equal(investmentValueMinor(units, 150), 5000);
    assert.throws(() => investmentUnits(0.3333333));
});

test("partial and final sales preserve the total cost basis", () => {
    const total = investmentUnits(3);
    const sold = investmentUnits(1);
    const first = basisForSale(total, 100, sold);
    const final = basisForSale(total - sold, 100 - first, investmentUnits(2));
    assert.equal(first, 33);
    assert.equal(first + final, 100);
    assert.throws(() => basisForSale(sold, 100, total));
});
