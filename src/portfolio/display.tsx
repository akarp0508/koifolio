import { Chip, Level } from "koi-ui";
import { t } from "../i18n";
import { STALE_AFTER_MS } from "./rows";

type Risk = "low" | "medium" | "high";
type Price = { fetchedAt: string; source: string };

// Risk as signal bars: one bar in the gain colour for low, three in the loss colour for high.
const RISK_LEVEL = { low: { level: 1, tone: "gain" }, medium: { level: 2, tone: "warning" }, high: { level: 3, tone: "loss" } } as const;

/** An instrument's or holding's risk as signal bars, named for hover and screen readers. */
export function RiskLevel({ risk }: { risk: Risk }) {
  return <Level {...RISK_LEVEL[risk]} label={`${t("Risk")}: ${t(risk)}`} />;
}

/** How long ago a price was fetched, e.g. "5 min" or "3 h". */
export function priceAge(fetchedAt: string) {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(fetchedAt)) / 60000));
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
}

/** A fetched price older than the refresh interval; a manual price never goes stale. */
export const isStalePrice = (price: Price) => price.source !== "manual" && Date.now() - Date.parse(price.fetchedAt) > STALE_AFTER_MS;

/** A price's age as a chip: grey, or orange once the price is stale. */
export function PriceAge({ price }: { price: Price }) {
  return <Chip tone={isStalePrice(price) ? "warning" : "neutral"}>{priceAge(price.fetchedAt)}</Chip>;
}
