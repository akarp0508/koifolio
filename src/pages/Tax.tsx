import { t } from "../i18n";
import { money, signed, toneOf } from "../format";
import { Card, Chip, Heading, Select, Stack, StatTile, StatTiles, Table, Toned } from "koi-ui";
import { useState } from "react";
import { useCollection } from "../data";
import { useFx } from "../fx/FxRates";
import { useTaxEstimate } from "../portfolio/useTaxEstimate";

/** The tax for a calendar year on sales and dividends, in the base currency. A rough estimate, not tax advice. */
export function Tax() {
  const { records: transactions } = useCollection("transactions");
  const { records: accounts } = useCollection("accounts");
  const { baseCurrency } = useFx();
  const [year, setYear] = useState(new Date().getFullYear());
  const estimate = useTaxEstimate(year);
  const years = [...new Set([new Date().getFullYear(), ...transactions.map((tx) => Number(tx.date.slice(0, 4)))])].sort((a, b) => b - a);
  const accountNames = (ids: string[]) => ids.map((id) => accounts.find((account) => account.id === id)?.name ?? "?").join(", ");

  const extra = estimate.groups.reduce((sum, group) => sum + group.extraIfSoldToday, 0);
  type Group = (typeof estimate.groups)[number];
  const realizedOf = (group: Group) => <Toned tone={toneOf(group.realized)}>{signed(group.realized)}</Toned>;
  const rateOf = (group: Group) => `${group.rate}%`;

  return (
    <Stack gap={4}>
      <Heading
        level={1}
        actions={<Select aria-label={t("Year")} value={year} onChange={(event) => setYear(Number(event.target.value))}>{years.map((value) => <option key={value} value={value}>{value}</option>)}</Select>}
      >
        {t("Tax estimate")}
      </Heading>
      {estimate.leftOut.length > 0 && <Chip tone="warning">{t("No tax rate set for")} {estimate.leftOut.join(", ")}: {t("left out")}.</Chip>}
      <StatTiles>
        <StatTile wide label={`${t("Total")} (${baseCurrency})`} value={money(estimate.total)} />
        <StatTile label={`${t("Tax on sales")} (${baseCurrency})`} value={money(estimate.total - estimate.dividendTax)} />
        <StatTile label={t("Left to pay on dividends")} value={money(estimate.dividendTax)} />
        <StatTile label={t("Extra if everything sold today")} value={money(extra)} />
      </StatTiles>
      <Card title={t("By tax rate (accounts with the same rate add up)")}>
        <Table
          rows={estimate.groups}
          rowKey={(group) => group.rate}
          columns={[
            { key: "rate", label: t("Rate"), render: rateOf },
            { key: "accountIds", label: t("Accounts"), render: (group) => accountNames(group.accountIds) },
            { key: "realized", label: t("Realized gain"), numeric: true, render: realizedOf },
            { key: "tax", label: t("Tax"), numeric: true, render: (group) => money(group.tax) },
            { key: "extraIfSoldToday", label: t("Extra if sold today"), numeric: true, render: (group) => money(group.extraIfSoldToday) },
          ]}
          // On a phone: the rate and its accounts with the tax; the realized gain with the extra if sold today.
          narrow={(group) => ({
            title: <>{rateOf(group)} · {accountNames(group.accountIds)}</>,
            value: `${money(group.tax)} ${baseCurrency}`,
            subtitle: <>{t("realized")} {realizedOf(group)}</>,
            detail: `+${money(group.extraIfSoldToday)} ${t("if sold today")}`,
          })}
        />
      </Card>
    </Stack>
  );
}
