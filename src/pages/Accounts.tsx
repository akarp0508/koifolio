import { Button, Heading, Table } from "koi-ui";
import { useState } from "react";
import { RecordModal, useCollection } from "../data";

type Editing = { id: string } | "new" | null;

export function Accounts() {
  const { records: accounts } = useCollection("accounts");
  const [editing, setEditing] = useState<Editing>(null);
  const edited = accounts.find((account) => editing !== "new" && account.id === editing?.id);

  return (
    <>
      <Heading level={1} actions={<Button variant="primary" onClick={() => setEditing("new")}>Add account</Button>}>
        Accounts
      </Heading>
      <Table
        rows={accounts}
        rowKey={(account) => account.id}
        onRowClick={(account) => setEditing({ id: account.id })}
        columns={[
          { key: "name", label: "Name" },
          { key: "currency", label: "Currency" },
          { key: "costMethod", label: "Cost method" },
        ]}
      />
      {editing && (
        <RecordModal
          collection="accounts"
          title={edited ? "Edit account" : "New account"}
          record={edited}
          fields={{ costMethod: { label: "Cost method" }, taxRate: { label: "Tax rate (%)" } }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
