import { expect, test } from "vitest";
import type { Tx } from "../calc/positions";
import { buildPortfolio } from "./rows";

test("a USD share bought from a PLN account has its gain in PLN, not USD value minus PLN cost", () => {
  const account = { id: "ike", name: "IKE", currency: "PLN", costMethod: "average" as const };
  // 2 shares bought for 1,500 PLN each; the price is 400 USD and a dollar is 4 PLN, so each is worth 1,600 PLN.
  const transactions: Tx[] = [
    { id: "t1", type: "deposit", date: "2026-01-02", accountId: "ike", amount: 3000 },
    { id: "t2", type: "buy", date: "2026-01-05", accountId: "ike", instrumentId: "msft", quantity: 2, unitPrice: 1500, fee: 0 },
  ];
  const portfolio = buildPortfolio({
    transactions,
    convertedTransactions: transactions, // PLN is the base currency: nothing to convert
    accounts: [account],
    instruments: [{ id: "msft", ticker: "MSFT", sector: "Tech", risk: "low" }],
    prices: [{ instrumentId: "msft", price: 400, currency: "USD", fetchedAt: new Date().toISOString(), source: "bankier" }],
    plans: [],
    bonds: [],
    toBase: (amount, from) => (from === "USD" ? amount * 4 : amount),
    baseCurrency: "PLN",
  });
  expect(portfolio.rows[0].value).toBe(800); // USD, shown with its currency
  expect(portfolio.rows[0].gainBase).toBe(200); // 3,200 PLN worth - 3,000 PLN paid
  expect(portfolio.gain).toBe(200);
});

test("what needs attention comes as the ticker and an English problem the screen translates", () => {
  const account = { id: "a", name: "Main", currency: "PLN", costMethod: "average" as const };
  const portfolio = buildPortfolio({
    transactions: [{ id: "t1", type: "buy", date: "2026-01-05", accountId: "a", instrumentId: "x", quantity: 1, unitPrice: 10, fee: 0 }],
    convertedTransactions: [],
    accounts: [account],
    instruments: [{ id: "x", ticker: "XYZ", sector: "", risk: "low" }],
    prices: [],
    plans: [],
    bonds: [],
    toBase: (amount) => amount,
    baseCurrency: "PLN",
  });
  expect(portfolio.attention).toEqual([{ ticker: "XYZ", problem: "no price yet" }]);
});
