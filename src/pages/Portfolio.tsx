import { Button, Card, Chip, Columns, Field, Heading, LineChart, Select, Stack, StatTile, StatTiles, Table } from "koi-ui";
import { useMemo, useState } from "react";
import { convertTransactions } from "../calc/fx";
import { changeOver, PERIODS, valueOverTime } from "../calc/portfolioHistory";
import { RecordModal, useCollection, useSingle } from "../data";
import { parseTags } from "../portfolio/tags";
import { useFx } from "../fx/FxRates";
import { breakdown, buildPortfolio, STALE_AFTER_MS } from "../portfolio/rows";
import { useCloses } from "../prices/HistoryUpdates";
import { usePriceUpdates } from "../prices/PriceUpdates";
import { useRuleResults } from "../portfolio/useRuleResults";
import { PositionChart } from "./PositionChart";

const money = (value: number) => value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
const signed = (value: number) => `${value >= 0 ? "+" : ""}${money(value)}`;

function age(fetchedAt: string) {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(fetchedAt)) / 60000));
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
}

export function Portfolio() {
  const { records: allTransactions } = useCollection("transactions");
  const { records: allAccounts } = useCollection("accounts");
  const { records: instruments } = useCollection("instruments");
  const { records: prices } = useCollection("prices");
  const { records: plans } = useCollection("plans");
  const { records: allBonds } = useCollection("bonds");
  const { refresh, refreshing, error } = usePriceUpdates();
  const { toBase, baseCurrency, rates } = useFx();
  const closes = useCloses();
  const ruleResults = useRuleResults();
  const { value: settings } = useSingle("settings");
  const [accountId, setAccountId] = useState(""); // "" = all accounts
  const [tag, setTag] = useState(""); // "" = every tag
  const [planning, setPlanning] = useState<{ accountId: string; instrumentId: string; ticker: string } | null>(null);
  const [charted, setCharted] = useState<{ instrumentId: string; ticker: string } | null>(null);

  // A holding's tags are its instrument's tags plus its own.
  const tagsOf = (account: string, instrument: string) => [
    ...parseTags(instruments.find((candidate) => candidate.id === instrument)?.tags ?? ""),
    ...parseTags(plans.find((entry) => entry.accountId === account && entry.instrumentId === instrument)?.tags ?? ""),
  ];
  const allTags = [...new Set(allTransactions.flatMap((transaction) => (transaction.instrumentId ? tagsOf(transaction.accountId, transaction.instrumentId) : [])))].sort();

  const bonds = allBonds.filter((bond) => (!accountId || bond.accountId === accountId) && !tag);
  const accounts = accountId ? allAccounts.filter((account) => account.id === accountId) : allAccounts;
  // With a tag chosen only that tag's trades count; cash has no tag, so it is left out then.
  const transactions = allTransactions.filter(
    (transaction) =>
      (!accountId || transaction.accountId === accountId) &&
      (!tag || (transaction.instrumentId !== undefined && tagsOf(transaction.accountId, transaction.instrumentId).includes(tag))),
  );

  const convertedTransactions = useMemo(
    () => convertTransactions(transactions, rates, new Map(allAccounts.map((account) => [account.id, account.currency])), baseCurrency, settings.costFxRule),
    [transactions, rates, allAccounts, baseCurrency, settings.costFxRule],
  );
  const portfolio = buildPortfolio({ transactions, accounts, instruments, prices, plans, bonds, toBase, convertedTransactions, baseCurrency });
  const { rows, bondRows, counted, invested, cost, gain, cash } = portfolio;
  const attention = [...portfolio.attention, ...ruleResults.filter((result) => !result.ok).map((result) => `Rule broken: ${result.message}`)];
  // Net dividends received, converted at each payment's rate: part of the return besides the price gain.
  const dividends = convertedTransactions.filter((tx) => tx.type === "dividend").reduce((sum, tx) => sum + (tx.amount ?? 0) - (tx.taxWithheld ?? 0), 0);
  const currencyGain = counted.reduce((sum, row) => sum + (row.currencyGainBase ?? 0), 0);

  const history = useMemo(
    () =>
      valueOverTime({
        transactions,
        closes,
        currencyOf: new Map(instruments.flatMap((instrument) => (instrument.currency ? [[instrument.id, instrument.currency] as const] : []))),
        accountCurrency: new Map(accounts.map((account) => [account.id, account.currency])),
        rates,
        base: baseCurrency,
        bonds: bonds.filter((bond) => accounts.some((account) => account.id === bond.accountId)),
      }),
    [transactions, closes, instruments, accounts, rates, baseCurrency, bonds],
  );

  const tone = gain >= 0 ? "gain" : "loss";
  return (
    <Stack gap={4}>
      <Heading level={1} actions={<Button onClick={() => void refresh()} disabled={refreshing}>{refreshing ? "Refreshing…" : "Refresh prices"}</Button>}>
        Portfolio
      </Heading>
      <Field label="Account">
        <Select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
          <option value="">All accounts</option>
          {allAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
        </Select>
      </Field>
      {allTags.length > 0 && (
        <Field label="Tag">
          <Select value={tag} onChange={(event) => setTag(event.target.value)}>
            <option value="">All tags</option>
            {allTags.map((name) => <option key={name} value={name}>{name}</option>)}
          </Select>
        </Field>
      )}
      {error && <Chip tone="loss">Prices not updated: {error}</Chip>}
      <StatTiles>
        <StatTile label={`Invested (${baseCurrency})`} value={money(invested)} />
        <StatTile label="Unrealized gain" value={money(gain)} tone={tone} change={cost > 0 ? `${percent(gain / cost)} · currency ${signed(currencyGain)}` : undefined} />
        <StatTile label="Dividends received (net)" value={money(dividends)} />
        {!tag && <StatTile label="Cash" value={money(cash)} />}
        {ruleResults.length > 0 && <StatTile label="Rules" value={`${ruleResults.filter((result) => result.ok).length}/${ruleResults.length}`} tone={ruleResults.every((result) => result.ok) ? "gain" : "loss"} />}
        {!tag && <StatTile label="Total" value={money(invested + cash)} />}
      </StatTiles>

      <Card title="Value over time">
        <Stack gap={3}>
          <LineChart
            label="Portfolio value over time"
            tone={history.length > 1 && history[history.length - 1].total < history[0].total ? "loss" : "gain"}
            points={history.map((point) => ({ x: point.date, y: tag ? point.holdings : point.total }))}
            format={(value) => money(value)}
          />
          <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
            {PERIODS.map(({ label, days }) => {
              const change = changeOver(history, days);
              return <Chip key={label} tone={change ? (change.amount >= 0 ? "gain" : "loss") : "neutral"}>{label} {change ? `${signed(change.amount)} (${percent(change.ratio)})` : "–"}</Chip>;
            })}
          </div>
        </Stack>
      </Card>

      <Columns>
        <Card title="By sector">
          <Table rows={breakdown(counted, invested, (row) => row.sector)} rowKey={(row) => row.name} columns={[{ key: "name", label: "Sector" }, { key: "value", label: "Value", numeric: true, render: (row) => money(row.value) }, { key: "share", label: "Share", numeric: true, render: (row) => percent(row.share) }]} />
        </Card>
        <Card title="By risk">
          <Table rows={breakdown(counted, invested, (row) => row.risk)} rowKey={(row) => row.name} columns={[{ key: "name", label: "Risk" }, { key: "value", label: "Value", numeric: true, render: (row) => money(row.value) }, { key: "share", label: "Share", numeric: true, render: (row) => percent(row.share) }]} />
        </Card>
      </Columns>

      {attention.length > 0 && (
        <Card title="Needs attention">
          <ul>{attention.map((item) => <li key={item}>{item}</li>)}</ul>
        </Card>
      )}

      <Table
        rows={rows}
        rowKey={(row) => row.key}
        onRowClick={(row) => setCharted({ instrumentId: row.instrumentId, ticker: row.ticker })}
        columns={[
          { key: "ticker", label: "Ticker", render: (row) => (row.oversold ? `${row.ticker} (oversold)` : row.ticker) },
          { key: "account", label: "Account" },
          { key: "quantity", label: "Quantity", numeric: true, render: (row) => row.quantity.toLocaleString() },
          { key: "avgCost", label: "Avg cost", numeric: true, render: (row) => money(row.avgCost) },
          {
            key: "price",
            label: "Price",
            numeric: true,
            render: (row) => (row.price ? `${money(row.price.price)} ${row.price.currency} · ${age(row.price.fetchedAt)}${Date.now() - Date.parse(row.price.fetchedAt) > STALE_AFTER_MS ? " (stale)" : ""}` : "no price"),
          },
          { key: "value", label: "Value", numeric: true, render: (row) => (row.value === undefined ? "" : money(row.value)) },
          { key: "gain", label: "Gain", numeric: true, render: (row) => (row.gain === undefined ? "" : money(row.gain)) },
          { key: "weight", label: "Weight", numeric: true, render: (row) => (row.weight ? percent(row.weight) : "") },
          {
            key: "key",
            label: "",
            render: (row) => (
              <Button size="small" variant="link" onClick={(event) => { event.stopPropagation(); setPlanning({ accountId: row.accountId, instrumentId: row.instrumentId, ticker: row.ticker }); }}>Plan</Button>
            ),
          },
        ]}
      />
      {planning && (
        <RecordModal
          collection="plans"
          title={`Plan: ${planning.ticker} in this account`}
          record={plans.find((entry) => entry.accountId === planning.accountId && entry.instrumentId === planning.instrumentId)}
          initial={{ accountId: planning.accountId, instrumentId: planning.instrumentId }}
          fields={{
            accountId: { hidden: true },
            instrumentId: { hidden: true },
            plan: { long: true },
            risk: { label: "Risk here (overrides the company's)", options: [{ value: "", label: "Company's risk" }, { value: "low", label: "low" }, { value: "medium", label: "medium" }, { value: "high", label: "high" }] },
            targetPrice: { label: "Target price" },
            stopPrice: { label: "Stop price" },
            tags: { label: "Tags (comma-separated)" },
          }}
          onClose={() => setPlanning(null)}
        />
      )}
      {bondRows.length > 0 && (
        <Card title="Bonds">
          <Table
            rows={bondRows}
            rowKey={(bond) => bond.id}
            columns={[
              { key: "series", label: "Series" },
              { key: "account", label: "Account" },
              { key: "purchaseDate", label: "Bought" },
              { key: "quantity", label: "Quantity", numeric: true },
              { key: "valuation", label: "Value", numeric: true, render: (bond) => money(bond.valuation.value) },
              { key: "id", label: "Interest", numeric: true, render: (bond) => money(bond.valuation.interest) },
              { key: "accountId", label: "If redeemed today", numeric: true, render: (bond) => money(bond.valuation.ifRedeemedToday) },
            ]}
          />
        </Card>
      )}
      {charted && <PositionChart title={charted.ticker} instrumentId={charted.instrumentId} transactions={transactions} onClose={() => setCharted(null)} />}
    </Stack>
  );
}
