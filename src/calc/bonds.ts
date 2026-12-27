/**
 * Series by how their value is worked out:
 * - capitalising: interest joins the bond each year (TOS, ROS, EDO, ROD), term in years;
 * - payout: interest is paid out to the account, so the bond stays at its nominal value (COI, ROR, DOR), term in years;
 * - simple: one interest payment at the end, accruing day by day (OTS), term in months.
 * Redemption at maturity is not modelled: a matured bond keeps its final value until it is removed.
 */
export const BOND_SERIES = {
  TOS: { kind: "capitalising", months: 36 },
  ROS: { kind: "capitalising", months: 72 },
  EDO: { kind: "capitalising", months: 120 },
  ROD: { kind: "capitalising", months: 144 },
  COI: { kind: "payout", months: 48 },
  ROR: { kind: "payout", months: 12 },
  DOR: { kind: "payout", months: 24 },
  OTS: { kind: "simple", months: 3 },
} as const;
export type BondSeries = keyof typeof BOND_SERIES;

export const NOMINAL = 100;

export type Bond = {
  id: string;
  series: BondSeries;
  accountId: string;
  quantity: number;
  purchaseDate: string;
  rates: string; // yearly rates in percent, comma-separated; the last one stands in for later years
  earlyFee?: number; // per bond
  affectsBalance: boolean; // the purchase reduced the account's cash
};

const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
const daysBetween = (from: string, to: string) => Math.round((day(to) - day(from)) / 86400000);
const addMonths = (date: string, months: number) => {
  const moved = new Date(day(date));
  moved.setUTCMonth(moved.getUTCMonth() + months);
  return moved.toISOString().slice(0, 10);
};
const addYears = (date: string, years: number) => addMonths(date, years * 12);
const wholeYears = (from: string, to: string) => {
  let years = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
  if (addYears(from, years) > to) years--;
  return years;
};

export const parseRates = (text: string) => text.split(",").map((part) => Number(part.trim().replace(",", "."))).filter((rate) => Number.isFinite(rate));

/**
 * What one yearly-capitalising Polish bond is worth on a day: interest accrues on actual days within each year from the purchase date,
 * and each finished year joins the base. The base is not rounded between years, which is what matches the Ministry of Finance tables.
 */
export function valuePerBond(purchaseDate: string, termYears: number, ratesPercent: number[], on: string): number {
  if (ratesPercent.length === 0) return NOMINAL;
  const maturity = addYears(purchaseDate, termYears);
  const end = on > maturity ? maturity : on;
  if (end < purchaseDate) return NOMINAL;
  const rate = (year: number) => ratesPercent[Math.min(year, ratesPercent.length - 1)] / 100;
  const year = Math.min(wholeYears(purchaseDate, end), termYears - 1);
  let base = NOMINAL;
  for (let i = 0; i < year; i++) base *= 1 + rate(i);
  const start = addYears(purchaseDate, year);
  const growth = (rate(year) * daysBetween(start, end)) / daysBetween(start, addYears(purchaseDate, year + 1));
  return Math.round(base * (1 + growth) * 100) / 100;
}

/** The early redemption fee can't take back more than the interest earned. */
export const afterEarlyFee = (value: number, fee: number) => value - Math.min(fee, value - NOMINAL);

export type BondValuation = { value: number; cost: number; interest: number; ifRedeemedToday: number };

/** What a bond that pays interest once, at the end, is worth: simple interest on actual days, up to maturity. */
export function valueSimple(purchaseDate: string, termMonths: number, ratePercent: number, on: string): number {
  const end = [on, addMonths(purchaseDate, termMonths)].sort()[0];
  if (end <= purchaseDate) return NOMINAL;
  return Math.round(NOMINAL * (1 + (ratePercent / 100) * (daysBetween(purchaseDate, end) / 365)) * 100) / 100;
}

export function valueBond(bond: Bond, on: string): BondValuation {
  const info = BOND_SERIES[bond.series];
  const rates = parseRates(bond.rates);
  const perBond =
    info.kind === "capitalising" ? valuePerBond(bond.purchaseDate, info.months / 12, rates, on)
    : info.kind === "simple" ? valueSimple(bond.purchaseDate, info.months, rates[0] ?? 0, on)
    : NOMINAL;
  const matured = on >= addMonths(bond.purchaseDate, info.months);
  const redeemed = matured ? perBond : afterEarlyFee(perBond, bond.earlyFee ?? 0);
  return {
    value: perBond * bond.quantity,
    cost: NOMINAL * bond.quantity,
    interest: (perBond - NOMINAL) * bond.quantity,
    ifRedeemedToday: redeemed * bond.quantity,
  };
}

/** Where a bond is in its term: when it matures, how much of the term has passed (0 to 1), and this year's rate. */
export function bondTerm(bond: Bond, on: string): { matures: string; passed: number; rateNow: number | undefined } {
  const months = BOND_SERIES[bond.series].months;
  const matures = addMonths(bond.purchaseDate, months);
  const passed = Math.min(1, Math.max(0, daysBetween(bond.purchaseDate, on) / daysBetween(bond.purchaseDate, matures)));
  // The rates are one per year of the term; the last one repeats.
  const rates = parseRates(bond.rates);
  const year = Math.floor(Math.max(0, daysBetween(bond.purchaseDate, on)) / 365);
  return { matures, passed, rateNow: rates[Math.min(year, rates.length - 1)] };
}
