import { documents, records } from "koi-core";
import { createKoiApp } from "koi-core/app";
import { z } from "zod";

export const accountSchema = z.object({
  name: z.string().min(1),
  currency: z.string().length(3).default("PLN"), // ISO code, one per account
  costMethod: z.enum(["average", "fifo"]).default("average"),
  taxRate: z.number().min(0).max(100).optional(), // percent, unused until the tax batch
});

export const instrumentSchema = z.object({
  ticker: z.string().min(1),
  name: z.string().default(""),
  sector: z.string().default(""), // free text
  risk: z.enum(["low", "medium", "high"]).default("medium"),
  currency: z.string().optional(), // found by the price fetcher
});

// One note per instrument; the document id is the instrument id.
export const noteSchema = z.object({ title: z.string().default("") });

export const collections = {
  accounts: records(accountSchema),
  instruments: records(instrumentSchema),
  notes: documents(noteSchema),
};

export const app = createKoiApp({
  name: "koifolio", // its folder in the vault
  title: "Koifolio",
  id: "dev.koi.koifolio", // the app id on the system and in app stores
  window: { width: 1100, height: 720 },
  collections,
});

export const { start, KoiShell, useCollection, useSingle, useDocuments, RecordModal } = app;
