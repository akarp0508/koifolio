// A small translation helper: English text is the key, Polish is looked up in `pl`. Anything missing stays English.
import { pl } from "./pl";

export type Language = "en" | "pl";
let current: Language = "en";

/** Called by the app shell on every render with the language setting, so screens read it through `t`. */
export const setLanguage = (language: string) => { current = language === "pl" ? "pl" : "en"; };
export const locale = () => (current === "pl" ? "pl-PL" : "en-GB");
export const t = (text: string): string => (current === "pl" ? pl[text] ?? text : text);
