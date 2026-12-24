import { Button, Heading, Modal, Stack, Table, Textarea } from "koi-ui";
import { useEffect, useState } from "react";
import { RecordModal, useCollection, useDocuments } from "../data";

type Editing = { id: string } | "new" | null;

export function Instruments() {
  const { records: instruments } = useCollection("instruments");
  const [editing, setEditing] = useState<Editing>(null);
  const [noteOf, setNoteOf] = useState<string | null>(null);
  const edited = instruments.find((instrument) => editing !== "new" && instrument.id === editing?.id);
  const sectors = [...new Set(instruments.map((instrument) => instrument.sector).filter(Boolean))];

  return (
    <>
      <Heading level={1} actions={<Button variant="primary" onClick={() => setEditing("new")}>Add instrument</Button>}>
        Instruments
      </Heading>
      <Table
        rows={instruments}
        rowKey={(instrument) => instrument.id}
        onRowClick={(instrument) => setEditing({ id: instrument.id })}
        columns={[
          { key: "ticker", label: "Ticker" },
          { key: "name", label: "Name" },
          { key: "sector", label: "Sector" },
          { key: "risk", label: "Risk" },
          { key: "tags", label: "Tags" },
          { key: "currency", label: "Currency" },
          { key: "id", label: "", render: (instrument) => (
            <Button size="small" variant="link" onClick={(event) => { event.stopPropagation(); setNoteOf(instrument.id); }}>Note</Button>
          ) },
        ]}
      />
      {editing && (
        <RecordModal
          collection="instruments"
          title={edited ? "Edit instrument" : "New instrument"}
          record={edited}
          fields={{ tags: { label: "Tags (comma-separated)" }, sector: { label: `Sector${sectors.length ? ` (used: ${sectors.join(", ")})` : ""}` }, symbol: { hidden: true }, currency: { hidden: true } }}
          onClose={() => setEditing(null)}
        />
      )}
      {noteOf && <NoteModal instrumentId={noteOf} title={instruments.find((i) => i.id === noteOf)?.ticker ?? ""} onClose={() => setNoteOf(null)} />}
    </>
  );
}

/** The Markdown note of one instrument, saved when the dialog closes. */
function NoteModal({ instrumentId, title, onClose }: { instrumentId: string; title: string; onClose: () => void }) {
  const { documents: notes, create, update } = useDocuments("notes");
  const note = notes.find((candidate) => candidate.id === instrumentId);
  const [text, setText] = useState(note?.body ?? "");
  useEffect(() => { if (note && text === "") setText(note.body); }, [note]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = async () => {
    if (note ? text !== note.body : text !== "") {
      await (note ? update(instrumentId, { body: text }) : create({ id: instrumentId, title, body: text }));
    }
    onClose();
  };

  return (
    <Modal open title={`Note: ${title}`} onClose={() => void close()}>
      <Stack gap={3}>
        <Textarea value={text} onChange={(event) => setText(event.target.value)} rows={14} aria-label="Note (Markdown)" />
      </Stack>
    </Modal>
  );
}
