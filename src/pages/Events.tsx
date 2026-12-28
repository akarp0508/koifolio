import { t } from "../i18n";
import { Button, Card, Chip, Heading, Stack, Table, type Column } from "koi-ui";
import { useState } from "react";
import { RecordModal, useCollection } from "../data";
import { dateText } from "../format";

type Editing = { id: string } | "new" | null;
type EventRecord = ReturnType<typeof useCollection<"events">>["records"][number];

const today = () => new Date().toISOString().slice(0, 10);
// A normal event gets no chip, so only the ones that matter stand out: "!" orange, "!!!" red.
const IMPORTANCE_CHIP = { important: { tone: "warning", text: "!" }, very_important: { tone: "loss", text: "!!!" } } as const;
const importanceOf = (event: EventRecord) => {
  const chip = event.importance === "normal" ? undefined : IMPORTANCE_CHIP[event.importance];
  return chip && <><Chip tone={chip.tone}>{chip.text}</Chip> </>; // with its space, so a title without one has none
};
const lastDay = (event: EventRecord) => event.endDate ?? event.date;
/** "15.01.2027", or "15.01.2027 – 20.01.2027" for several days (in the app's language). */
const whenOf = (event: EventRecord) => (event.endDate && event.endDate !== event.date ? `${dateText(event.date)} – ${dateText(event.endDate)}` : dateText(event.date));

/** Your own dated events (one day or several): upcoming ones soonest first, then past ones, newest first. A click opens one with its note. */
export function Events() {
  const { records: events } = useCollection("events");
  const { records: instruments } = useCollection("instruments");
  const [editing, setEditing] = useState<Editing>(null);
  const tickerOf = new Map(instruments.map((instrument) => [instrument.id, instrument.ticker]));
  const { upcoming, past } = splitByToday(events);

  // Stack keeps the page's parts apart; each section's heading sits closer to its own list.
  return (
    <Stack gap={4}>
      <Heading level={1} actions={<Button variant="primary" icon="+" onClick={() => setEditing("new")}>{t("Add event")}</Button>}>
        {t("Events")}
      </Heading>
      {events.length === 0 && <p>{t("No events yet.")}</p>}
      {upcoming.length > 0 && <Stack gap={2}><Heading level={2}>{t("Upcoming")}</Heading><EventTable events={upcoming} tickerOf={tickerOf} onOpen={(id) => setEditing({ id })} /></Stack>}
      {past.length > 0 && <Stack gap={2}><Heading level={2}>{t("Past|events")}</Heading><EventTable events={past} tickerOf={tickerOf} onOpen={(id) => setEditing({ id })} /></Stack>}
      {editing && <EventModal record={events.find((event) => editing !== "new" && event.id === editing.id)} onClose={() => setEditing(null)} />}
    </Stack>
  );
}

/** Upcoming events soonest first (one of several days stays upcoming until its last day), and past ones newest first. */
function splitByToday(events: EventRecord[]) {
  const upcoming = events.filter((event) => lastDay(event) >= today()).sort((a, b) => a.date.localeCompare(b.date));
  const past = events.filter((event) => lastDay(event) < today()).sort((a, b) => b.date.localeCompare(a.date));
  return { upcoming, past };
}

/** The events of one instrument, on its Company page: upcoming first, then past ones; Add fills in the instrument. */
export function EventsCard({ instrumentId }: { instrumentId: string }) {
  const { records: events } = useCollection("events");
  const [editing, setEditing] = useState<Editing>(null);
  const own = events.filter((event) => event.instrumentId === instrumentId);
  const { upcoming, past } = splitByToday(own);
  return (
    <Card title={t("Events")} actions={<Button icon="+" onClick={() => setEditing("new")}>{t("Add event")}</Button>}>
      {/* All about this instrument, so no instrument column. */}
      {own.length > 0 ? <EventTable events={[...upcoming, ...past]} onOpen={(id) => setEditing({ id })} /> : <p>{t("No events yet.")}</p>}
      {editing && <EventModal record={own.find((event) => editing !== "new" && event.id === editing.id)} instrumentId={instrumentId} onClose={() => setEditing(null)} />}
    </Card>
  );
}

/** A table of events; with `tickerOf` it also shows each one's instrument. */
function EventTable({ events, tickerOf, onOpen }: { events: EventRecord[]; tickerOf?: Map<string, string>; onOpen: (id: string) => void }) {
  // A general event has no instrument, so its chip is left out (and all of them on a Company page).
  const instrumentOf = (event: EventRecord) => (tickerOf && event.instrumentId ? <Chip>{tickerOf.get(event.instrumentId) ?? "?"}</Chip> : null);
  const columns: Column<EventRecord>[] = [
    { key: "date", label: t("Date"), render: whenOf },
    ...(tickerOf ? [{ key: "instrumentId", label: t("Instrument"), render: instrumentOf } as const] : []),
    { key: "title", label: t("Title"), render: (event) => <>{importanceOf(event)}{event.title}</> },
  ];
  return (
    <Table
      rows={events}
      rowKey={(event) => event.id}
      onRowClick={(event) => onOpen(event.id)}
      columns={columns}
      // On a phone each event is a card: importance and title, the instrument in the corner, the date under them.
      narrowCards
      narrow={(event) => ({ title: <>{importanceOf(event)}{event.title}</>, value: instrumentOf(event), subtitle: whenOf(event) })}
    />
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
        importance: { label: t("Importance"), options: [{ value: "normal", label: t("normal") }, { value: "important", label: t("important") }, { value: "very_important", label: t("very important") }] },
        note: { label: t("Note"), long: true },
      })}
      onClose={onClose}
    />
  );
}
