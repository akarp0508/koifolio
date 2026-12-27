import { NOMINAL, valueBond, type Bond, type BondValuation } from "../calc/bonds";
import { cashBalances, computePositions, type Account, type Tx } from "../calc/positions";

type Named = { id: string };
type Price = { instrumentId: string; price: number; currency: string; fetchedAt: string; source: string };
type Instrument = Named & { ticker: string; sector: string; risk: "low" | "medium" | "high" };
type Plan = { accountId: string; instrumentId: string; risk: "" | Instrument["risk"]; targetPrice?: number; stopPrice?: number };
type AccountRecord = Named & Account & { name: string; currency: string };

export type Row = {
  key: string;
  instrumentId: string;
  accountId: string;
  ticker: string;
  account: string;
  sector: string;
  risk: Instrument["risk"];
  quantity: number;
  avgCost: number;
  price?: Price;
  value?: number; // in the price's currency
  valueBase?: number;
  costBase?: number;
  gainBase?: number;
  /** Part of gainBase that comes from the currency moving since the purchases. */
  currencyGainBase?: number;
  weight: number; // share of the invested total, 0 when not counted
  oversold: boolean;
};

export type BondRow = { id: string; series: string; account: string; accountId: string; quantity: number; purchaseDate: string; valuation: BondValuation; valueBase?: number; costBase?: number };

export type Portfolio = {
  rows: Row[];
  bondRows: BondRow[];
  counted: Row[];
  invested: number;
  cost: number;
  gain: number;
  cash: number;
  cashByAccount: Map<string, number>; // in the base currency
  /** What needs a look: a holding's ticker and the problem, as an English text the screen translates. */
  attention: { ticker: string; problem: string }[];
};

export const STALE_AFTER_MS = 60 * 60 * 1000;

type Input = {
  transactions: Tx[];
  accounts: AccountRecord[];
  instruments: Instrument[];
  prices: Price[];
  plans: Plan[];
  bonds: Bond[];
  /** Converts an amount to the base currency; undefined when no rate is known. */
  toBase: (amount: number, from: string, date?: string) => number | undefined;
  /** The transactions with money converted at each trade's rate, for cost in the base currency. */
  convertedTransactions: Tx[];
  baseCurrency: string;
  now?: number;
};

/** The open positions with values in the base currency, the totals, and what needs attention. */
export function buildPortfolio({ transactions, accounts, instruments, prices, plans, bonds, toBase, convertedTransactions, baseCurrency, now = Date.now() }: Input): Portfolio {
  const costAtPurchase = new Map(computePositions(convertedTransactions, accounts).map((position) => [`${position.accountId}|${position.instrumentId}`, position.cost]));
  const instrumentOf = new Map(instruments.map((instrument) => [instrument.id, instrument]));
  const accountOf = new Map(accounts.map((account) => [account.id, account]));
  const priceOf = new Map(prices.map((price) => [price.instrumentId, price]));
  const attention: { ticker: string; problem: string }[] = [];

  const rows: Row[] = computePositions(transactions, accounts)
    .filter((position) => position.quantity > 1e-9)
    .map((position) => {
      const instrument = instrumentOf.get(position.instrumentId);
      const account = accountOf.get(position.accountId);
      const price = priceOf.get(position.instrumentId);
      const plan = plans.find((candidate) => candidate.accountId === position.accountId && candidate.instrumentId === position.instrumentId);
      const value = price ? position.quantity * price.price : undefined;
      const valueBase = price && value !== undefined ? toBase(value, price.currency) : undefined;
      const costToday = toBase(position.cost, account?.currency ?? baseCurrency); // cost at today's rate
      const costBase = costAtPurchase.get(`${position.accountId}|${position.instrumentId}`) ?? costToday; // cost at the rates of the purchases
      const ticker = instrument?.ticker ?? "?";
      const flag = (problem: string) => attention.push({ ticker, problem });
      if (position.oversold) flag("sold more than was held");
      if (price && plan?.targetPrice !== undefined && price.price >= plan.targetPrice) flag("reached its target price");
      if (price && plan?.stopPrice !== undefined && price.price <= plan.stopPrice) flag("fell to its stop price");
      if (!price) flag("no price yet");
      else if (price.source !== "manual" && now - Date.parse(price.fetchedAt) > STALE_AFTER_MS) flag("price is stale");
      else if (valueBase === undefined || costBase === undefined) flag("no exchange rate yet");
      return {
        key: `${position.accountId}|${position.instrumentId}`,
        instrumentId: position.instrumentId,
        accountId: position.accountId,
        ticker,
        account: account?.name ?? "?",
        sector: instrument?.sector || "(no sector)",
        risk: plan?.risk || instrument?.risk || "medium", // the plan's risk wins
        quantity: position.quantity,
        avgCost: position.avgCost,
        price,
        value,
        valueBase,
        costBase,
        gainBase: valueBase !== undefined && costBase !== undefined ? valueBase - costBase : undefined,
        currencyGainBase: costToday !== undefined && costBase !== undefined ? costToday - costBase : undefined,
        weight: 0,
        oversold: position.oversold,
      };
    });

  const today = new Date(now).toISOString().slice(0, 10);
  const bondRows: BondRow[] = bonds.filter((bond) => accountOf.has(bond.accountId)).map((bond) => {
    const valuation = valueBond(bond, today);
    const currency = accountOf.get(bond.accountId)?.currency ?? baseCurrency;
    return { id: bond.id, series: bond.series, account: accountOf.get(bond.accountId)?.name ?? "?", accountId: bond.accountId, quantity: bond.quantity, purchaseDate: bond.purchaseDate, valuation, valueBase: toBase(valuation.value, currency), costBase: toBase(valuation.cost, currency) };
  });
  const countedBonds = bondRows.filter((bond) => bond.valueBase !== undefined && bond.costBase !== undefined);
  const counted = rows.filter((row) => row.valueBase !== undefined && row.costBase !== undefined);
  const bondValue = countedBonds.reduce((sum, bond) => sum + (bond.valueBase ?? 0), 0);
  const bondCost = countedBonds.reduce((sum, bond) => sum + (bond.costBase ?? 0), 0);
  const invested = counted.reduce((sum, row) => sum + (row.valueBase ?? 0), 0) + bondValue;
  const cost = counted.reduce((sum, row) => sum + (row.costBase ?? 0), 0) + bondCost;
  const gain = counted.reduce((sum, row) => sum + (row.gainBase ?? 0), 0) + (bondValue - bondCost);
  for (const row of counted) row.weight = invested > 0 ? (row.valueBase ?? 0) / invested : 0;

  const cashByAccount = new Map([...cashBalances(transactions)].map(([accountId, balance]) => [accountId, toBase(balance, accountOf.get(accountId)?.currency ?? baseCurrency) ?? 0]));
  // A bond bought with the account's money has already left its cash.
  for (const bond of bonds) {
    if (!bond.affectsBalance || !accountOf.has(bond.accountId)) continue;
    const cost = toBase(NOMINAL * bond.quantity, accountOf.get(bond.accountId)?.currency ?? baseCurrency) ?? 0;
    cashByAccount.set(bond.accountId, (cashByAccount.get(bond.accountId) ?? 0) - cost);
  }
  const cash = [...cashByAccount.values()].reduce((sum, value) => sum + value, 0);
  return { rows, bondRows, counted, invested, cost, gain, cash, cashByAccount, attention };
}

/** Total value per group (sector or risk) with its share, biggest first. */
export function breakdown(counted: Row[], invested: number, groupOf: (row: Row) => string) {
  const totals = new Map<string, number>();
  for (const row of counted) totals.set(groupOf(row), (totals.get(groupOf(row)) ?? 0) + (row.valueBase ?? 0));
  return [...totals]
    .map(([name, value]) => ({ name, value, share: invested > 0 ? value / invested : 0 }))
    .sort((a, b) => b.value - a.value);
}
