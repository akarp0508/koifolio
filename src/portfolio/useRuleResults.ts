import { evaluateRules } from "../calc/rules";
import { useCollection } from "../data";
import { useFx } from "../fx/FxRates";
import { buildPortfolio } from "./rows";

/** How every rule does against the whole portfolio (not the account or tag the page is filtered to). */
export function useRuleResults() {
  const { records: transactions } = useCollection("transactions");
  const { records: accounts } = useCollection("accounts");
  const { records: instruments } = useCollection("instruments");
  const { records: prices } = useCollection("prices");
  const { records: plans } = useCollection("plans");
  const { records: rules } = useCollection("rules");
  const { records: bonds } = useCollection("bonds");
  const { toBase, baseCurrency } = useFx();

  // Costs don't matter for rules, so the transactions are passed as they are.
  const portfolio = buildPortfolio({ transactions, accounts, instruments, prices, plans, bonds, toBase, convertedTransactions: transactions, baseCurrency });
  const holdings = portfolio.counted.map((row) => ({ accountId: row.accountId, instrumentId: row.instrumentId, ticker: row.ticker, risk: row.risk, valueBase: row.valueBase ?? 0 }));
  // Bonds count as low risk, grouped by series.
  holdings.push(...portfolio.bondRows.filter((bond) => bond.valueBase !== undefined).map((bond) => ({ accountId: bond.accountId, instrumentId: `bond:${bond.series}`, ticker: `${bond.series} bonds`, risk: "low" as const, valueBase: bond.valueBase ?? 0 })));
  const accountName = (id: string) => accounts.find((account) => account.id === id)?.name ?? "?";
  return evaluateRules(rules, holdings, portfolio.cashByAccount, accountName);
}
