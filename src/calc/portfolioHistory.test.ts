import { describe, expect, it } from "vitest";
import { changeOver, valueOverTime } from "./portfolioHistory";
import type { Tx } from "./positions";

const tx = (p: Partial<Tx> & Pick<Tx, "type" | "date">): Tx => ({ id: p.date + p.type, accountId: "a", ...p });

describe("value over time", () => {
  const transactions = [tx({ type: "deposit", date: "2026-01-01", amount: 1000 }), tx({ type: "buy", date: "2026-01-02", instrumentId: "i", quantity: 10, unitPrice: 10 })];
  const closes = new Map([["i", [{ date: "2026-01-02", close: 10 }, { date: "2026-01-05", close: 12 }]]]);
  const points = valueOverTime({ transactions, closes, currencyOf: new Map([["i", "PLN"]]), accountCurrency: new Map([["a", "PLN"]]), rates: {}, base: "PLN" });

  it("adds holdings and cash each day", () => {
    expect(points).toEqual([
      { date: "2026-01-02", holdings: 100, cash: 900, total: 1000 },
      { date: "2026-01-05", holdings: 120, cash: 900, total: 1020 },
    ]);
  });
  it("measures the change over a period", () => {
    expect(changeOver(points, 3)?.amount).toBe(20);
    expect(changeOver(points, 30)).toBeUndefined();
  });
});
