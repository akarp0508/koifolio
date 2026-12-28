import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCollection, useSeries } from "../data";
import { bankier } from "./bankier";
import type { DayPrice, HistoryProvider } from "./provider";

const RECHECK_DAYS = 7; // the source may correct the last days
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const HISTORY_YEARS = 5; // every instrument keeps at least this much, held or not
const MARGIN_DAYS = 7; // a little more, so a 5-year return has a price to start from
const SLACK_DAYS = 5; // a gap this short at the start is just weekends and holidays with no trading
const EARLIEST = "1970-01-02"; // "everything the source has": it starts its own history much later

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);

/** The first day of history an instrument should have: five years (and a week) back, or its first trade if that is older. */
export function historyStart(firstTrade: string | undefined, now = today()) {
  const date = new Date(`${now}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() - HISTORY_YEARS); // 29 February rolls to 1 March
  date.setUTCDate(date.getUTCDate() - MARGIN_DAYS);
  const yearsBack = date.toISOString().slice(0, 10);
  return firstTrade && firstTrade < yearsBack ? firstTrade : yearsBack;
}

const HistoryContext = createContext<Map<string, DayPrice[]>>(new Map());
/** The stored daily prices (open, high, low, close) by instrument id. */
export const useCloses = () => useContext(HistoryContext);

const FullHistoryContext = createContext<(instrumentId: string) => void>(() => {});
/** Asks for an instrument's whole history, older than the five years kept for every instrument (e.g. when its chart shows "all"). */
export const useFullHistory = () => useContext(FullHistoryContext);

/** Keeps the daily history of every instrument that has a price symbol, and shares the closes with the screens. */
export function HistoryUpdates({ children, provider = bankier }: { children: ReactNode; provider?: HistoryProvider }) {
  const { records: instruments } = useCollection("instruments");
  const [closes, setCloses] = useState<Map<string, DayPrice[]>>(new Map());
  const value = useMemo(() => closes, [closes]);
  // Instruments whose whole history was asked for in this run of the app.
  const [full, setFull] = useState<ReadonlySet<string>>(new Set());
  const askFull = useCallback((id: string) => setFull((current) => (current.has(id) ? current : new Set(current).add(id))), []);
  return (
    <HistoryContext.Provider value={value}>
    <FullHistoryContext.Provider value={askFull}>
      {instruments.filter((instrument) => instrument.symbol).map((instrument) => (
        <InstrumentHistory
          key={instrument.id}
          instrumentId={instrument.id}
          symbol={instrument.symbol!}
          isin={instrument.isin}
          provider={provider}
          full={full.has(instrument.id)}
          publish={(list) => setCloses((current) => (current.get(instrument.id) === list ? current : new Map(current).set(instrument.id, list)))}
        />
      ))}
      {children}
    </FullHistoryContext.Provider>
    </HistoryContext.Provider>
  );
}

type InstrumentHistoryProps = { instrumentId: string; symbol: string; isin?: string; provider: HistoryProvider; full: boolean; publish: (days: DayPrice[]) => void };

function InstrumentHistory({ instrumentId, symbol, isin, provider, full, publish }: InstrumentHistoryProps) {
  const { records: transactions } = useCollection("transactions");
  const { points, add, loading } = useSeries("history", instrumentId);
  const firstStored = points[0]?.date;
  const lastStored = points[points.length - 1]?.date;
  useEffect(() => { if (!loading) publish(points); }, [points, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  const firstTrade = transactions.filter((transaction) => transaction.instrumentId === instrumentId).map((transaction) => transaction.date).sort()[0];
  const start = historyStart(firstTrade);
  const wanted = full ? EARLIEST : start; // the first day this instrument's history should reach
  const asked = useRef(""); // the earliest day already asked for in this run, so a stock with nothing older isn't asked again

  useEffect(() => {
    if (loading) return;
    let recheck = true; // only the first check after start re-reads the last days
    const update = async () => {
      // Missing days since the last stored one (a few days back, for corrections), or the whole history.
      const from = lastStored ? addDays(lastStored, recheck ? -RECHECK_DAYS : 1) : start;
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
  }, [loading, lastStored === undefined, symbol, isin, start]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stored days that start later than wanted (kept before this was 5 years, an older trade entered later, or the whole history asked for)
  // need the days before them. A stock listed more recently has nothing earlier: it is asked once per run, and the source returns no days.
  useEffect(() => {
    if (loading || !firstStored || wanted >= addDays(firstStored, -SLACK_DAYS) || (asked.current && asked.current <= wanted)) return;
    asked.current = wanted;
    provider.daily(symbol, isin, wanted, firstStored).then((days) => (days.length > 0 ? add(days) : undefined)).catch(() => { asked.current = ""; }); // optional: retry later
  }, [loading, firstStored, wanted, symbol, isin]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
