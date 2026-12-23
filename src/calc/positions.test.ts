import { describe, expect, it } from "vitest";
import { cashBalances, computePositions, type Tx } from "./positions";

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
