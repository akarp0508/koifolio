import { t } from "../i18n";
import { Button, Field, FieldRow, Heading, Select, SortPicker, Table, type Sort } from "koi-ui";
import { useState } from "react";
import { useCollection } from "../data";
import { TransactionModal, TYPES, useTransactionList } from "./TransactionList";

type Editing = { id: string } | "new" | null;

export function Transactions() {
  const { records: transactions } = useCollection("transactions");
  const { records: accounts } = useCollection("accounts");
  const { records: instruments } = useCollection("instruments");
  const [editing, setEditing] = useState<Editing>(null);
  const edited = transactions.find((transaction) => editing !== "new" && transaction.id === editing?.id);
  const [accountFilter, setAccountFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [instrumentFilter, setInstrumentFilter] = useState("");
  const [sort, setSort] = useState<Sort>();
  const { rows, columns, narrow } = useTransactionList(
    transactions.filter((tx) => (!accountFilter || tx.accountId === accountFilter) && (!typeFilter || tx.type === typeFilter) && (!instrumentFilter || tx.instrumentId === instrumentFilter)),
  );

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
        narrow={narrow}
      />
      {editing && <TransactionModal record={edited} onClose={() => setEditing(null)} />}
    </>
  );
}
