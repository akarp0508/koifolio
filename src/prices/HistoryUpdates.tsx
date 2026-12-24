import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Close } from "../calc/positions";
import { useCollection, useSeries } from "../data";
import { bankier } from "./bankier";
import type { HistoryProvider } from "./provider";

const RECHECK_DAYS = 7; // the source may correct the last days
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const DEFAULT_DAYS = 30; // for an instrument with no trades yet
const SLACK_DAYS = 5; // a gap this short at the start is just weekends and holidays with no trading

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);

const HistoryContext = createContext<Map<string, Close[]>>(new Map());
/** The stored daily closes by instrument id. */
export const useCloses = () => useContext(HistoryContext);

/** Keeps the daily history of every instrument that has a price symbol, and shares the closes with the screens. */
export function HistoryUpdates({ children, provider = bankier }: { children: ReactNode; provider?: HistoryProvider }) {
  const { records: instruments } = useCollection("instruments");
  const [closes, setCloses] = useState<Map<string, Close[]>>(new Map());
  const value = useMemo(() => closes, [closes]);
  return (
    <HistoryContext.Provider value={value}>
      {instruments.filter((instrument) => instrument.symbol).map((instrument) => (
        <InstrumentHistory
          key={instrument.id}
          instrumentId={instrument.id}
          symbol={instrument.symbol!}
          isin={instrument.isin}
          provider={provider}
          publish={(list) => setCloses((current) => (current.get(instrument.id) === list ? current : new Map(current).set(instrument.id, list)))}
        />
      ))}
      {children}
    </HistoryContext.Provider>
  );
}

function InstrumentHistory({ instrumentId, symbol, isin, provider, publish }: { instrumentId: string; symbol: string; isin?: string; provider: HistoryProvider; publish: (closes: Close[]) => void }) {
  const { records: transactions } = useCollection("transactions");
  const { points, add, loading } = useSeries("history", instrumentId);
  const firstStored = points[0]?.date;
  const lastStored = points[points.length - 1]?.date;
  useEffect(() => { if (!loading) publish(points); }, [points, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  const firstTrade = transactions.filter((transaction) => transaction.instrumentId === instrumentId).map((transaction) => transaction.date).sort()[0];

  useEffect(() => {
    if (loading) return;
    let recheck = true; // only the first check after start re-reads the last days
    const update = async () => {
      // Missing days since the last stored one (a few days back, for corrections), or since the first trade.
      const from = lastStored ? addDays(lastStored, recheck ? -RECHECK_DAYS : 1) : firstTrade ?? addDays(today(), -DEFAULT_DAYS);
      recheck = false;
      try {
        const days = await provider.daily(symbol, isin, from, today()); // today is unfinished, so left out
        if (days.length > 0) await add(days);
      } catch {
        // History is optional: try again at the next check.
      }
    };
    void update();
    const timer = setInterval(() => void update(), CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [loading, lastStored === undefined, symbol, isin, firstTrade]); // eslint-disable-line react-hooks/exhaustive-deps

  // A trade older than the stored days (entered later, or the instrument was added before its trades) needs the days before them.
  useEffect(() => {
    if (loading || !firstStored || !firstTrade || firstTrade >= addDays(firstStored, -SLACK_DAYS)) return;
    provider.daily(symbol, isin, firstTrade, firstStored).then((days) => (days.length > 0 ? add(days) : undefined)).catch(() => {}); // optional: retry next start
  }, [loading, firstStored, firstTrade, symbol, isin]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
