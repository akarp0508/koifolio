import { Button, Chip, Heading, Stack, StatTile, StatTiles, Table } from "koi-ui";
import { useState } from "react";
import { cashBalances, computePositions } from "../calc/positions";
import { useCollection } from "../data";
import { PositionChart } from "./PositionChart";
import { useFx } from "../fx/FxRates";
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
  const { refresh, refreshing, error } = usePriceUpdates();
  const { toBase, baseCurrency } = useFx();
  const [charted, setCharted] = useState<{ instrumentId: string; ticker: string } | null>(null);

  const tickers = new Map(instruments.map((instrument) => [instrument.id, instrument.ticker]));
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const priceOf = new Map(prices.map((price) => [price.instrumentId, price]));

  const open = computePositions(transactions, accounts).filter((position) => position.quantity > 1e-9);
  const rows = open.map((position) => {
    const price = priceOf.get(position.instrumentId);
    const value = price ? position.quantity * price.price : undefined;
    const accountCurrency = accounts.find((account) => account.id === position.accountId)?.currency ?? baseCurrency;
    const valueBase = price && value !== undefined ? toBase(value, price.currency) : undefined;
    const costBase = toBase(position.cost, accountCurrency);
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
      valueBase,
      gainBase: valueBase !== undefined && costBase !== undefined ? valueBase - costBase : undefined,
      costBase,
      weight: 0,
      oversold: position.oversold,
    };
  });

  // Totals are in the base currency; a position without a price or a rate is left out and counted below.
  const counted = rows.filter((row) => row.valueBase !== undefined && row.costBase !== undefined);
  const skipped = rows.length - counted.length;
  const invested = counted.reduce((sum, row) => sum + (row.valueBase ?? 0), 0);
  const gain = counted.reduce((sum, row) => sum + (row.gainBase ?? 0), 0);
  const cost = counted.reduce((sum, row) => sum + (row.costBase ?? 0), 0);
  const cash = [...cashBalances(transactions)].reduce((sum, [accountId, balance]) => {
    const currency = accounts.find((account) => account.id === accountId)?.currency ?? baseCurrency;
    return sum + (toBase(balance, currency) ?? 0);
  }, 0);
  for (const row of counted) row.weight = invested > 0 ? (row.valueBase ?? 0) / invested : 0;

  const tone = gain >= 0 ? "gain" : "loss";
  return (
    <Stack gap={4}>
      <Heading level={1} actions={<Button onClick={() => void refresh()} disabled={refreshing}>{refreshing ? "Refreshing…" : "Refresh prices"}</Button>}>
        Portfolio
      </Heading>
      {error && <Chip tone="loss">Prices not updated: {error}</Chip>}
      <StatTiles>
        <StatTile label={`Invested (${baseCurrency})`} value={money(invested)} />
        <StatTile label="Unrealized gain" value={money(gain)} tone={tone} change={cost > 0 ? percent(gain / cost) : undefined} />
        <StatTile label="Cash" value={money(cash)} />
        <StatTile label="Total" value={money(invested + cash)} />
      </StatTiles>
      {skipped > 0 && <Chip tone="neutral">{skipped} position(s) are not in the totals (no price or exchange rate yet).</Chip>}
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
