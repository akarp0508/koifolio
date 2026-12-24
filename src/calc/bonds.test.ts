import { describe, expect, it } from "vitest";
import { afterEarlyFee, valuePerBond, valueSimple } from "./bonds";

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
