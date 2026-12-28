import { locale } from "./i18n";

/** An amount with two decimals, in the interface's language (e.g. "9 974,10" in Polish). */
export const money = (value: number) => value.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A stored YYYY-MM-DD date as the app's language writes it: 15.01.2027 in Polish, 15/01/2027 in English. */
export const dateText = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(locale(), { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });

/** A chart axis value: round steps, so no trailing zeros ("2 000", "62.5"). */
export const axisNumber = (value: number) => value.toLocaleString(locale(), { maximumFractionDigits: 2 });

/** A share as a percentage with one decimal (0.215 → "21.5%"). */
export const percent = (value: number) => value.toLocaleString(locale(), { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** An amount with its sign, so a gain reads "+12.00". */
export const signed = (value: number) => `${value >= 0 ? "+" : ""}${money(value)}`;

/** The gain or loss colour for an amount. */
export const toneOf = (value: number): "gain" | "loss" => (value >= 0 ? "gain" : "loss");
