import { t, locale } from "../i18n";
import { Button, Card, Heading, LineChart, Stack, StatTile, StatTiles, Table, Tabs } from "koi-ui";
import { useMemo, useState } from "react";
import { convertTransactions } from "../calc/fx";
import { valueHistory } from "../calc/positions";
import { RecordModal, useCollection, useSingle } from "../data";
import { useFx } from "../fx/FxRates";
import { buildPortfolio } from "../portfolio/rows";
import { useCloses } from "../prices/HistoryUpdates";
import { InstrumentModal } from "./Instruments";
import { NoteEditor } from "./NoteEditor";

const money = (value: number) => value.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = (value: number) => value.toLocaleString(locale(), { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** One page per company: its numbers (all accounts or one), a chart, the plan, the note and the trades. */
export function Company({ id }: { id: string }) {
  const { records: instruments } = useCollection("instruments");
  const { records: accounts } = useCollection("accounts");
  const { records: allTransactions } = useCollection("transactions");
  const { records: prices } = useCollection("prices");
  const { records: plans } = useCollection("plans");
  const { records: bonds } = useCollection("bonds");
  const { value: settings } = useSingle("settings");
  const { rates, toBase, baseCurrency } = useFx();
  const closes = useCloses();
  const [accountId, setAccountId] = useState(""); // "" = all accounts
  const [editing, setEditing] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [pricing, setPricing] = useState(false);
  const { update: updatePrice, create: createPrice } = useCollection("prices");

  const instrument = instruments.find((candidate) => candidate.id === id);
  const trades = allTransactions.filter((transaction) => transaction.instrumentId === id && (!accountId || transaction.accountId === accountId));
  const heldIn = accounts.filter((account) => allTransactions.some((transaction) => transaction.instrumentId === id && transaction.accountId === account.id));
  const converted = useMemo(
    () => convertTransactions(trades, rates, new Map(accounts.map((account) => [account.id, account.currency])), baseCurrency, settings.costFxRule),
    [trades, rates, accounts, baseCurrency, settings.costFxRule],
  );
  const portfolio = buildPortfolio({ transactions: trades, accounts, instruments, prices, plans, bonds: [], toBase, convertedTransactions: converted, baseCurrency });
  // The whole portfolio in the same account choice, for this company's weight in it.
  const scope = allTransactions.filter((transaction) => !accountId || transaction.accountId === accountId);
  const convertedScope = useMemo(
    () => convertTransactions(scope, rates, new Map(accounts.map((account) => [account.id, account.currency])), baseCurrency, settings.costFxRule),
    [scope, rates, accounts, baseCurrency, settings.costFxRule],
  );
  const whole = buildPortfolio({ transactions: scope, accounts, instruments, prices, plans, bonds: bonds.filter((bond) => !accountId || bond.accountId === accountId), toBase, convertedTransactions: convertedScope, baseCurrency });
  const rows = portfolio.rows.filter((row) => row.instrumentId === id);
  const quantity = rows.reduce((sum, row) => sum + row.quantity, 0);
  const value = portfolio.counted.reduce((sum, row) => sum + (row.valueBase ?? 0), 0);
  const gain = portfolio.gain;
  const values = valueHistory(trades, closes.get(id) ?? []);
  const plan = plans.find((candidate) => candidate.instrumentId === id && candidate.accountId === accountId);

  if (!instrument) return <Heading level={1}>{t("Company not found")}</Heading>;
  return (
    <Stack gap={4}>
      <Heading level={1} actions={<><Button onClick={() => { location.hash = "instruments"; }}>{t("All instruments")}</Button><Button onClick={() => setPricing(true)}>{t("Set price manually")}</Button><Button onClick={() => setEditing(true)}>{t("Edit")}</Button></>}>
        {instrument.ticker}{instrument.name ? ` · ${instrument.name}` : ""}
      </Heading>
      {/* The page below follows the chosen tab, so the tabs themselves carry no content. */}
      <Tabs
        label={t("Account")}
        value={accountId}
        onChange={setAccountId}
        tabs={[{ id: "", label: t("All accounts"), content: null }, ...heldIn.map((account) => ({ id: account.id, label: account.name, content: null }))]}
      />
      <StatTiles>
        <StatTile label={t("Quantity")} value={quantity.toLocaleString(locale())} />
        <StatTile label={`${t("Value")} (${baseCurrency})`} value={money(value)} />
        <StatTile label={t("Unrealized gain")} value={money(gain)} tone={gain >= 0 ? "gain" : "loss"} />
        <StatTile label={t("Sector · risk")} value={`${instrument.sector || "–"} · ${instrument.risk}`} />
        {rows.length > 0 && whole.invested > 0 && <StatTile label={t("Weight in invested")} value={percent(value / whole.invested)} />}
      </StatTiles>
      <Card title={t("Value over time")}>
        <LineChart label={`Value of ${instrument.ticker}`} tone={values.length > 1 && values[values.length - 1].value < values[0].value ? "loss" : "gain"} points={values.map((point) => ({ x: point.date, y: point.value }))} format={money} />
      </Card>
      <Card title={t("Plan")}>
        {accountId ? (
          <Stack gap={2}>
            <p>{plan?.plan || t("No plan yet.")}</p>
            <p>{t("Target")} {plan?.targetPrice ?? "–"} · {t("Stop")} {plan?.stopPrice ?? "–"} · {t("Risk here")} {plan?.risk ? t(plan.risk) : t("company's")}</p>
            <div><Button onClick={() => setPlanning(true)}>{t("Edit plan")}</Button></div>
          </Stack>
        ) : (
          <p>{t("Choose an account to see or edit its plan.")}</p>
        )}
      </Card>
      <Card title={t("Note")}>
        <NoteEditor instrumentId={id} title={instrument.ticker} />
      </Card>
      <Card title={t("Trades")}>
        <Table
          rows={[...trades].sort((a, b) => b.date.localeCompare(a.date))}
          rowKey={(trade) => trade.id}
          columns={[
            { key: "date", label: t("Date") },
            { key: "type", label: t("Type"), render: (trade) => t(trade.type) },
            { key: "accountId", label: t("Account"), render: (trade) => accounts.find((account) => account.id === trade.accountId)?.name ?? "?" },
            { key: "quantity", label: t("Quantity"), numeric: true, render: (trade) => trade.quantity ?? "" },
            { key: "unitPrice", label: t("Unit price"), numeric: true, render: (trade) => trade.unitPrice ?? "" },
            { key: "fee", label: t("Fee"), numeric: true, render: (trade) => trade.fee ?? "" },
            { key: "amount", label: t("Amount"), numeric: true, render: (trade) => trade.amount ?? "" },
          ]}
        />
      </Card>
      {pricing && (
        <RecordModal
          collection="prices"
          title={t("Manual price")}
          record={prices.find((price) => price.instrumentId === id)}
          initial={{ instrumentId: id, currency: instrument.currency ?? baseCurrency }}
          fields={{ instrumentId: { hidden: true }, fetchedAt: { hidden: true }, source: { hidden: true }, price: { label: t("Price") }, currency: { label: t("Currency") } }}
          onSave={async ({ price, currency }) => {
            const fields = { instrumentId: id, price: Number(price), currency: String(currency).toUpperCase(), fetchedAt: new Date().toISOString(), source: "manual" };
            const existing = prices.find((candidate) => candidate.instrumentId === id);
            await (existing ? updatePrice(existing.id, fields) : createPrice(fields));
          }}
          onClose={() => setPricing(false)}
        />
      )}
      {editing && <InstrumentModal record={instrument} onClose={() => setEditing(false)} />}
      {planning && accountId && (
        <RecordModal
          collection="plans"
          title={`${t("Plan")}: ${instrument.ticker}`}
          record={plan}
          initial={{ accountId, instrumentId: id }}
          fields={{
            accountId: { hidden: true },
            instrumentId: { hidden: true },
            plan: { long: true },
            risk: { label: t("Risk here (overrides the company's)"), options: [{ value: "", label: t("Company's risk") }, { value: "low", label: t("low") }, { value: "medium", label: t("medium") }, { value: "high", label: t("high") }] },
            targetPrice: { label: t("Target price") },
            stopPrice: { label: t("Stop price") },
            tags: { label: t("Tags (comma-separated)") },
          }}
          onClose={() => setPlanning(false)}
        />
      )}
    </Stack>
  );
}
