import { documents, records, series, single } from "koi-core";
import { t } from "./i18n";
import { createKoiApp } from "koi-core/app";
import { z } from "zod";
import { tools } from "./tools";

export const accountSchema = z.object({
  name: z.string().min(1),
  currency: z.string().length(3).default("PLN"), // ISO code, one per account
  costMethod: z.enum(["average", "fifo"]).default("average"),
  taxRate: z.number().min(0).max(100).optional(), // percent; an account without one is left out of the tax estimate
});

export const instrumentSchema = z.object({
  ticker: z.string().min(1),
  name: z.string().default(""),
  sector: z.string().default(""), // free text
  risk: z.enum(["low", "medium", "high"]).default("medium"),
  tags: z.string().default(""), // company tags, comma-separated
  isin: z.string().optional(), // needed by the source's Polish history endpoint
  symbol: z.string().optional(), // the price source's own symbol, found by the price fetcher
  currency: z.string().optional(), // found by the price fetcher
});

// One note per instrument; the document id is the instrument id.
export const noteSchema = z.object({ title: z.string().default("") });

export const transactionTypes = ["buy", "sell", "dividend", "deposit", "withdrawal", "fee", "opening", "split"] as const;

// One collection for every type; each type uses only the fields it needs:
// buy/sell: instrument, quantity, unitPrice, fee. dividend: instrument, amount (gross), taxWithheld.
// deposit/withdrawal/fee/opening: amount. split: instrument, ratio (shares after per share before, 10 for a 1:10 split).
export const transactionSchema = z.object({
  type: z.enum(transactionTypes),
  date: z.iso.date(), // YYYY-MM-DD and a real day, also when an agent writes it
  accountId: z.string().min(1),
  instrumentId: z.string().optional(),
  quantity: z.number().optional(),
  unitPrice: z.number().optional(),
  fee: z.number().optional(),
  amount: z.number().optional(),
  taxWithheld: z.number().optional(),
  ratio: z.number().positive().optional(),
});

// The latest price of one instrument; any device that fetches updates it.
export const priceSchema = z.object({
  instrumentId: z.string(),
  price: z.number(),
  currency: z.string(),
  fetchedAt: z.string(), // ISO time of the fetch
  source: z.string(),
});

export const settingsSchema = z.object({
  baseCurrency: z.string().length(3).default("PLN"),
  // Which rate converts a trade: the last published before it (the Polish tax rule) or the one of its date.
  costFxRule: z.enum(["previous_publication", "transaction_date"]).default("previous_publication"),
});

// Finished trading days of one instrument (one series per instrument id), as open, high, low and close.
export const dayPriceSchema = z.object({
  date: z.string(), // YYYY-MM-DD, the series key
  open: z.number(),
  high: z.number(),
  low: z.number(),
  close: z.number(),
});

// NBP's average rate: how many PLN one unit of the currency was worth that day. One series per currency code.
export const fxRateSchema = z.object({ date: z.string(), pln: z.number() });

// What you intend with one holding (an instrument in one account). It stays when you sell out and buy back.
export const planSchema = z.object({
  accountId: z.string(),
  instrumentId: z.string(),
  plan: z.string().default(""),
  risk: z.enum(["", "low", "medium", "high"]).default(""), // overrides the company's risk here when set
  targetPrice: z.number().optional(),
  stopPrice: z.number().optional(),
  tags: z.string().default(""), // comma-separated
});

// A check on the portfolio: no company above `percent` of the value (plus cash), or at least `percent` in low risk (cash counts as low).
export const ruleSchema = z.object({
  kind: z.enum(["max_per_company", "min_low_risk"]),
  percent: z.number().min(0).max(100),
  accountId: z.string().default(""), // "" = all accounts together
});

// A purchase of Polish retail bonds, valued from its terms (not from prices). Each purchase is its own lot.
export const bondSchema = z.object({
  series: z.enum(["TOS", "ROS", "EDO", "ROD", "COI", "ROR", "DOR", "OTS"]),
  accountId: z.string().min(1),
  quantity: z.number().int().positive(),
  purchaseDate: z.iso.date(),
  rates: z.string().min(1), // yearly rates in percent, comma-separated
  earlyFee: z.number().min(0).optional(), // per bond, for redeeming early
  affectsBalance: z.boolean().default(true), // the purchase reduced the account's cash
});

// Something dated you want to remember, e.g. results day: about one instrument, or general when `instrumentId` is "".
// One day, or several up to `endDate` (e.g. a subscription period).
export const eventSchema = z
  .object({
    date: z.iso.date(), // YYYY-MM-DD and a real day (no 30 February), also when an agent writes it
    endDate: z.iso.date().optional(),
    title: z.string().min(1),
    instrumentId: z.string().default(""),
    importance: z.enum(["normal", "important", "very_important"]).default("normal"),
    note: z.string().default(""),
  })
  .refine((event) => !event.endDate || event.endDate >= event.date, { path: ["endDate"], error: () => t("The end is before the start") });

export const collections = {
  accounts: records(accountSchema),
  instruments: records(instrumentSchema),
  notes: documents(noteSchema),
  transactions: records(transactionSchema),
  prices: records(priceSchema),
  settings: single(settingsSchema),
  history: series(dayPriceSchema, { key: "date" }),
  fx: series(fxRateSchema, { key: "date" }),
  plans: records(planSchema),
  rules: records(ruleSchema),
  bonds: records(bondSchema),
  // Version 2 dropped "minor" importance: those events are normal now.
  events: records(eventSchema, { version: 2, migrate: { 2: (old) => ({ ...old, importance: old.importance === "minor" ? "normal" : old.importance }) } }),
};

export const app = createKoiApp({
  name: "koifolio", // its folder in the vault
  title: "Koifolio",
  id: "dev.koi.koifolio", // the app id on the system and in app stores
  window: { width: 1100, height: 720 },
  network: true, // prices come from bankier
  languages: ["pl"], // the language comes from koi-core's settings (all apps, or this app's own)
  collections,
  about:
    "A local portfolio tracker. Accounts hold transactions (buy, sell, dividend, deposit, withdrawal, fee, opening balance) that point to instruments by id. " +
    "Cash and positions are calculated from transactions, never stored. Prices are the latest fetched price per instrument. Notes are one Markdown document per instrument (id = instrument id).",
  tools: { ...tools, accounts: "write", instruments: "write", transactions: "write", notes: "write", plans: "write", rules: "write", bonds: "write", events: "write", prices: false, settings: false, history: false, fx: false },
});

export const { start, KoiShell, useCollection, useSingle, useDocuments, useSeries, useLanguage, RecordModal, fetch } = app;
