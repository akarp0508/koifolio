import { describe, expect, it } from "vitest";
import { convert, type Rates } from "./fx";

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
