import { NavItem } from "koi-ui";
import { useEffect, useState } from "react";
import { HistoryUpdates } from "./prices/HistoryUpdates";
import { PriceUpdates } from "./prices/PriceUpdates";
import { KoiShell } from "./data";
import { Accounts } from "./pages/Accounts";
import { Portfolio } from "./pages/Portfolio";
import { Transactions } from "./pages/Transactions";
import { Instruments } from "./pages/Instruments";

const pages = {
  portfolio: { label: "Portfolio", Page: Portfolio },
  transactions: { label: "Transactions", Page: Transactions },
  instruments: { label: "Instruments", Page: Instruments },
  accounts: { label: "Accounts", Page: Accounts },
};
type PageId = keyof typeof pages;

const pageFromHash = (): PageId => (location.hash.slice(1) in pages ? (location.hash.slice(1) as PageId) : "portfolio");

export function App() {
  const [page, setPage] = useState(pageFromHash);
  useEffect(() => {
    const update = () => setPage(pageFromHash());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const { Page } = pages[page];

  return (
    <KoiShell
      nav={(Object.keys(pages) as PageId[]).map((id) => (
        <NavItem key={id} href={`#${id}`} active={id === page}>{pages[id].label}</NavItem>
      ))}
    >
      <PriceUpdates>
        <HistoryUpdates />
        <Page />
      </PriceUpdates>
    </KoiShell>
  );
}
