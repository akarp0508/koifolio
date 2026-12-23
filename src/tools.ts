import { toolFor } from "koi-core";
import { z } from "zod";
import { computePositions } from "./calc/positions";
import type { collections } from "./data";

const tool = toolFor<typeof collections>();

/** Open positions with cost, realized gain and dividends, from the same code the Portfolio page uses. */
export const tools = {
  portfolio_positions: tool({
    description: "Open and closed positions per account and instrument: quantity, cost, average cost, realized gain, net dividends, oversold flag.",
    input: z.object({}),
    run: (_input, { collections }) => {
      const tickers = new Map(collections.instruments.list().map((instrument) => [instrument.id, instrument.ticker]));
      const accounts = collections.accounts.list();
      return computePositions(collections.transactions.list(), accounts).map((position) => ({
        ...position,
        ticker: tickers.get(position.instrumentId),
        account: accounts.find((account) => account.id === position.accountId)?.name,
      }));
    },
  }),
};
