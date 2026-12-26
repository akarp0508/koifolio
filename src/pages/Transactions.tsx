import { t, locale } from "../i18n";
import { Button, Chip, Field, FieldRow, Heading, Select, SortPicker, Table, Toned, type Column, type Sort } from "koi-ui";
import { useState, type MouseEvent } from "react";
import { cashChange, sharesForDividend, type Tx } from "../calc/positions";
import { RecordModal, useCollection } from "../data";
import { money, signed, toneOf } from "../format";

type Editing = { id: string } | "new" | null;

// Money in is the gain colour, money out the loss colour; trades themselves stay neutral, a split stands out.
const TYPE_TONE: Record<Tx["type"], "gain" | "loss" | "warning" | "neutral"> = {
  buy: "neutral",
  sell: "neutral",
  dividend: "gain",
  deposit: "gain",
  withdrawal: "loss",
  fee: "loss",
  split: "warning",
  opening: "neutral",
};
const TYPES = Object.keys(TYPE_TONE) as Tx["type"][];

/** Keeps a click on a link inside a row from also opening the row's editor. */
const stop = (event: MouseEvent) => event.stopPropagation();

export function Transactions() {
  const { records: transactions } = useCollection("transactions");
  const { records: accounts } = useCollection("accounts");
  const { records: instruments } = useCollection("instruments");
  const [editing, setEditing] = useState<Editing>(null);
  const edited = transactions.find((transaction) => editing !== "new" && transaction.id === editing?.id);

  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const instrumentTickers = new Map(instruments.map((instrument) => [instrument.id, instrument.ticker]));
  const accountChoices = accounts.map((account) => ({ value: account.id, label: account.name }));
  const instrumentChoices = instruments.map((instrument) => ({ value: instrument.id, label: instrument.ticker }));
  const currencyOf = new Map(accounts.map((account) => [account.id, account.currency]));
  const [accountFilter, setAccountFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [instrumentFilter, setInstrumentFilter] = useState("");
  const [sort, setSort] = useState<Sort>();

  // Newest first; each with how it moved its account's cash, flat so the column sorts.
  const rows = transactions
    .filter((tx) => (!accountFilter || tx.accountId === accountFilter) && (!typeFilter || tx.type === typeFilter) && (!instrumentFilter || tx.instrumentId === instrumentFilter))
    .map((tx) => ({ ...tx, cash: cashChange(tx), currency: currencyOf.get(tx.accountId) ?? "" }))
    .sort((a, b) => b.date.localeCompare(a.date));
  type Row = (typeof rows)[number];

  const typeOf = (tx: Row) => <Chip tone={TYPE_TONE[tx.type]}>{t(tx.type)}</Chip>;
  const instrumentOf = (tx: Row) =>
    tx.instrumentId ? <a href={`#company/${tx.instrumentId}`} onClick={stop}>{instrumentTickers.get(tx.instrumentId) ?? "?"}</a> : null;
  const cashOf = (tx: Row) => (tx.type === "split" ? "" : <Toned tone={toneOf(tx.cash)}>{`${signed(tx.cash)} ${tx.currency}`}</Toned>);
  const amount = (value: number | undefined) => (value === undefined ? "" : money(value));
  // What the phone list shows under the cash: the trade itself, or the shares and per-share amount of a dividend.
  const detailOf = (tx: Row) => {
    if (tx.type === "buy" || tx.type === "sell") return `${(tx.quantity ?? 0).toLocaleString(locale())} × ${money(tx.unitPrice ?? 0)} ${tx.currency}`;
    if (tx.type === "dividend" && tx.instrumentId) {
      // Shares it was paid on × the gross dividend per share.
      const shares = sharesForDividend(transactions, tx.accountId, tx.instrumentId, tx.date);
      return shares > 0 ? `${shares.toLocaleString(locale())} × ${money((tx.amount ?? 0) / shares)} ${tx.currency}` : "";
    }
    if (tx.type === "split") return `1 : ${tx.ratio ?? "?"}`;
    return "";
  };

  // The third line: a trade's fee, or the tax taken from a dividend.
  const noteOf = (tx: Row) => {
    if ((tx.type === "buy" || tx.type === "sell") && tx.fee) return `${t("fee")} ${money(tx.fee)}`;
    if (tx.type === "dividend" && tx.taxWithheld) return `${t("tax")} ${money(tx.taxWithheld)}`;
    return undefined;
  };

  const columns: Column<Row>[] = [
    { key: "date", label: t("Date") },
    { key: "type", label: t("Type"), render: typeOf },
    { key: "accountId", label: t("Account"), render: (tx) => accountNames.get(tx.accountId) ?? "?" },
    { key: "instrumentId", label: t("Instrument"), render: instrumentOf },
    { key: "quantity", label: t("Quantity"), numeric: true, render: (tx) => tx.quantity?.toLocaleString(locale()) ?? "" },
    { key: "unitPrice", label: t("Unit price"), numeric: true, render: (tx) => amount(tx.unitPrice) },
    { key: "fee", label: t("Fee"), numeric: true, render: (tx) => amount(tx.fee) },
    { key: "cash", label: t("Cash"), numeric: true, render: cashOf },
  ];

  return (
    <>
      <Heading
        level={1}
        actions={<><SortPicker columns={columns} sort={sort} onChange={setSort} label={t("Sort by")} /><Button variant="primary" icon="+" onClick={() => setEditing("new")}>{t("Add transaction")}</Button></>}
      >
        {t("Transactions")}
      </Heading>
      <FieldRow>
        <Field label={t("Account")}>
          <Select value={accountFilter} onChange={(event) => setAccountFilter(event.target.value)}>
            <option value="">{t("All|filter")}</option>
            {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
          </Select>
        </Field>
        <Field label={t("Type")}>
          <Select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
            <option value="">{t("All|filter")}</option>
            {TYPES.map((type) => <option key={type} value={type}>{t(type)}</option>)}
          </Select>
        </Field>
        <Field label={t("Instrument")}>
          <Select value={instrumentFilter} onChange={(event) => setInstrumentFilter(event.target.value)}>
            <option value="">{t("All|filter")}</option>
            {[...instruments].sort((a, b) => a.ticker.localeCompare(b.ticker)).map((instrument) => <option key={instrument.id} value={instrument.id}>{instrument.ticker}</option>)}
          </Select>
        </Field>
      </FieldRow>
      <Table
        rows={rows}
        rowKey={(tx) => tx.id}
        onRowClick={(tx) => setEditing({ id: tx.id })}
        columns={columns}
        sort={sort}
        onSortChange={setSort}
        // On a phone: type and instrument (or account), the cash it moved; then date and account, and the trade.
        narrow={(tx) => ({
          title: <>{typeOf(tx)} {instrumentOf(tx)}</>,
          value: cashOf(tx),
          subtitle: <>{tx.date} · {accountNames.get(tx.accountId) ?? "?"}</>,
          detail: detailOf(tx),
          noteDetail: noteOf(tx),
        })}
      />
      {editing && (
        <RecordModal
          collection="transactions"
          title={edited ? t("Edit transaction") : t("New transaction")}
          record={edited}
          initial={{ date: new Date().toISOString().slice(0, 10), type: "buy" }}
          fields={{
            type: { label: t("Type") },
            date: { label: t("Date (YYYY-MM-DD)") },
            accountId: { label: t("Account"), options: accountChoices },
            instrumentId: { label: t("Instrument (buy, sell, dividend, split)"), options: instrumentChoices },
            quantity: { label: t("Quantity (buy, sell)") },
            unitPrice: { label: t("Unit price (buy, sell)") },
            fee: { label: t("Fee (buy, sell)") },
            amount: { label: t("Amount (dividend gross, deposit, withdrawal, fee, opening balance)") },
            taxWithheld: { label: t("Tax withheld (dividend)") },
            ratio: { label: t("Split ratio (shares after per share before, e.g. 10 for 1:10)") },
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
