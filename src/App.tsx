import { Button, Checkbox, Input, NavItem } from "koi-ui";
import { useState } from "react";
import { KoiShell, useCollection } from "./data";

/** An example screen in the app's shell: a list of notes. Replace it with the app's own screens. */
export function App() {
  const { records: notes, create, update, remove } = useCollection("notes");
  const [text, setText] = useState("");

  const add = async () => {
    if (text.trim() === "") return;
    await create({ text: text.trim(), done: false });
    setText("");
  };

  return (
    <KoiShell nav={<NavItem href="#" active>Notes</NavItem>}>
      <form
        style={{ display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <Input value={text} onChange={(event) => setText(event.target.value)} placeholder="New note" aria-label="New note" />
        <Button type="submit" variant="primary">Add</Button>
      </form>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {notes.map((note) => (
          <li key={note.id} style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
            <Checkbox checked={note.done} onChange={(event) => void update(note.id, { done: event.target.checked })} label={note.text} />
            <Button variant="link" size="small" onClick={() => void remove(note.id)}>Delete</Button>
          </li>
        ))}
      </ul>
    </KoiShell>
  );
}
