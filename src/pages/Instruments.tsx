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
      <Heading level={1} actions={<Button variant="primary" onClick={() => setEditing("new")}>Add instrument</Button>}>
        Instruments
      </Heading>
      <Table
        rows={instruments}
        rowKey={(instrument) => instrument.id}
        onRowClick={(instrument) => { location.hash = `company/${instrument.id}`; }}
        columns={[
          { key: "ticker", label: "Ticker" },
          { key: "name", label: "Name" },
          { key: "sector", label: "Sector" },
          { key: "risk", label: "Risk" },
          { key: "tags", label: "Tags" },
          { key: "currency", label: "Currency" },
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
      title={record ? "Edit instrument" : "New instrument"}
      record={record}
      fields={{
        tags: { label: "Tags (comma-separated)" },
        sector: { label: `Sector${sectors.length ? ` (used: ${sectors.join(", ")})` : ""}` },
        symbol: { hidden: true },
        isin: { hidden: true },
        currency: { hidden: true },
      }}
      onClose={onClose}
    />
  );
}
