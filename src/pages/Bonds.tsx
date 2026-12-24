import { t } from "../i18n";
import { Button, Heading, Table } from "koi-ui";
import { useState } from "react";
import { BOND_SERIES } from "../calc/bonds";
import { RecordModal, useCollection } from "../data";

type Editing = { id: string } | "new" | null;

export function Bonds() {
  const { records: bonds } = useCollection("bonds");
  const { records: accounts } = useCollection("accounts");
  const [editing, setEditing] = useState<Editing>(null);
  const edited = bonds.find((bond) => editing !== "new" && bond.id === editing?.id);
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));

  return (
    <>
      <Heading level={1} actions={<Button variant="primary" onClick={() => setEditing("new")}>{t("Add bonds")}</Button>}>{t("Bonds")}</Heading>
      <Table
        rows={bonds}
        rowKey={(bond) => bond.id}
        onRowClick={(bond) => setEditing({ id: bond.id })}
        columns={[
          { key: "series", label: t("Series") },
          { key: "accountId", label: t("Account"), render: (bond) => accountNames.get(bond.accountId) ?? "?" },
          { key: "quantity", label: t("Quantity"), numeric: true },
          { key: "purchaseDate", label: t("Bought") },
          { key: "rates", label: t("Yearly rates (%)") },
        ]}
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
            purchaseDate: { label: t("Purchase date (YYYY-MM-DD)") },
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
