import { t, locale } from "../i18n";
import { Button, Chip, Field, FieldRow, Heading, Meter, Select, SortPicker, StatTile, StatTiles, Table, Toned, type Column, type Sort } from "koi-ui";
import { useState } from "react";
import { BOND_SERIES, bondTerm, valueBond } from "../calc/bonds";
import { RecordModal, useCollection } from "../data";
import { dateText, money, percent, signed, toneOf } from "../format";

type Editing = { id: string } | "new" | null;

export function Bonds() {
  const { records: bonds } = useCollection("bonds");
  const { records: accounts } = useCollection("accounts");
  const [editing, setEditing] = useState<Editing>(null);
  const edited = bonds.find((bond) => editing !== "new" && bond.id === editing?.id);
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const currencyOf = new Map(accounts.map((account) => [account.id, account.currency]));
  const [accountFilter, setAccountFilter] = useState("");
  const [sort, setSort] = useState<Sort>();
  const today = new Date().toISOString().slice(0, 10);

  // Each bond with its value today and where it is in its term, flat so every column sorts.
  const rows = bonds
    .filter((bond) => !accountFilter || bond.accountId === accountFilter)
    .map((bond) => {
      const valuation = valueBond(bond, today);
      const term = bondTerm(bond, today);
      return { ...bond, ...term, value: valuation.value, cost: valuation.cost, interest: valuation.interest, redeemed: valuation.ifRedeemedToday, currency: currencyOf.get(bond.accountId) ?? "" };
    })
    .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));
  type Row = (typeof rows)[number];
  // Tiles add the amounts up only when every bond is in one currency; otherwise a sum means nothing.
  const currencies = [...new Set(rows.map((row) => row.currency))];
  const sum = (pick: (row: Row) => number) => rows.reduce((total, row) => total + pick(row), 0);

  const amount = (row: Row, value: number) => `${money(value)} ${row.currency}`;
  const interestOf = (row: Row) => (
    <>
      <Toned tone={toneOf(row.interest)}>{`${signed(row.interest)} ${row.currency}`}</Toned>
      {row.cost ? <> <Chip tone={toneOf(row.interest)}>{percent(row.interest / row.cost)}</Chip></> : null}
    </>
  );
  const rateText = (row: Row) => (row.rateNow === undefined ? "" : `${row.rateNow.toLocaleString(locale(), { minimumFractionDigits: 2 })}%`);
  const termOf = (row: Row) => <>{dateText(row.matures)} <Meter share={row.passed} text={percent(row.passed)} /></>;

  const columns: Column<Row>[] = [
    { key: "series", label: t("Series") },
    { key: "accountId", label: t("Account"), render: (row) => accountNames.get(row.accountId) ?? "?" },
    { key: "quantity", label: t("Quantity"), numeric: true },
    { key: "purchaseDate", label: t("Bought"), render: (row) => dateText(row.purchaseDate) },
    { key: "rateNow", label: t("Rate now"), numeric: true, render: rateText },
    { key: "matures", label: t("Matures"), numeric: true, render: termOf }, // right-aligned with its neighbours
    { key: "value", label: t("Value"), numeric: true, render: (row) => amount(row, row.value) },
    { key: "interest", label: t("Interest"), numeric: true, render: interestOf },
    { key: "redeemed", label: t("If redeemed today"), numeric: true, render: (row) => amount(row, row.redeemed) },
  ];

  return (
    <>
      <Heading
        level={1}
        actions={<><SortPicker columns={columns} sort={sort} onChange={setSort} label={t("Sort by")} /><Button variant="primary" icon="+" onClick={() => setEditing("new")}>{t("Add bonds")}</Button></>}
      >
        {t("Bonds")}
      </Heading>
      <FieldRow>
        <Field label={t("Account")}>
          <Select value={accountFilter} onChange={(event) => setAccountFilter(event.target.value)}>
            <option value="">{t("All|filter")}</option>
            {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
          </Select>
        </Field>
      </FieldRow>
      {rows.length > 0 && currencies.length === 1 && (
        <StatTiles>
          <StatTile wide label={`${t("Value")} (${currencies[0]})`} value={money(sum((row) => row.value))} />
          <StatTile label={t("Interest")} value={signed(sum((row) => row.interest))} tone={toneOf(sum((row) => row.interest))} />
          <StatTile label={t("If redeemed today")} value={money(sum((row) => row.redeemed))} />
        </StatTiles>
      )}
      <Table
        rows={rows}
        rowKey={(row) => row.id}
        onRowClick={(row) => setEditing({ id: row.id })}
        columns={columns}
        sort={sort}
        onSortChange={setSort}
        // On a phone: series and account with the value; quantity and purchase with the interest; this year's rate and the term.
        narrow={(row) => ({
          title: <>{row.series} · {accountNames.get(row.accountId) ?? "?"}</>,
          value: amount(row, row.value),
          subtitle: <>{row.quantity.toLocaleString(locale())} · {t("bought")} {dateText(row.purchaseDate)}</>,
          detail: interestOf(row),
          note: row.rateNow === undefined ? "" : `${rateText(row)} ${t("now")}`,
          noteDetail: termOf(row),
        })}
      />
      {editing && (
        <RecordModal
          collection="bonds"
          title={edited ? t("Edit bonds") : t("New bonds")}
          record={edited}
          initial={{ series: "EDO", purchaseDate: new Date().toISOString().slice(0, 10), affectsBalance: true }}
          fields={{
            series: { label: t("Series"), options: Object.keys(BOND_SERIES).map((series) => ({ value: series, label: series })) },
            accountId: { label: t("Account"), options: accounts.map((account) => ({ value: account.id, label: account.name })) },
            quantity: { label: t("Quantity") },
            purchaseDate: { label: t("Purchase date") },
            rates: { label: t("Yearly rates in percent, comma-separated (the last one repeats; OTS: one rate)") },
            earlyFee: { label: t("Early redemption fee per bond (TOS: 1.00 from Sep 2024, 0.70 before)") },
            affectsBalance: { label: t("The purchase reduced the account's cash") },
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
