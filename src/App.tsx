import { NavItem } from "koi-ui";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { FxRates } from "./fx/FxRates";
import { Settings } from "./pages/Settings";
import { HistoryUpdates } from "./prices/HistoryUpdates";
import { PriceUpdates } from "./prices/PriceUpdates";
import { KoiShell, useSingle } from "./data";
import { setLanguage, t } from "./i18n";
import { Accounts } from "./pages/Accounts";
import { Portfolio } from "./pages/Portfolio";
import { Bonds } from "./pages/Bonds";
import { Rules } from "./pages/Rules";
import { Tax } from "./pages/Tax";
import { Transactions } from "./pages/Transactions";
import { Company } from "./pages/Company";
import { Instruments } from "./pages/Instruments";

const pages = {
  portfolio: { label: "Portfolio", Page: Portfolio },
  transactions: { label: "Transactions", Page: Transactions },
  instruments: { label: "Instruments", Page: Instruments },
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

  // On a phone the menu is a drawer: seven entries are too many for a bottom bar.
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

/** Tells `t` the language setting; the screens below read it while they render. */
function Language({ children }: { children: ReactNode }) {
  const { value: settings } = useSingle("settings");
  setLanguage(settings.language);
  return <Fragment key={settings.language}>{children}</Fragment>; // remounts the screens when the language changes
}

function Nav({ page }: { page: PageId }) {
  const { value: settings } = useSingle("settings");
  setLanguage(settings.language);
  return <>{(Object.keys(pages) as PageId[]).map((id) => <NavItem key={id} href={`#${id}`} active={id === page}>{t(pages[id].label)}</NavItem>)}</>;
}
