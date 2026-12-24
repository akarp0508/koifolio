import { useMemo } from "react";
import { convertTransactions } from "../calc/fx";
import { computePositions } from "../calc/positions";
import { taxEstimate } from "../calc/tax";
import { useCollection, useSingle } from "../data";
import { useFx } from "../fx/FxRates";
import { buildPortfolio } from "./rows";

/** The tax estimate for one calendar year over every account, in the base currency (the Tax page and the dashboard's tile). */
export function useTaxEstimate(year: number) {
  const { records: transactions } = useCollection("transactions");
  const { records: accounts } = useCollection("accounts");
  const { records: instruments } = useCollection("instruments");
  const { records: prices } = useCollection("prices");
  const { records: plans } = useCollection("plans");
  const { records: bonds } = useCollection("bonds");
  const { value: settings } = useSingle("settings");
  const { rates, toBase, baseCurrency } = useFx();

  const converted = useMemo(
    () => convertTransactions(transactions, rates, new Map(accounts.map((account) => [account.id, account.currency])), baseCurrency, settings.costFxRule),
    [transactions, rates, accounts, baseCurrency, settings.costFxRule],
  );
  const portfolio = buildPortfolio({ transactions, accounts, instruments, prices, plans, bonds, toBase, convertedTransactions: converted, baseCurrency });

  const sales = computePositions(converted, accounts).flatMap((position) => position.sales.map((sale) => ({ accountId: position.accountId, ...sale })));
  const dividends = converted.filter((tx) => tx.type === "dividend").map((tx) => ({ accountId: tx.accountId, date: tx.date, gross: tx.amount ?? 0, withheld: tx.taxWithheld ?? 0 }));
  const unrealized = new Map<string, number>();
  for (const row of portfolio.counted) unrealized.set(row.accountId, (unrealized.get(row.accountId) ?? 0) + (row.gainBase ?? 0));
  // Bond interest is taxed when redeemed, so it counts as an unrealized gain here.
  for (const bond of portfolio.bondRows) unrealized.set(bond.accountId, (unrealized.get(bond.accountId) ?? 0) + (bond.valueBase ?? 0) - (bond.costBase ?? 0));
  return taxEstimate(year, sales, dividends, new Map(accounts.map((account) => [account.id, account.taxRate])), unrealized, (id) => accounts.find((account) => account.id === id)?.name ?? "?");
}
