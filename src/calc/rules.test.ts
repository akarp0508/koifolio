import { describe, expect, it } from "vitest";
import { evaluateRules, type Holding, type Rule } from "./rules";

const holding = (instrumentId: string, valueBase: number, risk: Holding["risk"] = "medium"): Holding => ({ accountId: "a", instrumentId, ticker: instrumentId.toUpperCase(), risk, valueBase });
const rule = (kind: Rule["kind"], percent: number): Rule => ({ id: kind, kind, percent, accountId: "" });
const cash = new Map([["a", 100]]);

describe("rules", () => {
  const holdings = [holding("abc", 600, "high"), holding("xyz", 300, "low")]; // total 1000 with cash

  it("fails a company above the maximum", () => {
    const [result] = evaluateRules([rule("max_per_company", 50)], holdings, cash, () => "A");
    expect(result.ok).toBe(false);
    expect(result.message).toContain("ABC is 60.0%");
  });
  it("counts cash as low risk", () => {
    const [result] = evaluateRules([rule("min_low_risk", 40)], holdings, cash, () => "A"); // (300+100)/1000
    expect(result.ok).toBe(true);
    expect(evaluateRules([rule("min_low_risk", 41)], holdings, cash, () => "A")[0].ok).toBe(false);
  });
});
