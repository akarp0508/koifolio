export const BOND_SERIES = { TOS: 3, ROS: 6, EDO: 10, ROD: 12 } as const; // term in years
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
const addYears = (date: string, years: number) => {
  const moved = new Date(day(date));
  moved.setUTCFullYear(moved.getUTCFullYear() + years);
  return moved.toISOString().slice(0, 10);
};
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

export function valueBond(bond: Bond, on: string): BondValuation {
  const perBond = valuePerBond(bond.purchaseDate, BOND_SERIES[bond.series], parseRates(bond.rates), on);
  const matured = on >= addYears(bond.purchaseDate, BOND_SERIES[bond.series]);
  const redeemed = matured ? perBond : afterEarlyFee(perBond, bond.earlyFee ?? 0);
  return {
    value: perBond * bond.quantity,
    cost: NOMINAL * bond.quantity,
    interest: (perBond - NOMINAL) * bond.quantity,
    ifRedeemedToday: redeemed * bond.quantity,
  };
}
