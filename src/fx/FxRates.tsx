import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { convert, type RatePoint, type Rates } from "../calc/fx";
import { fetch, useCollection, useSeries, useSingle } from "../data";

const NBP = "https://api.nbp.pl/api/exchangerates/rates/a";
const CHUNK_DAYS = 360; // NBP answers at most 367 days per request
const DEFAULT_DAYS = 30;
const SLACK_DAYS = 5; // a gap this short at the start is just weekends and holidays with no rates

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);

type FxValue = { rates: Rates; baseCurrency: string; toBase: (amount: number, from: string, date?: string) => number | undefined };
const FxContext = createContext<FxValue>({ rates: {}, baseCurrency: "PLN", toBase: (amount) => amount });
export const useFx = () => useContext(FxContext);

/** Rates for every currency in use, fetched from NBP and kept in a series per currency. */
export function FxRates({ children }: { children: ReactNode }) {
  const { value: settings } = useSingle("settings");
  const { records: accounts } = useCollection("accounts");
  const { records: instruments } = useCollection("instruments");
  const [rates, setRates] = useState<Rates>({});

  const currencies = useMemo(() => {
    const used = new Set([settings.baseCurrency, ...accounts.map((account) => account.currency), ...instruments.flatMap((instrument) => instrument.currency ?? [])]);
    used.delete("PLN");
    return [...used].sort();
  }, [settings.baseCurrency, accounts, instruments]);

  const value = useMemo<FxValue>(
    () => ({ rates, baseCurrency: settings.baseCurrency, toBase: (amount, from, date) => convert(rates, amount, from, settings.baseCurrency, date) }),
    [rates, settings.baseCurrency],
  );

  return (
    <FxContext.Provider value={value}>
      {currencies.map((code) => (
        <CurrencyRates key={code} code={code} publish={(points) => setRates((current) => (current[code] === points ? current : { ...current, [code]: points }))} />
      ))}
      {children}
    </FxContext.Provider>
  );
}

async function fetchRates(code: string, from: string, to: string): Promise<RatePoint[]> {
  const points: RatePoint[] = [];
  for (let start = from; start <= to; start = addDays(start, CHUNK_DAYS + 1)) {
    const end = [addDays(start, CHUNK_DAYS), to].sort()[0];
    const response = await fetch(`${NBP}/${code}/${start}/${end}/?format=json`);
    if (response.status === 404) continue; // no rates in the range (e.g. only weekend days)
    if (!response.ok) throw new Error(`NBP answered ${response.status}`);
    for (const rate of (await response.json()).rates ?? []) points.push({ date: rate.effectiveDate, pln: rate.mid });
  }
  return points;
}

/** Loads one currency's series, tops it up from NBP, and hands the points to the provider. Renders nothing. */
function CurrencyRates({ code, publish }: { code: string; publish: (points: RatePoint[]) => void }) {
  const { records: transactions } = useCollection("transactions");
  const { points, add, loading } = useSeries("fx", code);
  const firstStored = points[0]?.date;
  const lastStored = points[points.length - 1]?.date;
  const firstTransaction = transactions.map((transaction) => transaction.date).sort()[0];

  useEffect(() => { if (!loading) publish(points); }, [points, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (loading) return;
    // A week before the first transaction, so a weekend purchase still finds the Friday rate.
    const wanted = addDays(firstTransaction ?? addDays(today(), -DEFAULT_DAYS), -7);
    const ranges: [string, string][] = [];
    if (!firstStored || !lastStored) ranges.push([wanted, today()]);
    else {
      // An older transaction added later needs the rates before the stored ones.
      if (wanted < addDays(firstStored, -SLACK_DAYS)) ranges.push([wanted, addDays(firstStored, -1)]);
      if (addDays(lastStored, 1) <= today()) ranges.push([addDays(lastStored, 1), today()]);
    }
    for (const [from, to] of ranges) {
      fetchRates(code, from, to).then((fresh) => (fresh.length > 0 ? add(fresh) : undefined)).catch(() => {}); // optional: retry next start
    }
  }, [loading, code, firstStored, lastStored, firstTransaction]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
