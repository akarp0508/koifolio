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

export type CostFxRule = "previous_publication" | "transaction_date";

type Convertible = { type: string; date: string; accountId: string; unitPrice?: number; fee?: number; amount?: number; taxWithheld?: number };

/**
 * Converts every money field of each transaction to the base currency at the rate of its own date (or the day before it),
 * so the same position calculator then gives cost and realized gains in the base currency, lots and FIFO included.
 * A transaction whose rate is missing is kept as it was.
 */
export function convertTransactions<T extends Convertible>(transactions: T[], rates: Rates, accountCurrency: Map<string, string>, base: string, rule: CostFxRule): T[] {
  return transactions.map((tx) => {
    const currency = accountCurrency.get(tx.accountId) ?? base;
    const rateDate = rule === "previous_publication" ? new Date(Date.parse(tx.date) - 86400000).toISOString().slice(0, 10) : tx.date;
    const one = convert(rates, 1, currency, base, rateDate);
    if (one === undefined) return tx;
    const scale = (value: number | undefined) => (value === undefined ? undefined : value * one);
    return { ...tx, unitPrice: scale(tx.unitPrice), fee: scale(tx.fee), amount: scale(tx.amount), taxWithheld: scale(tx.taxWithheld) };
  });
}
