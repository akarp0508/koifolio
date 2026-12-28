import { t, locale } from "../i18n";
import { axisNumber, money, percent, signed, toneOf } from "../format";
import { Button, CandleChart, Card, Chip, Heading, LineChart, ResizableRow, SortPicker, Stack, StatStrip, StatTile, StatTiles, Table, Tabs, type Sort } from "koi-ui";
import { useEffect, useMemo, useState } from "react";
import { convertTransactions } from "../calc/fx";
import { avgBuyPrice, valueHistory } from "../calc/positions";
import { RecordModal, useCollection, useSingle } from "../data";
import { useFx } from "../fx/FxRates";
import { buildPortfolio } from "../portfolio/rows";
import { useCloses, useFullHistory } from "../prices/HistoryUpdates";
import { changeOver } from "../calc/portfolioHistory";
import { isStalePrice, priceAge, RiskLevel } from "../portfolio/display";
import { useLayout } from "../portfolio/layout";
import { parseTags } from "../portfolio/tags";
import { InstrumentModal } from "./Instruments";
import { NoteCard } from "./NoteCard";
import { EventsCard } from "./Events";
import { PlanModal } from "./PlanModal";
import { TransactionModal, useTransactionList } from "./TransactionList";

// How far back the price chart looks, in days; "all" is the whole stored history.
const RANGES = [{ id: "1M", days: 31 }, { id: "3M", days: 92 }, { id: "1Y", days: 366 }, { id: "3Y", days: 3 * 366 }, { id: "5Y", days: 5 * 366 }, { id: "all", days: Infinity }];
// The stock's price change over these periods, in a strip under its chart.
const RETURN_PERIODS = [{ label: "3M", days: 91 }, { label: "6M", days: 182 }, { label: "1Y", days: 365 }, { label: "3Y", days: 1096 }, { label: "5Y", days: 1826 }];

// "" for "all": every date sorts after it (and Infinity days back is no valid date).
const daysAgo = (days: number) => (days === Infinity ? "" : new Date(Date.now() - days * 86400000).toISOString().slice(0, 10));

/** How far a plan's price is from the price now, as a chip: green above, red below. */
function Distance({ to, from }: { to?: number; from?: number }) {
  if (to === undefined || !from) return null;
  const change = to / from - 1;
  return <Chip tone={toneOf(change)}>{`${change > 0 ? "+" : ""}${percent(change)}`}</Chip>;
}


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
  const [chosenAccount, setAccountId] = useState(""); // "" = all accounts
  const [editing, setEditing] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [pricing, setPricing] = useState(false);
  const { update: updatePrice, create: createPrice } = useCollection("prices");

  const instrument = instruments.find((candidate) => candidate.id === id);
  const heldIn = accounts.filter((account) => allTransactions.some((transaction) => transaction.instrumentId === id && transaction.accountId === account.id));
  // Held in one account only: that account is the page's only tab, so "all accounts" would say the same.
  const accountId = heldIn.length === 1 ? heldIn[0].id : chosenAccount;
  const trades = allTransactions.filter((transaction) => transaction.instrumentId === id && (!accountId || transaction.accountId === accountId));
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
  const days = closes.get(id) ?? [];
  const closeHistory = useMemo(() => days.map((day) => ({ date: day.date, total: day.close })), [days]); // for the returns under the chart
  const values = valueHistory(trades, days);
  const plan = plans.find((candidate) => candidate.instrumentId === id && candidate.accountId === accountId);
  const price = prices.find((candidate) => candidate.instrumentId === id);
  const priceCurrency = price?.currency ?? instrument?.currency ?? "";
  const avgPaid = avgBuyPrice(trades);
  const [range, setRange] = useState("3M");
  // "All" means everything the source has, not just the five years kept for every instrument.
  const askFullHistory = useFullHistory();
  useEffect(() => { if (range === "all") askFullHistory(id); }, [range, id, askFullHistory]);
  const shownDays = days.filter((day) => day.date >= daysAgo(RANGES.find((choice) => choice.id === range)!.days));
  const [addingTrade, setAddingTrade] = useState(false);
  const [editingTrade, setEditingTrade] = useState<string>();
  const [tradesSort, setTradesSort] = useState<Sort>();
  const tradeList = useTransactionList(trades);
  const { layout, setHeight } = useLayout("koifolio.company.layout"); // one layout for every company page

  if (!instrument) return <Heading level={1}>{t("Company not found")}</Heading>;
  const cost = portfolio.cost;
  return (
    <Stack gap={4}>
      <Stack gap={1}>
        <Heading
          level={1}
          actions={
            <>
              <Button icon="←" onClick={() => { location.hash = "instruments"; }}>{t("All instruments")}</Button>
              <Button icon="✎" onClick={() => setEditing(true)}>{t("Edit")}</Button>
              <Button icon="₴" onClick={() => setPricing(true)}>{t("Set price manually")}</Button>
            </>
          }
        >
          <RiskLevel risk={instrument.risk} /> {instrument.ticker}{instrument.name ? ` · ${instrument.name}` : ""}
        </Heading>
        {/* Quiet line under the title: the sector, then the tags. */}
        <div style={{ color: "var(--muted)" }}>
          {instrument.sector} {parseTags(instrument.tags).map((tag) => <Chip key={tag}>{tag}</Chip>)}
        </div>
      </Stack>
      {/* The page below follows the chosen tab, so the tabs themselves carry no content. */}
      <Tabs
        label={t("Account")}
        value={accountId}
        onChange={setAccountId}
        tabs={[...(heldIn.length > 1 ? [{ id: "", label: t("All accounts"), content: null }] : []), ...heldIn.map((account) => ({ id: account.id, label: account.name, content: null }))]}
      />
      <StatTiles>
        <StatTile wide label={`${t("Value")} (${baseCurrency})`} value={money(value)} change={`${quantity.toLocaleString(locale())} ${t("held")}`} changeTone="neutral" />
        <StatTile
          label={t("Price now")}
          value={price ? `${money(price.price)} ${price.currency}` : "–"}
          change={price ? (isStalePrice(price) ? `${priceAge(price.fetchedAt)} · ${t("stale")}` : priceAge(price.fetchedAt)) : t("no price")}
          changeTone={price && !isStalePrice(price) ? "neutral" : "loss"}
        />
        <StatTile label={t("Avg cost")} value={avgPaid === undefined ? "–" : `${money(avgPaid)} ${priceCurrency}`} />
        <StatTile label={t("Unrealized gain")} value={signed(gain)} tone={toneOf(gain)} change={cost ? percent(gain / cost) : undefined} />
        {rows.length > 0 && whole.invested > 0 && <StatTile label={t("Weight in invested")} value={percent(value / whole.invested)} />}
      </StatTiles>
      <ResizableRow label={t("Price")} height={layout.heights.price ?? 320} onHeightChange={setHeight("price")} minHeight={220}>
        <Card
          title={`${t("Price")} (${priceCurrency})`}
          actions={<Tabs label={t("Range")} value={range} onChange={setRange} tabs={RANGES.map((choice) => ({ id: choice.id, label: choice.id === "all" ? t("All|range") : choice.id, content: null }))} />}
        >
          {/* Stack fill lets the chart grow with its resizable row. */}
          <Stack fill>
            <CandleChart
              label={`${t("Price")} ${instrument.ticker}`}
              candles={shownDays}
              format={money}
              tickFormat={axisNumber}
              reference={avgPaid === undefined ? undefined : { value: avgPaid, name: t("Avg cost") }}
              names={{ open: t("Open"), high: t("High"), low: t("Low"), close: t("Close") }}
              fill
            />
            <StatStrip
              label={t("Price change")}
              items={RETURN_PERIODS.map(({ label, days: periodDays }) => {
                const change = changeOver(closeHistory, periodDays);
                return { label, value: change ? `${change.ratio >= 0 ? "+" : ""}${percent(change.ratio)}` : "–", tone: change ? toneOf(change.ratio) : undefined };
              })}
            />
          </Stack>
        </Card>
      </ResizableRow>
      <ResizableRow label={t("Value over time")} height={layout.heights.value ?? 320} onHeightChange={setHeight("value")} minHeight={220}>
        <Card title={`${t("Value over time")} (${priceCurrency})`}>
          {/* Stack fill lets the chart grow with its resizable row. */}
          <Stack fill>
            <LineChart
              label={`${t("Value")} ${instrument.ticker}`}
              tone={values.length > 0 && values[values.length - 1].value < values[values.length - 1].cost ? "loss" : "gain"}
              points={values.map((point) => ({ x: point.date, y: point.value }))}
              reference={values.map((point) => ({ x: point.date, y: point.cost }))}
              names={{ line: t("Value"), reference: t("Cost"), difference: t("Gain") }}
              format={money}
              tickFormat={axisNumber}
              fromZero
              fill
            />
          </Stack>
        </Card>
      </ResizableRow>
      {/* A plan belongs to one account, so it shows only on an account's tab. */}
      {accountId && (
        <Card title={t("Plan")} actions={<Button icon="✎" onClick={() => setPlanning(true)}>{t("Edit")}</Button>}>
          <Stack gap={2}>
            <p>{plan?.plan || t("No plan yet.")}</p>
            <p>
              {t("Target")} {plan?.targetPrice === undefined ? "–" : `${money(plan.targetPrice)} ${priceCurrency}`} <Distance to={plan?.targetPrice} from={price?.price} />
              {" · "}
              {t("Stop")} {plan?.stopPrice === undefined ? "–" : `${money(plan.stopPrice)} ${priceCurrency}`} <Distance to={plan?.stopPrice} from={price?.price} />
              {" · "}
              {t("Risk here")} {plan?.risk ? t(plan.risk) : t("company's")}
            </p>
          </Stack>
        </Card>
      )}
      <NoteCard instrumentId={id} title={instrument.ticker} />
      <EventsCard instrumentId={id} />
      <Card
        title={t("Trades")}
        actions={<><SortPicker columns={tradeList.columns} sort={tradesSort} onChange={setTradesSort} label={t("Sort by")} /><Button variant="primary" icon="+" onClick={() => setAddingTrade(true)}>{t("Add transaction")}</Button></>}
      >
        <Table
          rows={tradeList.rows}
          rowKey={(trade) => trade.id}
          onRowClick={(trade) => setEditingTrade(trade.id)}
          columns={tradeList.columns}
          sort={tradesSort}
          onSortChange={setTradesSort}
          narrow={tradeList.narrow}
        />
      </Card>
      {addingTrade && <TransactionModal initial={{ instrumentId: id, ...(accountId ? { accountId } : {}) }} onClose={() => setAddingTrade(false)} />}
      {editingTrade && <TransactionModal record={allTransactions.find((tx) => tx.id === editingTrade)} onClose={() => setEditingTrade(undefined)} />}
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
      {planning && accountId && <PlanModal accountId={accountId} instrumentId={id} onClose={() => setPlanning(false)} />}
    </Stack>
  );
}
