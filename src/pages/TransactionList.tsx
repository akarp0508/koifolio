import { t, locale } from "../i18n";
import { Chip, Toned, type Column, type ListItem } from "koi-ui";
import { type MouseEvent } from "react";
import { cashChange, sharesForDividend, type Tx } from "../calc/positions";
import { RecordModal, useCollection } from "../data";
import { money, signed, toneOf } from "../format";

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
export const TYPES = Object.keys(TYPE_TONE) as Tx["type"][];

/** Keeps a click on a link inside a row from also opening the row's editor. */
const stop = (event: MouseEvent) => event.stopPropagation();

type TransactionRecord = ReturnType<typeof useCollection<"transactions">>["records"][number];

/**
 * The transactions list as the Transactions and company pages show it: the rows (newest first, with the
 * cash each moved), the table's columns and the phone list's lines.
 */
export function useTransactionList(transactions: TransactionRecord[]) {
  const { records: allTransactions } = useCollection("transactions");
  const { records: accounts } = useCollection("accounts");
  const { records: instruments } = useCollection("instruments");
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const instrumentTickers = new Map(instruments.map((instrument) => [instrument.id, instrument.ticker]));
  const currencyOf = new Map(accounts.map((account) => [account.id, account.currency]));

  // Newest first; each with how it moved its account's cash, flat so the column sorts.
  const rows = transactions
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
      const shares = sharesForDividend(allTransactions, tx.accountId, tx.instrumentId, tx.date);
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

  // On a phone: instrument and type, the cash it moved; then date and account, and the trade.
  const narrow = (tx: Row): ListItem => ({
    title: <>{instrumentOf(tx)} {typeOf(tx)}</>,
    value: cashOf(tx),
    subtitle: <>{tx.date} · {accountNames.get(tx.accountId) ?? "?"}</>,
    detail: detailOf(tx),
    noteDetail: noteOf(tx),
  });

  return { rows, columns, narrow };
}

/** Adds or edits a transaction; `initial` pre-fills a new one (e.g. the company page's instrument). */
export function TransactionModal({ record, initial, onClose }: { record?: TransactionRecord; initial?: Partial<TransactionRecord>; onClose: () => void }) {
  const { records: accounts } = useCollection("accounts");
  const { records: instruments } = useCollection("instruments");
  return (
    <RecordModal
      collection="transactions"
      title={record ? t("Edit transaction") : t("New transaction")}
      record={record}
      initial={{ date: new Date().toISOString().slice(0, 10), type: "buy", ...initial }}
      fields={{
        type: { label: t("Type") },
        date: { label: t("Date (YYYY-MM-DD)") },
        accountId: { label: t("Account"), options: accounts.map((account) => ({ value: account.id, label: account.name })) },
        instrumentId: { label: t("Instrument (buy, sell, dividend, split)"), options: instruments.map((instrument) => ({ value: instrument.id, label: instrument.ticker })) },
        quantity: { label: t("Quantity (buy, sell)") },
        unitPrice: { label: t("Unit price (buy, sell)") },
        fee: { label: t("Fee (buy, sell)") },
        amount: { label: t("Amount (dividend gross, deposit, withdrawal, fee, opening balance)") },
        taxWithheld: { label: t("Tax withheld (dividend)") },
        ratio: { label: t("Split ratio (shares after per share before, e.g. 10 for 1:10)") },
      }}
      onClose={onClose}
    />
  );
}
