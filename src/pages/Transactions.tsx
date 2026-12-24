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
      <Heading level={1} actions={<Button variant="primary" onClick={() => setEditing("new")}>Add transaction</Button>}>
        Transactions
      </Heading>
      <Table
        rows={rows}
        rowKey={(transaction) => transaction.id}
        onRowClick={(transaction) => setEditing({ id: transaction.id })}
        columns={[
          { key: "date", label: "Date" },
          { key: "type", label: "Type" },
          { key: "accountId", label: "Account", render: (t) => accountNames.get(t.accountId) ?? "?" },
          { key: "instrumentId", label: "Instrument", render: (t) => (t.instrumentId ? instrumentTickers.get(t.instrumentId) ?? "?" : "") },
          { key: "quantity", label: "Quantity", numeric: true },
          { key: "unitPrice", label: "Unit price", numeric: true },
          { key: "fee", label: "Fee", numeric: true },
          { key: "amount", label: "Amount", numeric: true },
        ]}
      />
      {editing && (
        <RecordModal
          collection="transactions"
          title={edited ? "Edit transaction" : "New transaction"}
          record={edited}
          initial={{ date: new Date().toISOString().slice(0, 10), type: "buy" }}
          fields={{
            date: { label: "Date (YYYY-MM-DD)" },
            accountId: { label: "Account", options: accountChoices },
            instrumentId: { label: "Instrument (buy, sell, dividend, split)", options: instrumentChoices },
            quantity: { label: "Quantity (buy, sell)" },
            unitPrice: { label: "Unit price (buy, sell)" },
            fee: { label: "Fee (buy, sell)" },
            amount: { label: "Amount (dividend gross, deposit, withdrawal, fee, opening balance)" },
            taxWithheld: { label: "Tax withheld (dividend)" },
            ratio: { label: "Split ratio (shares after per share before, e.g. 10 for 1:10)" },
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
