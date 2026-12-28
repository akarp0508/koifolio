import { NOMINAL, valueBond, type Bond } from "./bonds";
import { convert, type Rates } from "./fx";
import { adjustForSplits, type Close, type Tx } from "./positions";

/** `paidIn`: the money put in so far (deposits and opening balances less withdrawals, and bonds bought with outside money), each at its own day's rate. */
export type ValuePoint = { date: string; holdings: number; cash: number; total: number; paidIn: number };

type Input = {
  transactions: Tx[];
  closes: Map<string, Close[]>; // by instrument id, sorted by date
  currencyOf: Map<string, string>; // the currency of each instrument's prices
  accountCurrency: Map<string, string>;
  rates: Rates;
  base: string;
  bonds?: Bond[];
};

/** Money moved into (or out of) the portfolio from outside: what the "paid in" line adds up. */
const paidInChange = (tx: Tx) => ({ deposit: tx.amount ?? 0, opening: tx.amount ?? 0, withdrawal: -(tx.amount ?? 0) })[tx.type as "deposit"] ?? 0;

const cashChange = (tx: Tx) => {
  const gross = (tx.quantity ?? 0) * (tx.unitPrice ?? 0);
  const amount = tx.amount ?? 0;
  return { buy: -(gross + (tx.fee ?? 0)), sell: gross - (tx.fee ?? 0), dividend: amount - (tx.taxWithheld ?? 0), deposit: amount, opening: amount, withdrawal: -amount, fee: -amount, split: 0 }[tx.type];
};

/**
 * The portfolio's value on each trading day, in the base currency: holdings at the latest close up to that day plus cash,
 * each converted at that day's rate. Starts at the first transaction. A day where a close or rate is missing counts that holding as 0.
 */
export function valueOverTime({ transactions, closes, currencyOf, accountCurrency, rates, base, bonds = [] }: Input): ValuePoint[] {
  const accountOfBond = (bond: Bond) => accountCurrency.get(bond.accountId) ?? base;
  const sorted = [...adjustForSplits(transactions)].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0 && bonds.length === 0) return [];
  const start = [sorted[0]?.date, ...bonds.map((bond) => bond.purchaseDate)].filter(Boolean).sort()[0] as string;
  const dates = [...new Set([...closes.values()].flatMap((list) => list.map((close) => close.date)))].filter((date) => date >= start).sort();

  const quantities = new Map<string, number>(); // instrument id -> quantity (all accounts shown)
  const cash = new Map<string, number>(); // account id -> cash
  const lastClose = new Map<string, number>(); // instrument id -> index into its closes
  let next = 0;
  let paidIn = 0;
  const result: ValuePoint[] = [];

  for (const date of dates) {
    for (; next < sorted.length && sorted[next].date <= date; next++) {
      const tx = sorted[next];
      cash.set(tx.accountId, (cash.get(tx.accountId) ?? 0) + cashChange(tx));
      const moved = paidInChange(tx);
      if (moved !== 0) paidIn += convert(rates, moved, accountCurrency.get(tx.accountId) ?? base, base, tx.date) ?? 0;
      if (tx.instrumentId && (tx.type === "buy" || tx.type === "sell")) {
        quantities.set(tx.instrumentId, (quantities.get(tx.instrumentId) ?? 0) + (tx.type === "buy" ? 1 : -1) * (tx.quantity ?? 0));
      }
    }
    let holdings = 0;
    for (const [instrumentId, quantity] of quantities) {
      const list = closes.get(instrumentId) ?? [];
      let index = lastClose.get(instrumentId) ?? -1;
      while (index + 1 < list.length && list[index + 1].date <= date) index++;
      lastClose.set(instrumentId, index);
      if (index < 0 || quantity <= 1e-9) continue;
      holdings += convert(rates, quantity * list[index].close, currencyOf.get(instrumentId) ?? base, base, date) ?? 0;
    }
    let cashBase = 0;
    for (const [accountId, balance] of cash) cashBase += convert(rates, balance, accountCurrency.get(accountId) ?? base, base, date) ?? 0;
    // Bonds are valued from their terms; one bought with the account's money has left its cash,
    // and one bought with outside money was paid in on its purchase day.
    let bondsPaidIn = 0;
    for (const bond of bonds) {
      if (bond.purchaseDate > date) continue;
      holdings += convert(rates, valueBond(bond, date).value, accountOfBond(bond), base, date) ?? 0;
      const nominal = NOMINAL * bond.quantity;
      if (bond.affectsBalance) cashBase -= convert(rates, nominal, accountOfBond(bond), base, date) ?? 0;
      else bondsPaidIn += convert(rates, nominal, accountOfBond(bond), base, bond.purchaseDate) ?? 0;
    }
    result.push({ date, holdings, cash: cashBase, total: holdings + cashBase, paidIn: paidIn + bondsPaidIn });
  }
  return result;
}

export const PERIODS = [
  { label: "1D", days: 1 },
  { label: "1W", days: 7 },
  { label: "1M", days: 30 },
  { label: "3M", days: 91 },
  { label: "1Y", days: 365 },
] as const;

/**
 * The change from the last point on or before `days` days earlier to the latest point, or undefined when the history is shorter.
 * Any dated values work, e.g. a stock's closes as `total`.
 */
export function changeOver(points: { date: string; total: number }[], days: number): { amount: number; ratio: number } | undefined {
  const latest = points[points.length - 1];
  if (!latest) return undefined;
  const cutoff = new Date(Date.parse(latest.date) - days * 86400000).toISOString().slice(0, 10);
  const earlier = [...points].reverse().find((point) => point.date <= cutoff);
  if (!earlier || earlier.total === 0) return undefined;
  return { amount: latest.total - earlier.total, ratio: (latest.total - earlier.total) / earlier.total };
}
