import { t } from "../i18n";
import { Button, Chip, Heading, Table, type Column } from "koi-ui";
import { useState } from "react";
import { RecordModal, useCollection } from "../data";
import { dateText } from "../format";

type Editing = { id: string } | "new" | null;
type EventRecord = ReturnType<typeof useCollection<"events">>["records"][number];

const today = () => new Date().toISOString().slice(0, 10);
const lastDay = (event: EventRecord) => event.endDate ?? event.date;
/** "15.01.2027", or "15.01.2027 – 20.01.2027" for several days (in the app's language). */
const whenOf = (event: EventRecord) => (event.endDate && event.endDate !== event.date ? `${dateText(event.date)} – ${dateText(event.endDate)}` : dateText(event.date));

/** Your own dated events (one day or several): upcoming ones soonest first, then past ones, newest first. A click opens one with its note. */
export function Events() {
  const { records: events } = useCollection("events");
  const { records: instruments } = useCollection("instruments");
  const [editing, setEditing] = useState<Editing>(null);
  const tickerOf = new Map(instruments.map((instrument) => [instrument.id, instrument.ticker]));
  // An event of several days stays upcoming until its last day.
  const upcoming = events.filter((event) => lastDay(event) >= today()).sort((a, b) => a.date.localeCompare(b.date));
  const past = events.filter((event) => lastDay(event) < today()).sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <Heading level={1} actions={<Button variant="primary" icon="+" onClick={() => setEditing("new")}>{t("Add event")}</Button>}>
        {t("Events")}
      </Heading>
      {events.length === 0 && <p>{t("No events yet.")}</p>}
      {upcoming.length > 0 && <EventTable title={t("Upcoming")} events={upcoming} tickerOf={tickerOf} onOpen={(id) => setEditing({ id })} />}
      {past.length > 0 && <EventTable title={t("Past|events")} events={past} tickerOf={tickerOf} onOpen={(id) => setEditing({ id })} />}
      {editing && <EventModal record={events.find((event) => editing !== "new" && event.id === editing.id)} onClose={() => setEditing(null)} />}
    </>
  );
}

function EventTable({ title, events, tickerOf, onOpen }: { title: string; events: EventRecord[]; tickerOf: Map<string, string>; onOpen: (id: string) => void }) {
  // A general event has no instrument, so its chip is left out.
  const instrumentOf = (event: EventRecord) => (event.instrumentId ? <Chip>{tickerOf.get(event.instrumentId) ?? "?"}</Chip> : null);
  const columns: Column<EventRecord>[] = [
    { key: "date", label: t("Date"), render: whenOf },
    { key: "instrumentId", label: t("Instrument"), render: instrumentOf },
    { key: "title", label: t("Title") },
  ];
  return (
    <>
      <Heading level={2}>{title}</Heading>
      <Table
        rows={events}
        rowKey={(event) => event.id}
        onRowClick={(event) => onOpen(event.id)}
        columns={columns}
        // On a phone: the title with its instrument, and the date on the right.
        narrow={(event) => ({ title: <>{instrumentOf(event)} {event.title}</>, value: whenOf(event) })}
      />
    </>
  );
}

/** Adds or edits an event; `instrumentId` fills in the instrument of a new one (e.g. from its Company page). */
export function EventModal({ record, instrumentId = "", onClose }: { record?: EventRecord; instrumentId?: string; onClose: () => void }) {
  const { records: instruments } = useCollection("instruments");
  const choices = [...instruments].sort((a, b) => a.ticker.localeCompare(b.ticker)).map((instrument) => ({ value: instrument.id, label: `${instrument.ticker} – ${instrument.name}` }));
  return (
    <RecordModal
      collection="events"
      title={record ? t("Edit event") : t("New event")}
      record={record}
      initial={{ date: today(), instrumentId }}
      // An empty end shows the start day (a phone's date box would show today), so a one-day event reads right.
      fields={(values) => ({
        date: { label: t("Date") },
        endDate: { label: t("Until (optional, for several days)"), emptyShows: values.date },
        title: { label: t("Title") },
        instrumentId: { label: t("Instrument"), options: [{ value: "", label: t("General|event") }, ...choices] },
        note: { label: t("Note"), long: true },
      })}
      onClose={onClose}
    />
  );
}
