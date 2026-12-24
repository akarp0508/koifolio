export type Sale = { accountId: string; date: string; gain: number };
export type Dividend = { accountId: string; date: string; gross: number; withheld: number };

export type TaxGroup = {
  rate: number; // percent
  accountIds: string[];
  realized: number;
  tax: number;
  /** The extra tax if everything still held were sold at today's prices. */
  extraIfSoldToday: number;
};

export type TaxEstimate = { year: number; groups: TaxGroup[]; dividendTax: number; leftOut: string[]; total: number };

const taxOn = (gain: number, rate: number) => Math.max(0, gain) * (rate / 100);

/**
 * The tax for one calendar year. Accounts with the same rate add up (losses offset gains between them, as on a Polish PIT-38),
 * with no carry-forward between years. Each dividend owes its gross at the account's rate minus what was withheld, never below zero.
 * An account without a rate is left out and named in `leftOut`.
 */
export function taxEstimate(year: number, sales: Sale[], dividends: Dividend[], rateOf: Map<string, number | undefined>, unrealizedOf: Map<string, number>, nameOf: (id: string) => string): TaxEstimate {
  const inYear = (date: string) => date.startsWith(`${year}-`);
  const accountIds = [...new Set([...sales, ...dividends].filter((entry) => inYear(entry.date)).map((entry) => entry.accountId))];
  const leftOut = accountIds.filter((id) => rateOf.get(id) === undefined).map(nameOf);

  const byRate = new Map<number, string[]>();
  for (const [id, rate] of rateOf) if (rate !== undefined) byRate.set(rate, [...(byRate.get(rate) ?? []), id]);

  const groups: TaxGroup[] = [...byRate]
    .map(([rate, ids]) => {
      const realized = sales.filter((sale) => inYear(sale.date) && ids.includes(sale.accountId)).reduce((sum, sale) => sum + sale.gain, 0);
      const unrealized = ids.reduce((sum, id) => sum + (unrealizedOf.get(id) ?? 0), 0);
      return { rate, accountIds: ids, realized, tax: taxOn(realized, rate), extraIfSoldToday: taxOn(realized + unrealized, rate) - taxOn(realized, rate) };
    })
    .filter((group) => group.realized !== 0 || group.accountIds.some((id) => accountIds.includes(id)))
    .sort((a, b) => a.rate - b.rate);

  const dividendTax = dividends
    .filter((dividend) => inYear(dividend.date) && rateOf.get(dividend.accountId) !== undefined)
    .reduce((sum, dividend) => sum + Math.max(0, dividend.gross * ((rateOf.get(dividend.accountId) ?? 0) / 100) - dividend.withheld), 0);

  return { year, groups, dividendTax, leftOut, total: groups.reduce((sum, group) => sum + group.tax, 0) + dividendTax };
}
