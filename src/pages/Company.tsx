import { Button, Card, Field, Heading, LineChart, Select, Stack, StatTile, StatTiles, Table } from "koi-ui";
import { useMemo, useState } from "react";
import { convertTransactions } from "../calc/fx";
import { valueHistory } from "../calc/positions";
import { RecordModal, useCollection, useSingle } from "../data";
import { useFx } from "../fx/FxRates";
import { buildPortfolio } from "../portfolio/rows";
import { useCloses } from "../prices/HistoryUpdates";
import { InstrumentModal } from "./Instruments";
import { NoteEditor } from "./NoteEditor";

const money = (value: number) => value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

/** One page per company: its numbers (all accounts or one), a chart, the plan, the note and the trades. */
export function Company({ id }: { id: string }) {
  const { records: instruments } = useCollection("instruments");
  const { records: accounts } = useCollection("accounts");
  const { records: allTransactions } = useCollection("transactions");
  const { records: prices } = useCollection("prices");
  const { records: plans } = useCollection("plans");
  const { value: settings } = useSingle("settings");
  const { rates, toBase, baseCurrency } = useFx();
  const closes = useCloses();
  const [accountId, setAccountId] = useState(""); // "" = all accounts
  const [editing, setEditing] = useState(false);
  const [planning, setPlanning] = useState(false);

  const instrument = instruments.find((candidate) => candidate.id === id);
  const trades = allTransactions.filter((transaction) => transaction.instrumentId === id && (!accountId || transaction.accountId === accountId));
  const heldIn = accounts.filter((account) => allTransactions.some((transaction) => transaction.instrumentId === id && transaction.accountId === account.id));
  const converted = useMemo(
    () => convertTransactions(trades, rates, new Map(accounts.map((account) => [account.id, account.currency])), baseCurrency, settings.costFxRule),
    [trades, rates, accounts, baseCurrency, settings.costFxRule],
  );
  const portfolio = buildPortfolio({ transactions: trades, accounts, instruments, prices, plans, bonds: [], toBase, convertedTransactions: converted, baseCurrency });
  const rows = portfolio.rows.filter((row) => row.instrumentId === id);
  const quantity = rows.reduce((sum, row) => sum + row.quantity, 0);
  const value = portfolio.counted.reduce((sum, row) => sum + (row.valueBase ?? 0), 0);
  const gain = portfolio.gain;
  const values = valueHistory(trades, closes.get(id) ?? []);
  const plan = plans.find((candidate) => candidate.instrumentId === id && candidate.accountId === accountId);

  if (!instrument) return <Heading level={1}>Company not found</Heading>;
  return (
    <Stack gap={4}>
      <Heading level={1} actions={<><Button onClick={() => { location.hash = "instruments"; }}>All instruments</Button><Button onClick={() => setEditing(true)}>Edit</Button></>}>
        {instrument.ticker}{instrument.name ? ` · ${instrument.name}` : ""}
      </Heading>
      <Field label="Account">
        <Select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
          <option value="">All accounts</option>
          {heldIn.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
        </Select>
      </Field>
      <StatTiles>
        <StatTile label="Quantity" value={quantity.toLocaleString()} />
        <StatTile label={`Value (${baseCurrency})`} value={money(value)} />
        <StatTile label="Unrealized gain" value={money(gain)} tone={gain >= 0 ? "gain" : "loss"} />
        <StatTile label="Sector · risk" value={`${instrument.sector || "–"} · ${instrument.risk}`} />
        {rows.length > 0 && portfolio.invested > 0 && <StatTile label="Weight in invested" value={percent(value / portfolio.invested)} />}
      </StatTiles>
      <Card title="Value over time">
        <LineChart label={`Value of ${instrument.ticker}`} tone={values.length > 1 && values[values.length - 1].value < values[0].value ? "loss" : "gain"} points={values.map((point) => ({ x: point.date, y: point.value }))} format={money} />
      </Card>
      <Card title="Plan">
        {accountId ? (
          <Stack gap={2}>
            <p>{plan?.plan || "No plan yet."}</p>
            <p>Target {plan?.targetPrice ?? "–"} · Stop {plan?.stopPrice ?? "–"} · Risk here {plan?.risk || "company's"}</p>
            <div><Button onClick={() => setPlanning(true)}>Edit plan</Button></div>
          </Stack>
        ) : (
          <p>Choose an account to see or edit its plan.</p>
        )}
      </Card>
      <Card title="Note">
        <NoteEditor instrumentId={id} title={instrument.ticker} />
      </Card>
      <Card title="Trades">
        <Table
          rows={[...trades].sort((a, b) => b.date.localeCompare(a.date))}
          rowKey={(trade) => trade.id}
          columns={[
            { key: "date", label: "Date" },
            { key: "type", label: "Type" },
            { key: "accountId", label: "Account", render: (trade) => accounts.find((account) => account.id === trade.accountId)?.name ?? "?" },
            { key: "quantity", label: "Quantity", numeric: true },
            { key: "unitPrice", label: "Unit price", numeric: true },
            { key: "fee", label: "Fee", numeric: true },
            { key: "amount", label: "Amount", numeric: true },
          ]}
        />
      </Card>
      {editing && <InstrumentModal record={instrument} onClose={() => setEditing(false)} />}
      {planning && accountId && (
        <RecordModal
          collection="plans"
          title={`Plan: ${instrument.ticker}`}
          record={plan}
          initial={{ accountId, instrumentId: id }}
          fields={{
            accountId: { hidden: true },
            instrumentId: { hidden: true },
            plan: { long: true },
            risk: { label: "Risk here (overrides the company's)", options: [{ value: "", label: "Company's risk" }, { value: "low", label: "low" }, { value: "medium", label: "medium" }, { value: "high", label: "high" }] },
            targetPrice: { label: "Target price" },
            stopPrice: { label: "Stop price" },
            tags: { label: "Tags (comma-separated)" },
          }}
          onClose={() => setPlanning(false)}
        />
      )}
    </Stack>
  );
}
