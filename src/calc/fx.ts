export type RatePoint = { date: string; pln: number };
/** PLN per one unit, by currency code, each list sorted by date. PLN itself is always 1. */
export type Rates = Record<string, RatePoint[]>;

/** The rate in force on a date: the latest one on or before it (NBP publishes no rates on weekends), else the first known. */
export function plnPerUnit(rates: Rates, currency: string, date?: string): number | undefined {
  if (currency === "PLN") return 1;
  const points = rates[currency];
  if (!points?.length) return undefined;
  if (date === undefined) return points[points.length - 1].pln;
  let found = points[0];
  for (const point of points) {
    if (point.date > date) break;
    found = point;
  }
  return found.pln;
}

/** Converts through PLN. Gives undefined when a rate is missing, so a screen can say so instead of showing a wrong number. */
export function convert(rates: Rates, amount: number, from: string, to: string, date?: string): number | undefined {
  if (from === to) return amount;
  const fromRate = plnPerUnit(rates, from, date);
  const toRate = plnPerUnit(rates, to, date);
  return fromRate === undefined || toRate === undefined ? undefined : (amount * fromRate) / toRate;
}
