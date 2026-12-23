import { Button, Chip, Heading, Stack, StatTile, StatTiles, Table } from "koi-ui";
import { useState } from "react";
import { cashBalances, computePositions } from "../calc/positions";
import { useCollection, useSingle } from "../data";
import { PositionChart } from "./PositionChart";
import { STALE_AFTER_MS, usePriceUpdates } from "../prices/PriceUpdates";

const money = (value: number) => value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

function age(fetchedAt: string) {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(fetchedAt)) / 60000));
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
}

export function Portfolio() {
  const { records: transactions } = useCollection("transactions");
  const { records: accounts } = useCollection("accounts");
  const { records: instruments } = useCollection("instruments");
  const { records: prices } = useCollection("prices");
  const { value: settings } = useSingle("settings");
  const { refresh, refreshing, error } = usePriceUpdates();
  const [charted, setCharted] = useState<{ instrumentId: string; ticker: string } | null>(null);

  const tickers = new Map(instruments.map((instrument) => [instrument.id, instrument.ticker]));
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const priceOf = new Map(prices.map((price) => [price.instrumentId, price]));

  const open = computePositions(transactions, accounts).filter((position) => position.quantity > 1e-9);
  const rows = open.map((position) => {
    const price = priceOf.get(position.instrumentId);
    const value = price ? position.quantity * price.price : undefined;
    return {
      key: `${position.accountId}|${position.instrumentId}`,
      instrumentId: position.instrumentId,
      accountId: position.accountId,
      ticker: tickers.get(position.instrumentId) ?? "?",
      account: accountNames.get(position.accountId) ?? "?",
      currency: price?.currency,
      quantity: position.quantity,
      avgCost: position.avgCost,
      cost: position.cost,
      price,
      value,
      gain: value === undefined ? undefined : value - position.cost,
      weight: 0,
      oversold: position.oversold,
    };
  });

  // Without exchange rates (a later batch), totals only count what is in the base currency.
  const counted = rows.filter((row) => row.value !== undefined && row.currency === settings.baseCurrency);
  const skipped = rows.length - counted.length;
  const invested = counted.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const gain = counted.reduce((sum, row) => sum + (row.gain ?? 0), 0);
  const cost = counted.reduce((sum, row) => sum + row.cost, 0);
  const cash = [...cashBalances(transactions)].reduce((sum, [accountId, balance]) => {
    return accounts.find((account) => account.id === accountId)?.currency === settings.baseCurrency ? sum + balance : sum;
  }, 0);
  for (const row of counted) row.weight = invested > 0 ? (row.value ?? 0) / invested : 0;

  const tone = gain >= 0 ? "gain" : "loss";
  return (
    <Stack gap={4}>
      <Heading level={1} actions={<Button onClick={() => void refresh()} disabled={refreshing}>{refreshing ? "Refreshing…" : "Refresh prices"}</Button>}>
        Portfolio
      </Heading>
      {error && <Chip tone="loss">Prices not updated: {error}</Chip>}
      <StatTiles>
        <StatTile label={`Invested (${settings.baseCurrency})`} value={money(invested)} />
        <StatTile label="Unrealized gain" value={money(gain)} tone={tone} change={cost > 0 ? percent(gain / cost) : undefined} />
        <StatTile label="Cash" value={money(cash)} />
        <StatTile label="Total" value={money(invested + cash)} />
      </StatTiles>
      {skipped > 0 && <Chip tone="neutral">{skipped} position(s) without a price or in another currency are not in the totals.</Chip>}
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
            render: (row) =>
              row.price ? `${money(row.price.price)} ${row.price.currency} · ${age(row.price.fetchedAt)}${Date.now() - Date.parse(row.price.fetchedAt) > STALE_AFTER_MS ? " (stale)" : ""}` : "no price",
          },
          { key: "value", label: "Value", numeric: true, render: (row) => (row.value === undefined ? "" : money(row.value)) },
          { key: "gain", label: "Gain", numeric: true, render: (row) => (row.gain === undefined ? "" : money(row.gain)) },
          { key: "weight", label: "Weight", numeric: true, render: (row) => (row.weight ? percent(row.weight) : "") },
        ]}
      />
      {charted && (
        <PositionChart title={charted.ticker} instrumentId={charted.instrumentId} transactions={transactions} onClose={() => setCharted(null)} />
      )}
    </Stack>
  );
}
