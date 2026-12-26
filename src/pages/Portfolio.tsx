import { t, locale } from "../i18n";
import { Bars, Button, Card, Chip, Field, FieldRow, Heading, Level, LineChart, Meter, ResizableRow, Select, SortPicker, Stack, StatTile, StatTiles, Table, Toned, type Column, type Sort } from "koi-ui";
import { useMemo, useState, type ReactNode } from "react";
import { convert, convertTransactions } from "../calc/fx";
import { computePositions } from "../calc/positions";
import { changeOver, PERIODS, valueOverTime } from "../calc/portfolioHistory";
import { RecordModal, useCollection, useSingle } from "../data";
import { parseTags } from "../portfolio/tags";
import { useFx } from "../fx/FxRates";
import { breakdown, buildPortfolio, STALE_AFTER_MS } from "../portfolio/rows";
import { useCloses } from "../prices/HistoryUpdates";
import { usePriceUpdates } from "../prices/PriceUpdates";
import { useRuleResults } from "../portfolio/useRuleResults";
import { useTaxEstimate } from "../portfolio/useTaxEstimate";

const money = (value: number) => value.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = (value: number) => value.toLocaleString(locale(), { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const signed = (value: number) => `${value >= 0 ? "+" : ""}${money(value)}`;

// How far back the chart reaches; the period changes under it stay as they are.
const RANGES = [
  { label: "1M", days: 30 },
  { label: "3M", days: 91 },
  { label: "6M", days: 182 },
  { label: "1Y", days: 365 },
  { label: "All", days: Infinity },
] as const;

// The layout is kept per device, like the window size: another screen may want another one.
// `split` is the chart's share of the top row; `heights` are row heights in pixels (absent = the default).
type Layout = { split?: number; heights: Record<string, number | undefined> };
const LAYOUT_KEY = "koifolio.dashboard.layout";
function useLayout() {
  const [layout, setLayout] = useState<Layout>(() => {
    try { return { heights: {}, ...JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? "{}") }; } catch { return { heights: {} }; }
  });
  const change = (update: (current: Layout) => Layout) => setLayout((current) => {
    const next = update(current);
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(next));
    return next;
  });
  return {
    layout,
    setSplit: (split: number | undefined) => change((current) => ({ ...current, split })),
    setHeight: (row: string) => (height: number | undefined) => change((current) => ({ ...current, heights: { ...current.heights, [row]: height } })),
  };
}

// Risk as signal bars: one bar in the gain colour for low, three in the loss colour for high.
const RISK_LEVEL = { low: { level: 1, tone: "gain" }, medium: { level: 2, tone: "warning" }, high: { level: 3, tone: "loss" } } as const;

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
  const [range, setRange] = useState<(typeof RANGES)[number]["label"]>("1Y");
  const { layout, setSplit, setHeight } = useLayout();
  const [holdingsSort, setHoldingsSort] = useState<Sort>();
  const [bondsSort, setBondsSort] = useState<Sort>();
  const year = new Date().getFullYear();
  const tax = useTaxEstimate(year);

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
  const withheld = convertedTransactions.filter((tx) => tx.type === "dividend").reduce((sum, tx) => sum + (tx.taxWithheld ?? 0), 0);
  const currencyGain = counted.reduce((sum, row) => sum + (row.currencyGainBase ?? 0), 0);
  const realized = computePositions(convertedTransactions, accounts).reduce((sum, position) => sum + position.realizedGain, 0);
  const bondsValue = bondRows.reduce((sum, bond) => sum + (bond.valueBase ?? 0), 0);
  const bondsInterest = bondRows.reduce((sum, bond) => sum + (bond.valueBase ?? 0) - (bond.costBase ?? 0), 0);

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
  const toneOf = (value: number): "gain" | "loss" => (value >= 0 ? "gain" : "loss");
  const days = RANGES.find((entry) => entry.label === range)?.days ?? Infinity;
  const latest = history[history.length - 1]?.date;
  const from = latest && days !== Infinity ? new Date(Date.parse(latest) - days * 86400000).toISOString().slice(0, 10) : "";
  const shown = history.filter((point) => point.date >= from);
  // With a tag chosen there is no cash, so neither total nor paid in means anything: the chart shows the holdings alone.
  const chartValue = (point: (typeof history)[number]) => (tag ? point.holdings : point.total);

  // Pieces shared by the table (desktop) and the two-line list (phone).
  type HoldingRow = (typeof rows)[number];
  const riskOf = (row: HoldingRow) => <Level {...RISK_LEVEL[row.risk]} label={`${t("Risk")}: ${t(row.risk)}`} />;
  const isStale = (row: HoldingRow) => !!row.price && row.price.source !== "manual" && Date.now() - Date.parse(row.price.fetchedAt) > STALE_AFTER_MS;
  const warnings = (row: HoldingRow) => (
    <>
      {!row.price && <Chip tone="warning">{t("no price")}</Chip>}
      {isStale(row) && <Chip tone="warning">{t("stale")}</Chip>}
      {row.oversold && <Chip tone="loss">{t("oversold")}</Chip>}
    </>
  );
  const gainOf = (row: HoldingRow) => {
    if (row.gainBase === undefined) return "";
    const tone = toneOf(row.gainBase);
    return (
      <>
        <Toned tone={tone}>{`${signed(row.gainBase)} ${baseCurrency}`}</Toned>
        {row.costBase ? <> <Chip tone={tone}>{percent(row.gainBase / row.costBase)}</Chip></> : null}
      </>
    );
  };
  // Everything about a holding is shown in its account's currency. The average cost already is (what was paid, at the
  // rates of the purchase days); today's price and value are converted at today's rate.
  const currencyOf = new Map(allAccounts.map((account) => [account.id, account.currency]));
  const accountCurrency = (row: HoldingRow) => currencyOf.get(row.accountId) ?? baseCurrency;
  const inAccount = (row: HoldingRow, amount: number) => (row.price ? convert(rates, amount, row.price.currency, accountCurrency(row)) : undefined);
  const priceNow = (row: HoldingRow) => (row.price ? inAccount(row, row.price.price) : undefined);
  const valueNow = (row: HoldingRow) => (row.value === undefined ? undefined : inAccount(row, row.value));
  const inAccountText = (row: HoldingRow, amount: number | undefined) => (amount === undefined ? t("no exchange rate yet") : `${money(amount)} ${accountCurrency(row)}`);
  const pricesOf = (row: HoldingRow) => {
    const paid = money(row.avgCost);
    if (!row.price) return `${paid} ${accountCurrency(row)}`;
    // The arrow glyph sits low next to digits in most phone fonts; lift it to the digits' middle.
    return <>{paid} <span aria-hidden="true" style={{ position: "relative", top: "-0.15em" }}>→</span> {inAccountText(row, priceNow(row))}</>;
  };
  const weightOf = (row: HoldingRow) => (row.weight ? <Meter share={row.weight} text={percent(row.weight)} /> : "");

  const holdingColumns: Column<HoldingRow>[] = [
    { key: "ticker", label: t("Ticker"), render: (row) => <>{riskOf(row)} {row.ticker} {row.oversold && <Chip tone="loss">{t("oversold")}</Chip>}</> },
    { key: "account", label: t("Account") },
    { key: "quantity", label: t("Quantity"), numeric: true, render: (row) => row.quantity.toLocaleString(locale()) },
    { key: "avgCost", label: t("Avg cost"), numeric: true, render: (row) => `${money(row.avgCost)} ${accountCurrency(row)}` },
    {
      key: "price",
      label: t("Price"),
      numeric: true,
      render: (row) => (row.price ? <>{`${inAccountText(row, priceNow(row))} · ${age(row.price.fetchedAt)}`} {isStale(row) && <Chip tone="warning">{t("stale")}</Chip>}</> : <Chip tone="warning">{t("no price")}</Chip>),
    },
    // Sorted by the value in the base currency, so holdings in different currencies compare; shown in the account's currency.
    { key: "valueBase", label: t("Value"), numeric: true, render: (row) => (row.value === undefined ? "" : inAccountText(row, valueNow(row))) },
    // Value and cost can be in different currencies (a USD share bought from a PLN account), so the gain is shown in the base currency.
    { key: "gainBase", label: t("Gain"), numeric: true, render: gainOf },
    { key: "weight", label: t("Weight"), numeric: true, render: weightOf },
    {
      key: "key",
      label: "",
      render: (row) => (
        <Button size="small" variant="link" onClick={(event) => { event.stopPropagation(); setPlanning({ accountId: row.accountId, instrumentId: row.instrumentId, ticker: row.ticker }); }}>{t("Plan")}</Button>
      ),
    },
  ];
  const holdingsTable = (
    <Table
      columns={holdingColumns}
      sort={holdingsSort}
      onSortChange={setHoldingsSort}
      rows={rows}
      rowKey={(row) => row.key}
      onRowClick={(row) => { location.hash = `company/${row.instrumentId}`; }}
      // On a phone: three short lines per holding; the plan is on the company page.
      narrow={(row) => ({
        title: <>{riskOf(row)} {row.ticker} {warnings(row)}</>,
        subtitle: <>{row.quantity.toLocaleString(locale())} · {row.account}</>,
        value: row.valueBase === undefined ? "" : `${money(row.valueBase)} ${baseCurrency}`,
        detail: gainOf(row),
        note: weightOf(row),
        noteDetail: pricesOf(row),
      })}
    />
  );

  const chartCard = (
    <Card
      title={t("Value over time")}
      actions={RANGES.map((entry) => (
        <Button key={entry.label} size="small" variant={entry.label === range ? "primary" : "default"} aria-pressed={entry.label === range} onClick={() => setRange(entry.label)}>
          {t(entry.label)}
        </Button>
      ))}
    >
      <Stack gap={3} fill>
        <LineChart
          fill
          label={t("Portfolio value over time")}
          tone={shown.length > 1 && chartValue(shown[shown.length - 1]) < chartValue(shown[0]) ? "loss" : "gain"}
          points={shown.map((point) => ({ x: point.date, y: chartValue(point) }))}
          reference={tag ? undefined : shown.map((point) => ({ x: point.date, y: point.paidIn }))}
          names={{ line: t("value"), reference: t("what you paid in"), difference: t("gain") }}
          format={(value) => money(value)}
        />
        <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
          {PERIODS.map(({ label, days: periodDays }) => {
            const change = changeOver(history, periodDays);
            return <Chip key={label} tone={change ? toneOf(change.amount) : "neutral"}>{label} {change ? `${signed(change.amount)} (${percent(change.ratio)})` : "–"}</Chip>;
          })}
        </div>
      </Stack>
    </Card>
  );
  const breakdowns = (
    <Stack gap={4}>
      <Card title={t("By sector")}><Bars label={t("By sector")} items={breakdown(counted, invested, (row) => row.sector).map((entry) => ({ label: entry.name, share: entry.share, text: percent(entry.share) }))} /></Card>
      <Card title={t("By risk")}><Bars label={t("By risk")} items={breakdown(counted, invested, (row) => row.risk).map((entry) => ({ label: t(entry.name), share: entry.share, text: percent(entry.share) }))} /></Card>
    </Stack>
  );
  // Bonds with their numbers flattened, so every column sorts; amounts are in the bond account's currency.
  const bondList = bondRows.map((bond) => ({
    ...bond,
    value: bond.valuation.value,
    interest: bond.valuation.interest,
    redeemed: bond.valuation.ifRedeemedToday,
    currency: currencyOf.get(bond.accountId) ?? baseCurrency,
  }));
  type BondListRow = (typeof bondList)[number];
  const interestOf = (bond: BondListRow) => {
    const tone = toneOf(bond.interest);
    return (
      <>
        <Toned tone={tone}>{`${signed(bond.interest)} ${bond.currency}`}</Toned>
        {bond.valuation.cost ? <> <Chip tone={tone}>{percent(bond.interest / bond.valuation.cost)}</Chip></> : null}
      </>
    );
  };
  const bondColumns: Column<BondListRow>[] = [
    { key: "series", label: t("Series") },
    { key: "account", label: t("Account") },
    { key: "purchaseDate", label: t("Bought") },
    { key: "quantity", label: t("Quantity"), numeric: true },
    { key: "value", label: t("Value"), numeric: true, render: (bond) => `${money(bond.value)} ${bond.currency}` },
    { key: "interest", label: t("Interest"), numeric: true, render: interestOf },
    { key: "redeemed", label: t("If redeemed today"), numeric: true, render: (bond) => `${money(bond.redeemed)} ${bond.currency}` },
  ];
  const bondsCard = (
    <Card title={t("Bonds")} actions={<SortPicker columns={bondColumns} sort={bondsSort} onChange={setBondsSort} label={t("Sort by")} />}>
      <Table
        columns={bondColumns}
        rows={bondList}
        rowKey={(bond) => bond.id}
        sort={bondsSort}
        onSortChange={setBondsSort}
        // On a phone: like the holdings, three short lines per bond.
        narrow={(bond) => ({
          title: bond.series,
          subtitle: <>{bond.quantity.toLocaleString(locale())} · {bond.account} · {bond.purchaseDate}</>,
          value: `${money(bond.value)} ${bond.currency}`,
          detail: interestOf(bond),
          note: t("redeemed today"),
          noteDetail: `${money(bond.redeemed)} ${bond.currency}`,
        })}
      />
    </Card>
  );

  const link = (href: string, text: ReactNode) => <a href={href}>{text}</a>;
  return (
    <Stack gap={4}>
      <Heading level={1} actions={<Button onClick={() => void refresh()} disabled={refreshing}>{refreshing ? t("Refreshing…") : t("Refresh prices")}</Button>}>
        {t("Portfolio")}
      </Heading>
      <FieldRow>
        <Field label={t("Account")}>
          <Select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
            <option value="">{t("All accounts")}</option>
            {allAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
          </Select>
        </Field>
        {allTags.length > 0 && (
          <Field label={t("Tag")}>
            <Select value={tag} onChange={(event) => setTag(event.target.value)}>
              <option value="">{t("All tags")}</option>
              {allTags.map((name) => <option key={name} value={name}>{name}</option>)}
            </Select>
          </Field>
        )}
      </FieldRow>
      {error && <Chip tone="loss">{t("Prices not updated")}: {error}</Chip>}
      <StatTiles>
        <StatTile wide label={`${t("Value")} (${baseCurrency})`} value={money(tag ? invested : invested + cash)} />
        <StatTile label={t("Unrealized gain")} value={signed(gain)} tone={tone} change={cost > 0 ? `${percent(gain / cost)} · ${t("currency")} ${signed(currencyGain)}` : undefined} />
        <StatTile label={t("Realized")} value={signed(realized)} tone={toneOf(realized)} />
        <StatTile label={t("Dividends (net)")} value={signed(dividends)} tone={toneOf(dividends)} change={withheld > 0 ? `${t("withheld")} ${money(withheld)}` : undefined} changeTone="neutral" />
        {bondRows.length > 0 && <StatTile label={t("Bonds")} value={link("#bonds", money(bondsValue))} change={`${t("interest")} ${signed(bondsInterest)}`} changeTone={toneOf(bondsInterest)} />}
        <StatTile label={`${t("Est. tax")} ${year}`} value={link("#tax", money(tax.total))} change={tax.leftOut.length > 0 ? `${t("no rate")}: ${tax.leftOut.join(", ")}` : undefined} changeTone="neutral" />
        {!tag && <StatTile label={t("Cash")} value={money(cash)} />}
      </StatTiles>

      {attention.length > 0 && (
        <Card title={t("Needs attention")}>
          <ul>{attention.map((item) => <li key={item}>{item}</li>)}</ul>
        </Card>
      )}

      {/* No gaps between the rows: the bar under each row is the space, and dragging it changes the row's height. */}
      <div>
        <ResizableRow label={t("Value over time")} split={layout.split} defaultSplit={0.66} onSplitChange={setSplit} height={layout.heights.chart ?? 400} onHeightChange={setHeight("chart")} minHeight={240}>
          {chartCard}
          {breakdowns}
        </ResizableRow>
        <ResizableRow label={t("Holdings")} height={layout.heights.holdings} onHeightChange={setHeight("holdings")}>
          <Card title={t("Holdings")} actions={<SortPicker columns={holdingColumns} sort={holdingsSort} onChange={setHoldingsSort} label={t("Sort by")} />}>{holdingsTable}</Card>
        </ResizableRow>
        {bondRows.length > 0 && (
          <ResizableRow label={t("Bonds")} height={layout.heights.bonds} onHeightChange={setHeight("bonds")}>
            {bondsCard}
          </ResizableRow>
        )}
      </div>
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
            risk: { label: t("Risk here (overrides the company's)"), options: [{ value: "", label: t("Company's risk") }, { value: "low", label: t("low") }, { value: "medium", label: t("medium") }, { value: "high", label: t("high") }] },
            targetPrice: { label: t("Target price") },
            stopPrice: { label: t("Stop price") },
            tags: { label: t("Tags (comma-separated)") },
          }}
          onClose={() => setPlanning(null)}
        />
      )}
    </Stack>
  );
}
