import { describe, expect, it } from "vitest";
import { cashBalances, computePositions, valueHistory, type Tx } from "./positions";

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
    expect(values).toEqual([{ date: "2026-01-15", value: 120 }, { date: "2026-03-02", value: 300 }]);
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
