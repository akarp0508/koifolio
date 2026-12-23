/** A source of share prices. Bankier is the first; another source only has to implement this. */
export type Quote = { price: number; currency: string; source: string };

export interface PriceProvider {
  /** Finds the source's symbol and currency for a ticker, or null when it doesn't know it. */
  resolve(ticker: string): Promise<{ symbol: string; currency: string } | null>;
  /** Latest prices by symbol; symbols the source didn't answer for are left out. */
  quotes(symbols: string[]): Promise<Map<string, number>>;
}
