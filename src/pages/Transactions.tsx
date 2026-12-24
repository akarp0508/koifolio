import { t } from "../i18n";
import { Button, Heading, Table } from "koi-ui";
import { useState } from "react";
import { RecordModal, useCollection } from "../data";

type Editing = { id: string } | "new" | null;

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
  const rows = [...transactions].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <Heading level={1} actions={<Button variant="primary" onClick={() => setEditing("new")}>{t("Add transaction")}</Button>}>
        {t("Transactions")}
      </Heading>
      <Table
        rows={rows}
        rowKey={(transaction) => transaction.id}
        onRowClick={(transaction) => setEditing({ id: transaction.id })}
        columns={[
          { key: "date", label: t("Date") },
          { key: "type", label: t("Type"), render: (transaction) => t(transaction.type) },
          { key: "accountId", label: t("Account"), render: (t) => accountNames.get(t.accountId) ?? "?" },
          { key: "instrumentId", label: t("Instrument"), render: (t) => (t.instrumentId ? instrumentTickers.get(t.instrumentId) ?? "?" : "") },
          { key: "quantity", label: t("Quantity"), numeric: true, render: (transaction) => transaction.quantity ?? "" },
          { key: "unitPrice", label: t("Unit price"), numeric: true, render: (transaction) => transaction.unitPrice ?? "" },
          { key: "fee", label: t("Fee"), numeric: true, render: (transaction) => transaction.fee ?? "" },
          { key: "amount", label: t("Amount"), numeric: true, render: (transaction) => transaction.amount ?? "" },
        ]}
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
