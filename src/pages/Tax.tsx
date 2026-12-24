import { t, locale } from "../i18n";
import { Card, Chip, Field, Heading, Select, Stack, StatTile, StatTiles, Table } from "koi-ui";
import { useMemo, useState } from "react";
import { convertTransactions } from "../calc/fx";
import { computePositions } from "../calc/positions";
import { taxEstimate } from "../calc/tax";
import { useCollection, useSingle } from "../data";
import { useFx } from "../fx/FxRates";
import { buildPortfolio } from "../portfolio/rows";

const money = (value: number) => value.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The tax for a calendar year on sales and dividends, in the base currency. A rough estimate, not tax advice. */
export function Tax() {
  const { records: transactions } = useCollection("transactions");
  const { records: accounts } = useCollection("accounts");
  const { records: instruments } = useCollection("instruments");
  const { records: prices } = useCollection("prices");
  const { records: plans } = useCollection("plans");
  const { records: bonds } = useCollection("bonds");
  const { value: settings } = useSingle("settings");
  const { rates, toBase, baseCurrency } = useFx();
  const [year, setYear] = useState(new Date().getFullYear());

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
  const estimate = taxEstimate(year, sales, dividends, new Map(accounts.map((account) => [account.id, account.taxRate])), unrealized, (id) => accounts.find((account) => account.id === id)?.name ?? "?");
  const years = [...new Set([new Date().getFullYear(), ...transactions.map((tx) => Number(tx.date.slice(0, 4)))])].sort((a, b) => b - a);
  const accountNames = (ids: string[]) => ids.map((id) => accounts.find((account) => account.id === id)?.name ?? "?").join(", ");

  return (
    <Stack gap={4}>
      <Heading level={1}>{t("Tax estimate")}</Heading>
      <Field label={t("Year")}>
        <Select value={year} onChange={(event) => setYear(Number(event.target.value))}>{years.map((value) => <option key={value} value={value}>{value}</option>)}</Select>
      </Field>
      {estimate.leftOut.length > 0 && <Chip tone="neutral">{t("No tax rate set for")} {estimate.leftOut.join(", ")}: {t("left out")}.</Chip>}
      <StatTiles>
        <StatTile label={`${t("Tax on sales")} (${baseCurrency})`} value={money(estimate.total - estimate.dividendTax)} />
        <StatTile label={t("Left to pay on dividends")} value={money(estimate.dividendTax)} />
        <StatTile label={t("Total")} value={money(estimate.total)} />
        <StatTile label={t("Extra if everything sold today")} value={money(estimate.groups.reduce((sum, group) => sum + group.extraIfSoldToday, 0))} />
      </StatTiles>
      <Card title={t("By tax rate (accounts with the same rate add up)")}>
        <Table
          rows={estimate.groups}
          rowKey={(group) => group.rate}
          columns={[
            { key: "rate", label: t("Rate"), render: (group) => `${group.rate}%` },
            { key: "accountIds", label: t("Accounts"), render: (group) => accountNames(group.accountIds) },
            { key: "realized", label: t("Realized gain"), numeric: true, render: (group) => money(group.realized) },
            { key: "tax", label: t("Tax"), numeric: true, render: (group) => money(group.tax) },
            { key: "extraIfSoldToday", label: t("Extra if sold today"), numeric: true, render: (group) => money(group.extraIfSoldToday) },
          ]}
        />
      </Card>
    </Stack>
  );
}
