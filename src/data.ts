import { records } from "koi-core";
import { createKoiApp } from "koi-core/app";
import { z } from "zod";

// The app's data: each collection is a folder in the app's part of the vault.
// Change these to what the app needs; TypeScript takes the types from the schemas.
export const noteSchema = z.object({
  text: z.string(),
  done: z.boolean().default(false),
});

export const { start, KoiShell, useCollection, useSingle } = createKoiApp({
  name: "koifolio", // its folder in the vault
  title: "Koifolio",
  id: "dev.koi.koifolio", // the app id on the system and in app stores
  window: { width: 1100, height: 720 },
  collections: {
    notes: records(noteSchema),
  },
});
