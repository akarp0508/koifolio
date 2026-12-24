import { describe, expect, it } from "vitest";
import { taxEstimate } from "./tax";

const name = (id: string) => id.toUpperCase();

describe("tax estimate", () => {
  it("lets losses offset gains between accounts with the same rate", () => {
    const sales = [{ accountId: "a", date: "2026-03-01", gain: 1000 }, { accountId: "b", date: "2026-04-01", gain: -400 }];
    const result = taxEstimate(2026, sales, [], new Map([["a", 19], ["b", 19]]), new Map(), name);
    expect(result.groups).toHaveLength(1);
    expect(result.total).toBeCloseTo(114);
  });
  it("ignores other years and names accounts without a rate", () => {
    const sales = [{ accountId: "a", date: "2025-03-01", gain: 1000 }, { accountId: "c", date: "2026-03-01", gain: 50 }];
    const result = taxEstimate(2026, sales, [], new Map<string, number | undefined>([["a", 19], ["c", undefined]]), new Map(), name);
    expect(result.total).toBe(0);
    expect(result.leftOut).toEqual(["C"]);
  });
  it("taxes a dividend on its gross minus what was withheld, never below zero", () => {
    const dividends = [{ accountId: "a", date: "2026-05-01", gross: 100, withheld: 15 }, { accountId: "a", date: "2026-06-01", gross: 100, withheld: 30 }];
    expect(taxEstimate(2026, [], dividends, new Map([["a", 19]]), new Map(), name).dividendTax).toBeCloseTo(4);
  });
  it("estimates the extra tax if sold today", () => {
    const sales = [{ accountId: "a", date: "2026-03-01", gain: 100 }];
    const [group] = taxEstimate(2026, sales, [], new Map([["a", 20]]), new Map([["a", 500]]), name).groups;
    expect(group.extraIfSoldToday).toBeCloseTo(100);
  });
});
