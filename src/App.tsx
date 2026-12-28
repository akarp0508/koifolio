import { NavItem } from "koi-ui";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { FxRates } from "./fx/FxRates";
import { Settings } from "./pages/Settings";
import { HistoryUpdates } from "./prices/HistoryUpdates";
import { PriceUpdates } from "./prices/PriceUpdates";
import { KoiShell, useLanguage } from "./data";
import { setLanguage, t } from "./i18n";
import { Accounts } from "./pages/Accounts";
import { Portfolio } from "./pages/Portfolio";
import { Bonds } from "./pages/Bonds";
import { Rules } from "./pages/Rules";
import { Tax } from "./pages/Tax";
import { Transactions } from "./pages/Transactions";
import { Company } from "./pages/Company";
import { Instruments } from "./pages/Instruments";
import { Events } from "./pages/Events";

const pages = {
  portfolio: { label: "Portfolio", Page: Portfolio },
  transactions: { label: "Transactions", Page: Transactions },
  instruments: { label: "Instruments", Page: Instruments },
  events: { label: "Events", Page: Events },
  tax: { label: "Tax", Page: Tax },
  bonds: { label: "Bonds", Page: Bonds },
  rules: { label: "Rules", Page: Rules },
  accounts: { label: "Accounts", Page: Accounts },
};
type PageId = keyof typeof pages;

const companyId = () => (location.hash.startsWith("#company/") ? location.hash.slice("#company/".length) : null);
const pageFromHash = (): PageId => {
  const hash = location.hash.slice(1);
  if (companyId()) return "instruments"; // a company page belongs under Instruments in the menu
  return hash in pages ? (hash as PageId) : "portfolio";
};

export function App() {
  const [page, setPage] = useState(pageFromHash);
  const [company, setCompany] = useState(companyId);
  useEffect(() => {
    const update = () => { setPage(pageFromHash()); setCompany(companyId()); };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const { Page } = pages[page];

  // On a phone the menu is a drawer: eight entries are too many for a bottom bar.
  return (
    <KoiShell nav={<Nav page={page} />} settings={<Settings />} phoneNav="drawer">
      <Language>
        <FxRates>
          <PriceUpdates>
            <HistoryUpdates>
              {company ? <Company id={company} /> : <Page />}
            </HistoryUpdates>
          </PriceUpdates>
        </FxRates>
      </Language>
    </KoiShell>
  );
}

/** Tells `t` the language from koi-core's settings; the screens below read it while they render. */
function Language({ children }: { children: ReactNode }) {
  const language = useLanguage();
  setLanguage(language);
  return <Fragment key={language}>{children}</Fragment>; // remounts the screens when the language changes
}

// The menu is drawn by the shell, outside <Language>, so it tells `t` the language itself.
function Nav({ page }: { page: PageId }) {
  setLanguage(useLanguage());
  return <>{(Object.keys(pages) as PageId[]).map((id) => <NavItem key={id} href={`#${id}`} active={id === page}>{t(pages[id].label)}</NavItem>)}</>;
}
