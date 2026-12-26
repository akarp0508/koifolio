import { describe, expect, it } from "vitest";
import { avgBuyPrice, cashBalances, computePositions, heldOn, sharesForDividend, valueHistory, type Tx } from "./positions";

const tx = (partial: Partial<Tx> & Pick<Tx, "type" | "date">): Tx => ({ id: Math.random().toString(), accountId: "a", instrumentId: "i", ...partial });
const history: Tx[] = [
  tx({ type: "buy", date: "2026-01-01", quantity: 10, unitPrice: 10, fee: 0 }),
  tx({ type: "buy", date: "2026-02-01", quantity: 10, unitPrice: 20, fee: 0 }),
  tx({ type: "sell", date: "2026-03-01", quantity: 10, unitPrice: 30, fee: 0 }),
];

describe("positions", () => {
  it("average cost", () => {
    const [p] = computePositions(history, [{ id: "a", costMethod: "average" }]);
    expect(p.quantity).toBeCloseTo(10);
    expect(p.avgCost).toBeCloseTo(15);
    expect(p.realizedGain).toBeCloseTo(150);
  });
  it("FIFO cost", () => {
    const [p] = computePositions(history, [{ id: "a", costMethod: "fifo" }]);
    expect(p.avgCost).toBeCloseTo(20);
    expect(p.realizedGain).toBeCloseTo(200);
  });
  it("marks overselling", () => {
    const [p] = computePositions([tx({ type: "sell", date: "2026-01-01", quantity: 5, unitPrice: 10 })], [{ id: "a", costMethod: "average" }]);
    expect(p.oversold).toBe(true);
  });
  it("cash comes from transactions", () => {
    const cash = cashBalances([tx({ type: "deposit", date: "2026-01-01", amount: 1000 }), ...history]);
    expect(cash.get("a")).toBeCloseTo(1000 - 100 - 200 + 300);
  });
});

describe("value history", () => {
  it("multiplies the held quantity by each close", () => {
    const values = valueHistory(history, [
      { date: "2025-12-31", close: 9 },
      { date: "2026-01-15", close: 12 },
      { date: "2026-03-02", close: 30 },
    ]);
    // Cost by average: 10 × 10, then 10 × 10 + 10 × 20 = 300, and selling half takes out half of it.
    expect(values).toEqual([{ date: "2026-01-15", value: 120, cost: 100 }, { date: "2026-03-02", value: 300, cost: 150 }]);
  });

  it("gives the average price paid for the shares held now", () => {
    expect(avgBuyPrice(history)).toBe(15);
    expect(avgBuyPrice([...history, tx({ type: "sell", date: "2026-04-01", quantity: 10, unitPrice: 30 })])).toBeUndefined();
  });
});

describe("splits", () => {
  const withSplit = [...history, tx({ type: "split", date: "2026-02-15", ratio: 10 })];
  it("rewrites earlier trades in today's terms", () => {
    const [p] = computePositions(withSplit, [{ id: "a", costMethod: "average" }]);
    // 10@10 and 10@20 become 100@1 and 100@2; the later sale of 10 is already in new terms
    expect(p.quantity).toBeCloseTo(190);
    expect(p.avgCost).toBeCloseTo(1.5);
    expect(p.realizedGain).toBeCloseTo(10 * 30 - 10 * 1.5);
  });
});

it("heldOn counts the shares on a day: buys less sales, splits applied, later trades left out", () => {
  const txs: Tx[] = [
    { id: "1", type: "buy", date: "2026-01-02", accountId: "a", instrumentId: "x", quantity: 10, unitPrice: 5 },
    { id: "2", type: "sell", date: "2026-02-02", accountId: "a", instrumentId: "x", quantity: 4, unitPrice: 6 },
    { id: "3", type: "split", date: "2026-03-02", accountId: "a", instrumentId: "x", ratio: 2 },
    { id: "4", type: "buy", date: "2026-05-02", accountId: "a", instrumentId: "x", quantity: 100, unitPrice: 3 },
    { id: "5", type: "buy", date: "2026-01-02", accountId: "b", instrumentId: "x", quantity: 7, unitPrice: 5 },
  ];
  expect(heldOn(txs, "a", "x", "2026-04-01")).toBe(12); // (10 - 4) × 2; the May buy and account b don't count
});

it("a dividend paid after everything was sold counts the shares held before the sale", () => {
  const txs: Tx[] = [
    { id: "1", type: "buy", date: "2025-10-29", accountId: "a", instrumentId: "x", quantity: 2, unitPrice: 900 },
    { id: "2", type: "sell", date: "2026-10-26", accountId: "a", instrumentId: "x", quantity: 2, unitPrice: 1200 },
  ];
  expect(sharesForDividend(txs, "a", "x", "2026-11-04")).toBe(2);
  expect(sharesForDividend(txs, "a", "x", "2026-09-03")).toBe(2); // still held: the plain count
});
