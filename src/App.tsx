import { NavItem } from "koi-ui";
import { useEffect, useState } from "react";
import { FxRates } from "./fx/FxRates";
import { Settings } from "./pages/Settings";
import { HistoryUpdates } from "./prices/HistoryUpdates";
import { PriceUpdates } from "./prices/PriceUpdates";
import { KoiShell } from "./data";
import { Accounts } from "./pages/Accounts";
import { Portfolio } from "./pages/Portfolio";
import { Bonds } from "./pages/Bonds";
import { Rules } from "./pages/Rules";
import { Tax } from "./pages/Tax";
import { Transactions } from "./pages/Transactions";
import { Instruments } from "./pages/Instruments";

const pages = {
  portfolio: { label: "Portfolio", Page: Portfolio },
  transactions: { label: "Transactions", Page: Transactions },
  instruments: { label: "Instruments", Page: Instruments },
  tax: { label: "Tax", Page: Tax },
  bonds: { label: "Bonds", Page: Bonds },
  rules: { label: "Rules", Page: Rules },
  accounts: { label: "Accounts", Page: Accounts },
  settings: { label: "Settings", Page: Settings },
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
      <FxRates>
        <PriceUpdates>
          <HistoryUpdates>
            <Page />
          </HistoryUpdates>
        </PriceUpdates>
      </FxRates>
    </KoiShell>
  );
}
