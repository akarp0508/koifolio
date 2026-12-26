// Pure portfolio calculations: no screen code, so screens and AI tools share them.

export type CostMethod = "average" | "fifo";

export type Tx = {
  id: string;
  type: "buy" | "sell" | "dividend" | "deposit" | "withdrawal" | "fee" | "opening" | "split";
  date: string;
  accountId: string;
  instrumentId?: string;
  quantity?: number;
  unitPrice?: number;
  fee?: number;
  amount?: number;
  taxWithheld?: number;
  /** Split: shares after per share before. */
  ratio?: number;
};

export type Position = {
  accountId: string;
  instrumentId: string;
  quantity: number;
  /** What the open quantity cost, fees included. */
  cost: number;
  avgCost: number;
  realizedGain: number;
  /** Net dividends received. */
  dividends: number;
  /** The realized gain of each sale. */
  sales: { date: string; gain: number }[];
  /** Sold more than was held at some point. */
  oversold: boolean;
};

/**
 * Rewrites trades made before a split into today's terms (quantity times the ratio, unit price divided by it),
 * so positions and the stored split-adjusted closes line up. A trade on the split date counts as after the split.
 */
export function adjustForSplits(transactions: Tx[]): Tx[] {
  const splits = transactions.filter((tx) => tx.type === "split" && tx.instrumentId && tx.ratio);
  if (splits.length === 0) return transactions;
  return transactions
    .filter((tx) => tx.type !== "split")
    .map((tx) => {
      if (!tx.instrumentId || (tx.type !== "buy" && tx.type !== "sell")) return tx;
      const factor = splits.filter((split) => split.instrumentId === tx.instrumentId && split.date > tx.date).reduce((product, split) => product * (split.ratio ?? 1), 1);
      if (factor === 1) return tx;
      return { ...tx, quantity: (tx.quantity ?? 0) * factor, unitPrice: (tx.unitPrice ?? 0) / factor };
    });
}

export type Account = { id: string; costMethod: CostMethod };

type Lot = { quantity: number; unitCost: number };

/** Buys before sells on the same day, so a same-day round trip is not oversold. */
const byDate = (a: Tx, b: Tx) => a.date.localeCompare(b.date) || Number(a.type === "sell") - Number(b.type === "sell");

/** Takes `quantity` out of the lots and returns what it cost. FIFO takes the oldest lots, average takes the mean cost. */
function takeFromLots(lots: Lot[], quantity: number, method: CostMethod): { cost: number; missing: number } {
  let remaining = quantity;
  let cost = 0;
  if (method === "average") {
    const held = lots.reduce((sum, lot) => sum + lot.quantity, 0);
    const mean = held > 0 ? lots.reduce((sum, lot) => sum + lot.quantity * lot.unitCost, 0) / held : 0;
    const taken = Math.min(held, quantity);
    for (const lot of lots) lot.quantity -= (lot.quantity / held) * taken;
    return { cost: taken * mean, missing: quantity - taken };
  }
  for (const lot of lots) {
    const taken = Math.min(lot.quantity, remaining);
    lot.quantity -= taken;
    remaining -= taken;
    cost += taken * lot.unitCost;
    if (remaining <= 0) break;
  }
  return { cost, missing: remaining };
}

export function computePositions(transactions: Tx[], accounts: Account[]): Position[] {
  const method = new Map(accounts.map((account) => [account.id, account.costMethod]));
  const lotsByKey = new Map<string, Lot[]>();
  const positions = new Map<string, Position>();

  for (const tx of [...adjustForSplits(transactions)].sort(byDate)) {
    if (!tx.instrumentId || !["buy", "sell", "dividend"].includes(tx.type)) continue;
    const key = `${tx.accountId}|${tx.instrumentId}`;
    const position = positions.get(key) ?? { accountId: tx.accountId, instrumentId: tx.instrumentId, quantity: 0, cost: 0, avgCost: 0, realizedGain: 0, dividends: 0, sales: [], oversold: false };
    const lots = lotsByKey.get(key) ?? [];
    const quantity = tx.quantity ?? 0;
    const gross = quantity * (tx.unitPrice ?? 0);

    if (tx.type === "buy") {
      lots.push({ quantity, unitCost: quantity > 0 ? (gross + (tx.fee ?? 0)) / quantity : 0 });
    } else if (tx.type === "sell") {
      const { cost, missing } = takeFromLots(lots, quantity, method.get(tx.accountId) ?? "average");
      const sold = quantity - missing;
      const proceeds = quantity > 0 ? ((gross - (tx.fee ?? 0)) * sold) / quantity : 0;
      position.realizedGain += proceeds - cost;
      position.sales.push({ date: tx.date, gain: proceeds - cost });
      if (missing > 1e-9) position.oversold = true;
    } else {
      position.dividends += (tx.amount ?? 0) - (tx.taxWithheld ?? 0);
    }

    lotsByKey.set(key, lots);
    position.quantity = lots.reduce((sum, lot) => sum + lot.quantity, 0);
    position.cost = lots.reduce((sum, lot) => sum + lot.quantity * lot.unitCost, 0);
    position.avgCost = position.quantity > 0 ? position.cost / position.quantity : 0;
    positions.set(key, position);
  }
  return [...positions.values()];
}

/** Cash per account, from its transactions only (never stored). */
/** How one transaction moves its account's cash: buys take money out, sales, dividends (after tax) and deposits bring it in. */
export function cashChange(tx: Tx): number {
  const gross = (tx.quantity ?? 0) * (tx.unitPrice ?? 0);
  const amount = tx.amount ?? 0;
  return {
    buy: -(gross + (tx.fee ?? 0)),
    sell: gross - (tx.fee ?? 0),
    dividend: amount - (tx.taxWithheld ?? 0),
    deposit: amount,
    opening: amount,
    withdrawal: -amount,
    fee: -amount,
    split: 0,
  }[tx.type];
}

/** How many shares of an instrument an account held at the end of a day: buys less sales up to it, with splits applied. */
export function heldOn(transactions: Tx[], accountId: string, instrumentId: string, date: string): number {
  const mine = transactions
    .filter((tx) => tx.accountId === accountId && tx.instrumentId === instrumentId && tx.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date));
  let quantity = 0;
  for (const tx of mine) {
    if (tx.type === "buy") quantity += tx.quantity ?? 0;
    else if (tx.type === "sell") quantity -= tx.quantity ?? 0;
    else if (tx.type === "split") quantity *= tx.ratio ?? 1;
  }
  return quantity;
}

/**
 * The shares a dividend was paid on. It goes to whoever held them on the record date, a few days before it is paid,
 * which isn't stored: so when everything was sold by the payment day, the last shares held before that count.
 */
export function sharesForDividend(transactions: Tx[], accountId: string, instrumentId: string, date: string): number {
  const held = heldOn(transactions, accountId, instrumentId, date);
  if (held > 1e-9) return held;
  const lastSale = transactions
    .filter((tx) => tx.accountId === accountId && tx.instrumentId === instrumentId && tx.type === "sell" && tx.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!lastSale) return 0;
  const dayBefore = new Date(Date.parse(lastSale.date) - 86400000).toISOString().slice(0, 10);
  return heldOn(transactions, accountId, instrumentId, dayBefore);
}

export function cashBalances(transactions: Tx[]): Map<string, number> {
  const cash = new Map<string, number>();
  for (const tx of transactions) cash.set(tx.accountId, (cash.get(tx.accountId) ?? 0) + cashChange(tx));
  return cash;
}

export type Close = { date: string; close: number };

/** What a holding was worth each day: the quantity held at the end of that day times the close. Days before the first purchase are left out. */
/**
 * Shares held and what they cost, by the average-cost method, in the trades' own price currency
 * (fees left out: they are in the account's currency). A sale takes out its share of the cost.
 */
function heldCost(trades: Tx[]) {
  let quantity = 0;
  let cost = 0;
  for (const trade of trades) {
    const shares = trade.quantity ?? 0;
    if (trade.type === "buy") {
      quantity += shares;
      cost += shares * (trade.unitPrice ?? 0);
    } else if (quantity > 1e-9) {
      cost -= (cost / quantity) * Math.min(shares, quantity);
      quantity -= shares;
    }
  }
  return { quantity, cost };
}

const tradesInOrder = (transactions: Tx[]) =>
  adjustForSplits(transactions).filter((tx) => tx.type === "buy" || tx.type === "sell").sort((a, b) => a.date.localeCompare(b.date));

/** The held shares' value at each close, and what they cost, while any are held. */
export function valueHistory(transactions: Tx[], closes: Close[]): { date: string; value: number; cost: number }[] {
  const trades = tradesInOrder(transactions);
  const result: { date: string; value: number; cost: number }[] = [];
  let next = 0;
  for (const { date, close } of [...closes].sort((a, b) => a.date.localeCompare(b.date))) {
    while (next < trades.length && trades[next].date <= date) next++;
    const { quantity, cost } = heldCost(trades.slice(0, next));
    if (quantity > 1e-9) result.push({ date, value: quantity * close, cost });
  }
  return result;
}

/** The average price paid for the shares held now, in the trades' price currency; undefined when none are held. */
export function avgBuyPrice(transactions: Tx[]): number | undefined {
  const { quantity, cost } = heldCost(tradesInOrder(transactions));
  return quantity > 1e-9 ? cost / quantity : undefined;
}
