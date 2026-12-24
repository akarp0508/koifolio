import { t } from "../i18n";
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
      <Heading level={1} actions={<Button variant="primary" onClick={() => setEditing("new")}>{t("Add account")}</Button>}>
        {t("Accounts")}
      </Heading>
      <Table
        rows={accounts}
        rowKey={(account) => account.id}
        onRowClick={(account) => setEditing({ id: account.id })}
        columns={[
          { key: "name", label: t("Name") },
          { key: "currency", label: t("Currency") },
          { key: "costMethod", label: t("Cost method"), render: (account) => t(account.costMethod) },
        ]}
      />
      {editing && (
        <RecordModal
          collection="accounts"
          title={edited ? t("Edit account") : t("New account")}
          record={edited}
          fields={{ name: { label: t("Name") }, currency: { label: t("Currency") }, costMethod: { label: t("Cost method") }, taxRate: { label: t("Tax rate (%)") } }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
