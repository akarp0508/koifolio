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
      { date: "2026-01-02", holdings: 100, cash: 900, total: 1000, paidIn: 1000 },
      { date: "2026-01-05", holdings: 120, cash: 900, total: 1020, paidIn: 1000 },
    ]);
  });
  it("counts as paid in only money from outside: deposits less withdrawals, and bonds bought with outside money", () => {
    const moves = [
      tx({ type: "deposit", date: "2026-01-01", amount: 1000 }),
      tx({ type: "dividend", date: "2026-01-02", instrumentId: "i", amount: 50 }), // a return, not money paid in
      tx({ type: "withdrawal", date: "2026-01-05", amount: 300 }),
    ];
    const bond = { id: "b", series: "TOS" as const, accountId: "a", quantity: 10, purchaseDate: "2026-01-02", rates: "5", affectsBalance: false };
    const paid = valueOverTime({ transactions: moves, closes, currencyOf: new Map(), accountCurrency: new Map([["a", "PLN"]]), rates: {}, base: "PLN", bonds: [bond] });
    expect(paid.map((point) => point.paidIn)).toEqual([2000, 1700]); // 1,000 + 1,000 of bonds, then 300 taken out
  });
  it("measures the change over a period", () => {
    expect(changeOver(points, 3)?.amount).toBe(20);
    expect(changeOver(points, 30)).toBeUndefined();
  });
});
