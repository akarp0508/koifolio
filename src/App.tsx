import { NavItem } from "koi-ui";
import { useEffect, useState } from "react";
import { KoiShell } from "./data";
import { Accounts } from "./pages/Accounts";

const pages = { accounts: { label: "Accounts", Page: Accounts } };
type PageId = keyof typeof pages;

const pageFromHash = (): PageId => (location.hash.slice(1) in pages ? (location.hash.slice(1) as PageId) : "accounts");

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
      <Page />
    </KoiShell>
  );
}
