import { t } from "../i18n";
import { Button, Heading, Table } from "koi-ui";
import { useState } from "react";
import { RecordModal, useCollection } from "../data";

type Editing = { id: string } | "new" | null;

export function Instruments() {
  const { records: instruments } = useCollection("instruments");
  const [editing, setEditing] = useState<Editing>(null);
  const edited = instruments.find((instrument) => editing !== "new" && instrument.id === editing?.id);

  return (
    <>
      <Heading level={1} actions={<Button variant="primary" onClick={() => setEditing("new")}>{t("Add instrument")}</Button>}>
        {t("Instruments")}
      </Heading>
      <Table
        rows={instruments}
        rowKey={(instrument) => instrument.id}
        onRowClick={(instrument) => { location.hash = `company/${instrument.id}`; }}
        columns={[
          { key: "ticker", label: t("Ticker") },
          { key: "name", label: t("Name") },
          { key: "sector", label: t("Sector") },
          { key: "risk", label: t("Risk"), render: (instrument) => t(instrument.risk) },
          { key: "tags", label: t("Tags") },
          { key: "currency", label: t("Currency") },
        ]}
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
