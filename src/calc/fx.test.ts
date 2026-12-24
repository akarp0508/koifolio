import { describe, expect, it } from "vitest";
import { convert, convertTransactions, type Rates } from "./fx";

const rates: Rates = {
  USD: [{ date: "2026-01-02", pln: 4 }, { date: "2026-01-05", pln: 5 }],
  EUR: [{ date: "2026-01-02", pln: 4.5 }],
};

describe("fx", () => {
  it("uses the latest rate on or before the date", () => {
    expect(convert(rates, 10, "USD", "PLN", "2026-01-04")).toBe(40);
    expect(convert(rates, 10, "USD", "PLN", "2026-01-05")).toBe(50);
    expect(convert(rates, 10, "USD", "PLN")).toBe(50);
  });
  it("converts between two foreign currencies through PLN", () => {
    expect(convert(rates, 9, "EUR", "USD", "2026-01-02")).toBeCloseTo(10.125);
  });
  it("gives undefined without a rate", () => {
    expect(convert(rates, 1, "CHF", "PLN")).toBeUndefined();
  });
});

describe("convertTransactions", () => {
  const buy = { type: "buy", date: "2026-01-05", accountId: "a", unitPrice: 10, fee: 1 };
  const accounts = new Map([["a", "USD"]]);
  it("uses the day before for previous_publication", () => {
    const [tx] = convertTransactions([buy], rates, accounts, "PLN", "previous_publication"); // 2026-01-04 -> rate 4
    expect(tx.unitPrice).toBe(40);
    expect(tx.fee).toBe(4);
  });
  it("uses the trade date for transaction_date", () => {
    const [tx] = convertTransactions([buy], rates, accounts, "PLN", "transaction_date"); // rate 5
    expect(tx.unitPrice).toBe(50);
  });
});
