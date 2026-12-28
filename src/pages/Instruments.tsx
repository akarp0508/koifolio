import { t, locale } from "../i18n";
import { Button, Checkbox, Chip, Field, FieldRow, Heading, Input, Select, SortPicker, Table, type Column, type Sort } from "koi-ui";
import { useState } from "react";
import { computePositions } from "../calc/positions";
import { RecordModal, useCollection } from "../data";
import { money } from "../format";
import { PriceAge, RiskLevel } from "../portfolio/display";
import { parseTags } from "../portfolio/tags";

type Editing = { id: string } | "new" | null;

export function Instruments() {
  const { records: instruments } = useCollection("instruments");
  const { records: prices } = useCollection("prices");
  const { records: transactions } = useCollection("transactions");
  const { records: accounts } = useCollection("accounts");
  const [editing, setEditing] = useState<Editing>(null);
  const [search, setSearch] = useState("");
  const [sector, setSector] = useState("");
  const [heldOnly, setHeldOnly] = useState(false);
  const [sort, setSort] = useState<Sort>();
  const edited = instruments.find((instrument) => editing !== "new" && instrument.id === editing?.id);

  // Shares held now, over all accounts.
  const held = new Map<string, number>();
  for (const position of computePositions(transactions, accounts)) held.set(position.instrumentId, (held.get(position.instrumentId) ?? 0) + position.quantity);
  const priceOf = new Map(prices.map((price) => [price.instrumentId, price]));
  const sectors = [...new Set(instruments.map((instrument) => instrument.sector).filter(Boolean))].sort();

  const query = search.trim().toLowerCase();
  // Flat numbers, so price, held and value sort; a filter on text, sector and "held now".
  const rows = instruments
    .map((instrument) => {
      const price = priceOf.get(instrument.id);
      const shares = held.get(instrument.id) ?? 0;
      // What the holding is worth, in the price's currency; nothing when not held or not priced.
      const value = price && shares > 1e-9 ? shares * price.price : undefined;
      return { ...instrument, price, priceValue: price?.price, held: shares, value };
    })
    .filter((row) => !query || [row.ticker, row.name, row.sector].some((text) => text?.toLowerCase().includes(query)))
    .filter((row) => !sector || row.sector === sector)
    .filter((row) => !heldOnly || row.held > 1e-9)
    .sort((a, b) => a.ticker.localeCompare(b.ticker));
  type Row = (typeof rows)[number];

  const tagsOf = (row: Row) => parseTags(row.tags).map((tag) => <Chip key={tag}>{tag}</Chip>);
  const priceText = (row: Row) => (row.price ? `${money(row.price.price)} ${row.price.currency}` : "");
  const ageOf = (row: Row) => (row.price ? <PriceAge price={row.price} /> : <Chip tone="warning">{t("no price")}</Chip>);
  const heldText = (row: Row) => (row.held > 1e-9 ? row.held.toLocaleString(locale()) : "");
  const valueText = (row: Row) => (row.value !== undefined && row.price ? `${money(row.value)} ${row.price.currency}` : "");

  const columns: Column<Row>[] = [
    { key: "ticker", label: t("Ticker"), render: (row) => <><RiskLevel risk={row.risk} /> {row.ticker}</> },
    { key: "name", label: t("Name") },
    { key: "sector", label: t("Sector") },
    { key: "tags", label: t("Tags"), render: (row) => <>{tagsOf(row)}</> },
    { key: "priceValue", label: t("Price"), numeric: true, render: (row) => <>{priceText(row)} {ageOf(row)}</> },
    { key: "held", label: t("Held"), numeric: true, render: heldText },
    { key: "value", label: t("Value"), numeric: true, render: valueText },
  ];

  return (
    <>
      <Heading
        level={1}
        actions={<><SortPicker columns={columns} sort={sort} onChange={setSort} label={t("Sort by")} /><Button variant="primary" icon="+" onClick={() => setEditing("new")}>{t("Add instrument")}</Button></>}
      >
        {t("Instruments")}
      </Heading>
      <FieldRow>
        <Field label={t("Search")}>
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("Ticker, name or sector")} />
        </Field>
        <Field label={t("Sector")}>
          <Select value={sector} onChange={(event) => setSector(event.target.value)}>
            <option value="">{t("All|filter")}</option>
            {sectors.map((name) => <option key={name} value={name}>{name}</option>)}
          </Select>
        </Field>
      </FieldRow>
      <Checkbox label={t("Only held now")} checked={heldOnly} onChange={(event) => setHeldOnly(event.target.checked)} />
      <Table
        rows={rows}
        rowKey={(row) => row.id}
        onRowClick={(row) => { location.hash = `company/${row.id}`; }}
        columns={columns}
        sort={sort}
        onSortChange={setSort}
        // On a phone: risk, ticker and tags with the holding's value; the name with what's held;
        // the sector with the price and its age, so the price always sits in the same place.
        narrow={(row) => ({
          title: <><RiskLevel risk={row.risk} /> {row.ticker} {tagsOf(row)}</>,
          value: valueText(row),
          subtitle: row.name,
          detail: heldText(row) && `${heldText(row)} ${t("held")}`,
          note: row.sector,
          noteDetail: <>{priceText(row)} {ageOf(row)}</>,
        })}
      />
      {editing && <InstrumentModal record={edited} onClose={() => setEditing(null)} />}
    </>
  );
}

type InstrumentRecord = ReturnType<typeof useCollection<"instruments">>["records"][number];

/** Adds or edits an instrument. The price fetcher's own fields stay out of the form. */
export function InstrumentModal({ record, onClose }: { record?: InstrumentRecord; onClose: () => void }) {
  const { records: instruments } = useCollection("instruments");
  const sectors = [...new Set(instruments.map((instrument) => instrument.sector).filter(Boolean))];
  return (
    <RecordModal
      collection="instruments"
      title={record ? t("Edit instrument") : t("New instrument")}
      record={record}
      fields={{
        ticker: { label: t("Ticker") },
        name: { label: t("Name") },
        risk: { label: t("Risk") },
        tags: { label: t("Tags (comma-separated)") },
        sector: { label: `Sector${sectors.length ? ` (used: ${sectors.join(", ")})` : ""}` },
        symbol: { hidden: true },
        isin: { hidden: true },
        currency: { hidden: true },
      }}
      onClose={onClose}
    />
  );
}
