import { fetch } from "../data";
import type { PriceProvider } from "./provider";

// Bankier's public quote endpoints are undocumented, so every answer is read defensively.
const BASE = "https://api.bankier.pl/quotes/public";
const SEARCH_GROUPS = ["companies", "etfs", "foreign_companies"]; // most specific first
const BATCH_SIZE = 50;

// The app's own fetch (koi-core `network: true`), which isn't blocked by CORS.
async function getJson(path: string, params: Record<string, string>): Promise<any> {
  const response = await fetch(`${BASE}${path}?${new URLSearchParams(params)}`);
  if (!response.ok) throw new Error(`Bankier answered ${response.status}`);
  return response.json();
}

const headers = async (symbols: string[]): Promise<any[]> => {
  const result: any[] = [];
  for (let start = 0; start < symbols.length; start += BATCH_SIZE) {
    const batch = symbols.slice(start, start + BATCH_SIZE).join(",");
    const answer = await getJson("/instrument-header/", { symbol: batch });
    if (Array.isArray(answer)) result.push(...answer);
  }
  return result;
};

export const bankier: PriceProvider = {
  async resolve(ticker) {
    const search = await getJson("/instrument-search/", { bankier: "true", query: ticker });
    const candidates = new Set<string>();
    for (const group of SEARCH_GROUPS) {
      for (const item of search?.[group] ?? []) {
        const symbol = item.symbol ?? item.ticker;
        if (symbol) candidates.add(symbol);
      }
    }
    // A search has no tickers for Polish companies, so the headers (which do) tell which candidate is the one.
    const match = (await headers([...candidates])).find((header) => String(header.ticker ?? "").toLowerCase() === ticker.toLowerCase());
    if (!match?.symbol) return null;
    const chart = await getJson("/investor-chart/", { symbols: match.symbol });
    const currency = chart?.data?.[0]?.currency;
    return currency ? { symbol: match.symbol, currency } : null;
  },

  async quotes(symbols) {
    const prices = new Map<string, number>();
    for (const header of await headers(symbols)) {
      if (header.symbol && typeof header.price === "number") prices.set(header.symbol, header.price);
    }
    return prices;
  },
};
