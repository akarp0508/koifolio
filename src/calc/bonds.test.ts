import { describe, expect, it } from "vitest";
import { afterEarlyFee, bondTerm, valuePerBond, valueSimple, type Bond } from "./bonds";

describe("bond value", () => {
  it("accrues on actual days within the first year", () => {
    expect(valuePerBond("2026-01-01", 3, [5], "2026-01-01")).toBe(100);
    expect(valuePerBond("2026-01-01", 3, [5], "2027-01-01")).toBe(105);
    expect(valuePerBond("2026-01-01", 3, [5], "2026-07-02")).toBeCloseTo(102.5, 1); // 182 of 365 days
  });
  it("adds each finished year to the base, with the last rate standing in", () => {
    expect(valuePerBond("2026-01-01", 3, [5, 6], "2028-01-01")).toBeCloseTo(100 * 1.05 * 1.06, 2);
    expect(valuePerBond("2026-01-01", 3, [5, 6], "2029-01-01")).toBeCloseTo(100 * 1.05 * 1.06 * 1.06, 2);
  });
  it("stops growing at maturity", () => {
    expect(valuePerBond("2026-01-01", 3, [5], "2040-01-01")).toBe(valuePerBond("2026-01-01", 3, [5], "2029-01-01"));
  });
  it("early fee never exceeds the interest earned", () => {
    expect(afterEarlyFee(100.3, 1)).toBeCloseTo(100);
    expect(afterEarlyFee(105, 1)).toBeCloseTo(104);
  });
});

describe("simple interest bonds", () => {
  it("accrue day by day and stop at maturity", () => {
    expect(valueSimple("2026-01-01", 3, 5, "2026-01-01")).toBe(100);
    expect(valueSimple("2026-01-01", 3, 5, "2026-02-01")).toBeCloseTo(100 * (1 + 0.05 * (31 / 365)), 2);
    expect(valueSimple("2026-01-01", 3, 5, "2030-01-01")).toBe(valueSimple("2026-01-01", 3, 5, "2026-04-01"));
  });
});

it("bondTerm gives the maturity, the share of the term passed and this year's rate (the last one repeats)", () => {
  const bond: Bond = { id: "b", series: "TOS", accountId: "a", quantity: 1, purchaseDate: "2025-08-29", rates: "5.4", affectsBalance: false };
  expect(bondTerm(bond, "2027-02-28")).toMatchObject({ matures: "2028-08-29", rateNow: 5.4 });
  expect(bondTerm(bond, "2027-02-28").passed).toBeCloseTo(0.5, 1);
  const edo: Bond = { id: "e", series: "EDO", accountId: "a", quantity: 1, purchaseDate: "2024-01-15", rates: "6.8,5", affectsBalance: true };
  expect(bondTerm(edo, "2024-06-01").rateNow).toBe(6.8);
  expect(bondTerm(edo, "2026-12-24").rateNow).toBe(5);
  expect(bondTerm(edo, "2040-01-01").passed).toBe(1);
});
