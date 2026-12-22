import test from "node:test";
import assert from "node:assert/strict";
import { grams, fee, split, nextDate } from "../api/rules.js";
test("final bill uses measured grams and the stored category rate", () => {
  const items = [
    { estimated: 5000, actual: 4000, price: 400 },
    { estimated: 1500, actual: 1250, price: 600 },
  ];
  assert.equal(fee(items, "estimated"), 2900);
  assert.equal(fee(items, "actual"), 2350);
});
test("round charges to the smallest currency unit per line", () =>
  assert.equal(fee([{ actual: 1555, price: 125 }], "actual"), 194));
test("validate numeric weights and gram precision", () => {
  assert.equal(grams(0.001), 1);
  assert.equal(grams(0, true), 0);
  for (const value of [0, -1, NaN, Infinity, 100000, 0.0001, "2"])
    assert.throws(() => grams(value));
});
test("sorting conserves the measured weight", () => {
  assert.deepEqual(split(3500, 1.2, 2.3), { recycled: 1200, residual: 2300 });
  assert.throws(() => split(3500, 1.2, 2.4));
  assert.throws(() => split(1000, -1, 2));
});
test("reject past and non-existent dates", () => {
  assert.throws(() => nextDate("2001-01-01"));
  assert.throws(() => nextDate("2099-02-30"));
  assert.equal(nextDate("2099-02-01"), "2099-02-01");
});
