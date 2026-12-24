export type RuleKind = "max_per_company" | "min_low_risk";
export type Rule = { id: string; kind: RuleKind; percent: number; accountId: string };
export type Holding = { accountId: string; instrumentId: string; ticker: string; risk: "low" | "medium" | "high"; valueBase: number };
export type RuleResult = { rule: Rule; ok: boolean; message: string };

const pct = (ratio: number) => `${(ratio * 100).toFixed(1)}%`;

/**
 * Checks each rule against the holdings and cash of its account (or of all accounts when it names none).
 * Shares are of holdings plus cash, and cash counts as low risk.
 */
export function evaluateRules(rules: Rule[], holdings: Holding[], cashByAccount: Map<string, number>, accountName: (id: string) => string): RuleResult[] {
  return rules.map((rule) => {
    const scope = holdings.filter((holding) => !rule.accountId || holding.accountId === rule.accountId);
    const cash = [...cashByAccount].filter(([id]) => !rule.accountId || id === rule.accountId).reduce((sum, [, value]) => sum + value, 0);
    const total = scope.reduce((sum, holding) => sum + holding.valueBase, 0) + cash;
    const where = rule.accountId ? accountName(rule.accountId) : "all accounts";
    const limit = rule.percent / 100;

    if (total <= 0) return { rule, ok: true, message: `No value in ${where}` };
    if (rule.kind === "max_per_company") {
      const byCompany = new Map<string, { ticker: string; value: number }>();
      for (const holding of scope) {
        const entry = byCompany.get(holding.instrumentId) ?? { ticker: holding.ticker, value: 0 };
        entry.value += holding.valueBase;
        byCompany.set(holding.instrumentId, entry);
      }
      const over = [...byCompany.values()].filter((entry) => entry.value / total > limit + 1e-9).sort((a, b) => b.value - a.value);
      return over.length === 0
        ? { rule, ok: true, message: `No company above ${rule.percent}% in ${where}` }
        : { rule, ok: false, message: `${over.map((entry) => `${entry.ticker} is ${pct(entry.value / total)}`).join(", ")} of ${where} (limit ${rule.percent}%)` };
    }
    const low = scope.filter((holding) => holding.risk === "low").reduce((sum, holding) => sum + holding.valueBase, 0) + cash;
    return low / total + 1e-9 >= limit
      ? { rule, ok: true, message: `${pct(low / total)} in low risk in ${where} (minimum ${rule.percent}%)` }
      : { rule, ok: false, message: `Only ${pct(low / total)} of ${where} is low risk (minimum ${rule.percent}%)` };
  });
}
