import { t } from "../i18n";
import { Button, Card, Markdown, Modal, Textarea } from "koi-ui";
import { useState } from "react";
import { useDocuments } from "../data";

/** The Markdown note of one instrument (the document id is the instrument id): shown formatted, edited as plain text in a modal. */
export function NoteCard({ instrumentId, title }: { instrumentId: string; title: string }) {
  const { documents: notes } = useDocuments("notes");
  const body = notes.find((candidate) => candidate.id === instrumentId)?.body ?? "";
  const [editing, setEditing] = useState(false);

  return (
    <Card title={t("Note")} actions={<Button icon="✎" onClick={() => setEditing(true)}>{t("Edit")}</Button>}>
      {body.trim() ? <Markdown>{body}</Markdown> : <p>{t("No note yet.")}</p>}
      {editing && <NoteModal instrumentId={instrumentId} title={title} body={body} onClose={() => setEditing(false)} />}
    </Card>
  );
}

/** The note as plain Markdown text; it is saved only on Save, so Cancel drops the changes. */
function NoteModal({ instrumentId, title, body, onClose }: { instrumentId: string; title: string; body: string; onClose: () => void }) {
  const { documents: notes, create, update } = useDocuments("notes");
  const [text, setText] = useState(body);
  const exists = notes.some((candidate) => candidate.id === instrumentId);

  const save = async () => {
    if (text !== body) await (exists ? update(instrumentId, { body: text }) : create({ id: instrumentId, title, body: text }));
    onClose();
  };

  return (
    <Modal
      open
      title={`${t("Note")}: ${title}`}
      onClose={onClose}
      actions={<><Button onClick={onClose}>{t("Cancel")}</Button><Button variant="primary" onClick={() => void save()}>{t("Save")}</Button></>}
    >
      <Textarea value={text} onChange={(event) => setText(event.target.value)} rows={16} aria-label={t("Note (Markdown)")} autoFocus />
    </Modal>
  );
}
