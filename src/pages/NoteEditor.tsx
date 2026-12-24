import { t } from "../i18n";
import { Textarea } from "koi-ui";
import { useEffect, useState } from "react";
import { useDocuments } from "../data";

/** The Markdown note of one instrument (the document id is the instrument id), saved when the box loses focus. */
export function NoteEditor({ instrumentId, title }: { instrumentId: string; title: string }) {
  const { documents: notes, create, update } = useDocuments("notes");
  const note = notes.find((candidate) => candidate.id === instrumentId);
  const [text, setText] = useState(note?.body ?? "");
  useEffect(() => setText(note?.body ?? ""), [note?.body]);

  const save = async () => {
    if (text === (note?.body ?? "")) return;
    await (note ? update(instrumentId, { body: text }) : create({ id: instrumentId, title, body: text }));
  };

  return <Textarea value={text} onChange={(event) => setText(event.target.value)} onBlur={() => void save()} rows={12} aria-label={t("Note (Markdown)")} />;
}
