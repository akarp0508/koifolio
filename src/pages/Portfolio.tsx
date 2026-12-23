import { Button, Card, Chip, Columns, Field, Heading, LineChart, Select, Stack, StatTile, StatTiles, Table } from "koi-ui";
import { useMemo, useState } from "react";
import { changeOver, PERIODS, valueOverTime } from "../calc/portfolioHistory";
import { useCollection } from "../data";
import { useFx } from "../fx/FxRates";
import { breakdown, buildPortfolio, STALE_AFTER_MS } from "../portfolio/rows";
import { useCloses } from "../prices/HistoryUpdates";
import { usePriceUpdates } from "../prices/PriceUpdates";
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
  const { refresh, refreshing, error } = usePriceUpdates();
  const { toBase, baseCurrency, rates } = useFx();
  const closes = useCloses();
  const [accountId, setAccountId] = useState(""); // "" = all accounts
  const [charted, setCharted] = useState<{ instrumentId: string; ticker: string } | null>(null);

  const accounts = accountId ? allAccounts.filter((account) => account.id === accountId) : allAccounts;
  const transactions = accountId ? allTransactions.filter((transaction) => transaction.accountId === accountId) : allTransactions;

  const portfolio = buildPortfolio({ transactions, accounts, instruments, prices, toBase, baseCurrency });
  const { rows, counted, invested, cost, gain, cash, attention } = portfolio;

  const history = useMemo(
    () =>
      valueOverTime({
        transactions,
        closes,
        currencyOf: new Map(instruments.flatMap((instrument) => (instrument.currency ? [[instrument.id, instrument.currency] as const] : []))),
        accountCurrency: new Map(accounts.map((account) => [account.id, account.currency])),
        rates,
        base: baseCurrency,
      }),
    [transactions, closes, instruments, accounts, rates, baseCurrency],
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
      {error && <Chip tone="loss">Prices not updated: {error}</Chip>}
      <StatTiles>
        <StatTile label={`Invested (${baseCurrency})`} value={money(invested)} />
        <StatTile label="Unrealized gain" value={money(gain)} tone={tone} change={cost > 0 ? percent(gain / cost) : undefined} />
        <StatTile label="Cash" value={money(cash)} />
        <StatTile label="Total" value={money(invested + cash)} />
      </StatTiles>

      <Card title="Value over time">
        <Stack gap={3}>
          <LineChart
            label="Portfolio value over time"
            tone={history.length > 1 && history[history.length - 1].total < history[0].total ? "loss" : "gain"}
            points={history.map((point) => ({ x: point.date, y: point.total }))}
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
        ]}
      />
      {charted && <PositionChart title={charted.ticker} instrumentId={charted.instrumentId} transactions={transactions} onClose={() => setCharted(null)} />}
    </Stack>
  );
}
