import { useEffect } from "react";
import { useCollection, useSeries } from "../data";
import { bankier } from "./bankier";
import type { HistoryProvider } from "./provider";

const RECHECK_DAYS = 7; // the source may correct the last days
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const DEFAULT_DAYS = 30; // for an instrument with no trades yet

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);

/** Keeps the daily history of every instrument that has a price symbol. Renders nothing. */
export function HistoryUpdates({ provider = bankier }: { provider?: HistoryProvider }) {
  const { records: instruments } = useCollection("instruments");
  return <>{instruments.filter((instrument) => instrument.symbol).map((instrument) => (
    <InstrumentHistory key={instrument.id} instrumentId={instrument.id} symbol={instrument.symbol!} isin={instrument.isin} provider={provider} />
  ))}</>;
}

function InstrumentHistory({ instrumentId, symbol, isin, provider }: { instrumentId: string; symbol: string; isin?: string; provider: HistoryProvider }) {
  const { records: transactions } = useCollection("transactions");
  const { points: latest, add, loading } = useSeries("history", instrumentId, { last: 1 });
  const lastStored = latest[0]?.date;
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
  return null;
}
