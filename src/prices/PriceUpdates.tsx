import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useCollection } from "../data";
import { bankier } from "./bankier";
import type { PriceProvider } from "./provider";

const EVERY_MS = 15 * 60 * 1000;

type PriceUpdatesValue = { refresh: () => Promise<void>; refreshing: boolean; error: string | null };
const PriceUpdatesContext = createContext<PriceUpdatesValue>({ refresh: async () => {}, refreshing: false, error: null });
export const usePriceUpdates = () => useContext(PriceUpdatesContext);

/** Fetches prices on start, every 15 minutes and on demand. A failure keeps the last prices and never blocks the app. */
export function PriceUpdates({ children, provider = bankier }: { children: ReactNode; provider?: PriceProvider }) {
  const instruments = useCollection("instruments");
  const prices = useCollection("prices");
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The timer must see the latest data without restarting, so it calls through a ref.
  const latest = useRef({ instruments, prices });
  latest.current = { instruments, prices };

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const { instruments, prices } = latest.current;
      const symbolOf = new Map<string, string>(); // instrument id -> source symbol
      const currencyOf = new Map<string, string>(); // instrument id -> quote currency, also for ones resolved just now
      for (const instrument of instruments.records) {
        if (instrument.symbol) {
          symbolOf.set(instrument.id, instrument.symbol);
          currencyOf.set(instrument.id, instrument.currency ?? "");
          continue;
        }
        const found = await provider.resolve(instrument.ticker);
        if (!found) continue;
        await instruments.update(instrument.id, { symbol: found.symbol, isin: found.isin, currency: found.currency });
        symbolOf.set(instrument.id, found.symbol);
        currencyOf.set(instrument.id, found.currency);
      }
      const quotes = await provider.quotes([...new Set(symbolOf.values())]);
      const now = new Date().toISOString();
      for (const instrument of instruments.records) {
        const price = quotes.get(symbolOf.get(instrument.id) ?? "");
        const currency = currencyOf.get(instrument.id) ?? "";
        if (price === undefined) continue;
        const existing = prices.records.find((record) => record.instrumentId === instrument.id);
        const fields = { instrumentId: instrument.id, price, currency, fetchedAt: now, source: "bankier" };
        await (existing ? prices.update(existing.id, fields) : prices.create(fields));
      }
      setError(null);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setRefreshing(false);
    }
  }, [provider]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), EVERY_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return <PriceUpdatesContext.Provider value={{ refresh, refreshing, error }}>{children}</PriceUpdatesContext.Provider>;
}
