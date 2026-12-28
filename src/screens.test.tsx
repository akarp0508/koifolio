// @vitest-environment jsdom
// Renders every screen with a made-up portfolio and fake answers from the price and rate servers,
// to check the screens show the numbers the calculations give. No real data, no network.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { testApp, type TestApp } from "koi-core/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collections } from "./data";

const USD_PLN = 4; // the fake NBP rate, the same every weekday

const HEADERS: Record<string, { symbol: string; ticker: string; price: number; isin: string; currency: string; close: number }> = {
  KOIA: { symbol: "KOIA", ticker: "KOIA", price: 120, isin: "PLKOIA000001", currency: "PLN", close: 110 },
  KOIB: { symbol: "KOIB", ticker: "KOIB", price: 50, isin: "", currency: "USD", close: 45 },
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const weekdays = (from: string, to: string) => {
  const days: string[] = [];
  for (let time = Date.parse(from); time <= Date.parse(to); time += 86400000) {
    const day = new Date(time).getUTCDay();
    if (day !== 0 && day !== 6) days.push(new Date(time).toISOString().slice(0, 10));
  }
  return days;
};

/** Stands in for NBP and bankier, answering only what the app asks. */
async function fakeFetch(input: string | URL | Request): Promise<Response> {
  const url = new URL(String(input));
  if (url.hostname === "api.nbp.pl") {
    const [code, from, to] = url.pathname.split("/").slice(5); // /api/exchangerates/rates/a/<code>/<from>/<to>/
    const days = weekdays(from, to);
    return days.length ? json({ code, rates: days.map((effectiveDate) => ({ effectiveDate, mid: USD_PLN })) }) : json({}, 404);
  }
  const query = url.searchParams;
  if (url.pathname.endsWith("/instrument-search/")) {
    const header = HEADERS[query.get("query") ?? ""];
    return json({ companies: header ? [{ symbol: header.symbol }] : [] });
  }
  if (url.pathname.endsWith("/instrument-header/")) return json((query.get("symbol") ?? "").split(",").flatMap((symbol) => HEADERS[symbol] ?? []));
  if (url.pathname.endsWith("/investor-chart/")) return json({ data: [{ currency: HEADERS[query.get("symbols") ?? ""]?.currency }] });
  if (url.pathname.includes("-chart/")) {
    const header = HEADERS[query.get("symbols") ?? ""];
    // Like the real source, its history starts at some point (here 2015), however early the app asks.
    const asked = new Date(Number(query.get("date_from"))).toISOString().slice(0, 10);
    const from = asked < "2015-01-01" ? "2015-01-01" : asked;
    const to = new Date(Number(query.get("date_to"))).toISOString().slice(0, 10);
    return json({ main: weekdays(from, to).map((date) => [Date.parse(`${date}T15:00:00Z`), header.close, header.close, header.close, header.close]) });
  }
  return json({}, 404);
}

vi.mock("./data", async (original) => ({ ...(await original<typeof import("./data")>()), fetch: (input: string) => fakeFetch(input) }));

const { app } = await import("./data");
const { FxRates } = await import("./fx/FxRates");
const { PriceUpdates } = await import("./prices/PriceUpdates");
const { HistoryUpdates } = await import("./prices/HistoryUpdates");
const { setLanguage } = await import("./i18n");
const pages = {
  Portfolio: (await import("./pages/Portfolio")).Portfolio,
  Transactions: (await import("./pages/Transactions")).Transactions,
  Instruments: (await import("./pages/Instruments")).Instruments,
  Accounts: (await import("./pages/Accounts")).Accounts,
  Tax: (await import("./pages/Tax")).Tax,
  Bonds: (await import("./pages/Bonds")).Bonds,
  Rules: (await import("./pages/Rules")).Rules,
  Events: (await import("./pages/Events")).Events,
  Settings: (await import("./pages/Settings")).Settings,
};
const { Company } = await import("./pages/Company");

let data: TestApp<typeof collections>;
const ids: Record<string, string> = {};

/** A made-up portfolio: a PLN account with a Polish stock and a bond, a USD account with a foreign stock. */
async function seed() {
  data = await testApp(app);
  const accounts = data.records("accounts");
  const instruments = data.records("instruments");
  const transactions = data.records("transactions");
  ids.main = await accounts.create({ name: "Main", currency: "PLN", costMethod: "average", taxRate: 19 });
  ids.us = await accounts.create({ name: "US", currency: "USD", costMethod: "fifo", taxRate: 19 });
  ids.koia = await instruments.create({ ticker: "KOIA", name: "Koi A", sector: "Banks", risk: "low", tags: "dividend" });
  ids.koib = await instruments.create({ ticker: "KOIB", name: "Koi B", sector: "Tech", risk: "high", tags: "" });
  for (const tx of [
    { type: "deposit", date: "2023-01-02", accountId: ids.main, amount: 10000 },
    { type: "buy", date: "2023-01-10", accountId: ids.main, instrumentId: ids.koia, quantity: 50, unitPrice: 100, fee: 5 },
    { type: "dividend", date: "2023-06-01", accountId: ids.main, instrumentId: ids.koia, amount: 200, taxWithheld: 38 },
    { type: "sell", date: "2024-02-01", accountId: ids.main, instrumentId: ids.koia, quantity: 10, unitPrice: 110, fee: 2 },
    { type: "deposit", date: "2023-03-01", accountId: ids.us, amount: 2000 },
    { type: "buy", date: "2023-03-02", accountId: ids.us, instrumentId: ids.koib, quantity: 20, unitPrice: 40, fee: 1 },
  ] as const) await transactions.create(tx);
  await data.records("bonds").create({ series: "EDO", accountId: ids.main, quantity: 10, purchaseDate: "2024-01-15", rates: "6.8,5", affectsBalance: true });
  await data.records("rules").create({ kind: "max_per_company", percent: 20, accountId: "" });
}

function Providers({ children }: { children: ReactNode }) {
  const Wrapper = data.Wrapper;
  return <Wrapper><FxRates><PriceUpdates><HistoryUpdates>{children}</HistoryUpdates></PriceUpdates></FxRates></Wrapper>;
}

/** Renders a screen and waits until prices, rates and history have arrived from the fake servers. */
async function show(ui: ReactNode) {
  render(<Providers>{ui}</Providers>);
  for (let round = 0; round < 20; round++) await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  return document.body.textContent ?? "";
}

/** Picks an option in the select under a field label. */
function choose(label: string, option: string) {
  const select = screen.getByLabelText(label) as HTMLSelectElement;
  const value = [...select.options].find((candidate) => candidate.text === option)?.value;
  act(() => { fireEvent.change(select, { target: { value } }); });
}

// A fixed day, so the bond's accrued interest (and so the totals) stays the same. Only the clock is faked: timers stay real.
beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-24T12:00:00Z")); setLanguage("en"); await seed(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

// Hand-worked numbers. KOIA: 50 bought at 100 (fee 5), 10 sold at 110 (fee 2), 40 left costing 4,004, worth 40 × 120 = 4,800.
// KOIB: 20 at 40 USD (fee 1) = 801 USD = 3,204 PLN, worth 1,000 USD = 4,000 PLN. EDO bond: 10 × 100 grown to 1,174.10.
// Cash: Main 10,000 - 5,005 + 162 + 1,098 - 1,000 (the bond) = 5,255; US 2,000 - 801 = 1,199 USD = 4,796 PLN.
describe("screens with a made-up portfolio", () => {
  it("Portfolio shows the totals, the rule and every holding", async () => {
    const text = await show(<pages.Portfolio />);
    expect(text).toContain("Value (PLN)20,025.10"); // invested 9,974.10 plus cash
    expect(text).toContain("Unrealized gain+1,766.10");
    expect(text).toContain("Realized+97.00"); // 1,098 - 1,001
    expect(text).toContain("Est. tax 2026"); // nothing sold or paid in 2026
    expect(text).toContain("Dividends (net)+162.00");
    expect(text).toContain("Cash10,051.00");
    expect(text).toContain("Bonds1,174.10interest +174.10");
    expect(text).toContain("KOIA is 24.0% of all accounts (limit 20%)");
    expect(text).toContain("1,000.00 USD"); // KOIB's value, in its own currency
    expect(text).toContain("1,174.10"); // the bond
    expect(text).not.toContain("no exchange rate yet");
    expect(document.querySelector(".koi-chart-reference")).not.toBeNull(); // the "what you paid in" line
    expect(document.querySelectorAll(".koi-resizable")).toHaveLength(3);
    expect(document.querySelectorAll("td .koi-chip-gain").length).toBeGreaterThan(0); // KOIA's low risk and its gain %
    expect(document.querySelectorAll("td .koi-meter")).toHaveLength(2); // a weight bar per holding
    expect(document.querySelectorAll(".koi-list li")).toHaveLength(3); // the phone lists: two holdings and the bond
    expect(text).toContain("+174.10 PLN"); // the bond's interest, coloured, in its account's currency
    expect(document.querySelector('.koi-list [aria-label="Risk: low"]')).not.toBeNull(); // KOIA's signal bars
    expect(text).toContain("Rule broken: KOIA is 24.0%"); // in the attention list
    expect(text).not.toContain("undefined");
  });

  it("the holdings sort by today's price", async () => {
    await show(<pages.Portfolio />);
    const holdings = () => [...document.querySelectorAll("tbody")[0].querySelectorAll("tr")].map((row) => row.cells[0].textContent?.trim());
    const header = [...document.querySelectorAll("th")].find((cell) => cell.textContent?.startsWith("Price"))!;
    act(() => { fireEvent.click(header.querySelector("button") ?? header); });
    expect(holdings()).toEqual(["KOIB", "KOIA"]); // 50 USD, then 120 PLN (each in its account's currency)
    act(() => { fireEvent.click(header.querySelector("button") ?? header); });
    expect(holdings()).toEqual(["KOIA", "KOIB"]);
  });

  it("Portfolio filters by account and by tag", async () => {
    await show(<pages.Portfolio />);
    choose("Account", "US");
    expect(document.body.textContent).toContain("Value (PLN)8,796.00"); // 4,000 held plus 4,796 cash
    expect(document.body.textContent).toContain("Cash4,796.00");
    choose("Account", "All");
    choose("Tag", "dividend");
    expect(document.body.textContent).toContain("Value (PLN)4,800.00");
    expect(document.body.textContent).not.toContain("Cash"); // cash has no tag
  });

  it("Company shows the holding, its weight, its only account and its trades", async () => {
    const text = await show(<Company id={ids.koia} />);
    expect(text).toContain("Value (PLN)4,800.0040 held");
    expect(text).toContain("Unrealized gain+796.0019.9%");
    expect(text).toContain("Avg cost100.00 PLN"); // bought at 100, part sold: the rest still cost 100 each
    expect(text).toContain("+1,098.00 PLN"); // the sale, in the Transactions look
    expect(document.querySelectorAll(".koi-candle-up, .koi-candle-down").length).toBeGreaterThan(1);
    expect(text).toContain("Weight in invested80.3%"); // held in Main only, so its share of Main: 4,800 of 5,974.10
    expect(text).not.toContain("undefined");
    // Held in one account only: its tab is the only one, so the plan (one account's) shows right away.
    expect(within(screen.getByRole("tablist", { name: "Account" })).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Main"]);
    expect(text).toContain("No plan yet.");

  });

  it("Company's price chart shows every range, All included", async () => {
    await show(<Company id={ids.koia} />);
    const ranges = within(screen.getByRole("tablist", { name: "Range" }));
    expect(ranges.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["1M", "3M", "1Y", "3Y", "5Y", "All"]);
    const firstDay = () => document.querySelector(".koi-chart-range span")?.textContent;
    act(() => { fireEvent.click(ranges.getByRole("tab", { name: "5Y" })); });
    expect(firstDay()).toBe("2021-12-20"); // five years back, from the five years and a week every instrument keeps
    // The price never moves in the fake source; the 5-year return has a starting price thanks to the extra week.
    const returns = [...screen.getByLabelText("Price change").children].map((item) => item.textContent);
    expect(returns).toEqual(["3M+0.0%", "6M+0.0%", "1Y+0.0%", "3Y+0.0%", "5Y+0.0%"]);
    act(() => { fireEvent.click(ranges.getByRole("tab", { name: "All" })); });
    for (let round = 0; round < 10; round++) await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(firstDay()).toBe("2015-01-01"); // "All" fetched the rest, as far back as the source goes
  });

  it("Events lists upcoming events soonest first, then past ones, and opens one with its note", async () => {
    const events = data.records("events");
    await events.create({ date: "2027-02-03", title: "Rate decision", instrumentId: "", importance: "normal", note: "" });
    await events.create({ date: "2027-01-15", title: "Results", instrumentId: ids.koia, importance: "important", note: "Watch the margin" });
    await events.create({ date: "2026-12-10", title: "Dividend", instrumentId: ids.koia, importance: "very_important", note: "" });
    await events.create({ date: "2026-12-20", endDate: "2026-12-28", title: "Subscription", instrumentId: "", importance: "normal", note: "" }); // started, not over
    // Only real days, and an end that isn't before the start, also for agents.
    await expect(events.create({ date: "2027-02-30", title: "No such day", instrumentId: "", importance: "normal", note: "" })).rejects.toThrow();
    await expect(events.create({ date: "2027-03-02", endDate: "2027-03-01", title: "Backwards", instrumentId: "", importance: "normal", note: "" })).rejects.toThrow();
    await show(<pages.Events />);
    const sections = [...document.querySelectorAll("tbody")].map((body) => [...body.querySelectorAll("tr")].map((row) => row.textContent));
    expect(sections).toEqual([["20/12/2026 – 28/12/2026Subscription", "15/01/2027KOIA! Results", "03/02/2027Rate decision"], ["10/12/2026KOIA!!! Dividend"]]); // dates in the language's form
    expect(document.body.textContent).not.toContain("Watch the margin"); // the note shows only when the event is opened
    act(() => { fireEvent.click(screen.getAllByText("Results")[0]); });
    expect((screen.getByLabelText("Note") as HTMLTextAreaElement).value).toBe("Watch the margin");
  });

  it("Company lists its own events, upcoming first, and adds one for itself", async () => {
    const events = data.records("events");
    await events.create({ date: "2026-12-10", title: "Dividend", instrumentId: ids.koia, importance: "normal", note: "" });
    await events.create({ date: "2027-01-15", title: "Results", instrumentId: ids.koia, importance: "normal", note: "" });
    await events.create({ date: "2027-01-10", title: "Rate decision", instrumentId: "", importance: "normal", note: "" }); // general: not on the page
    await show(<Company id={ids.koia} />);
    const card = screen.getByRole("heading", { name: "Events" }).closest(".koi-card")!;
    expect([...card.querySelectorAll("tbody tr")].map((row) => row.textContent)).toEqual(["15/01/2027Results", "10/12/2026Dividend"]);
    act(() => { fireEvent.click(within(card as HTMLElement).getByRole("button", { name: "Add event" })); });
    expect((screen.getByLabelText("Instrument") as HTMLSelectElement).value).toBe(ids.koia); // filled in
  });

  it("Company shows the note as Markdown and edits it as plain text in a modal", async () => {
    await data.documents("notes").create({ id: ids.koia, title: "KOIA", body: "## Plan\n\n- buy below **90**" });
    await show(<Company id={ids.koia} />);
    expect(document.querySelector(".koi-markdown h2")?.textContent).toBe("Plan");
    expect(document.querySelector(".koi-markdown strong")?.textContent).toBe("90");
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "Edit" }).at(-1)!); }); // the note's Edit, after the company's
    const box = screen.getByLabelText("Note (Markdown)") as HTMLTextAreaElement;
    expect(box.value).toBe("## Plan\n\n- buy below **90**");
    act(() => { fireEvent.change(box, { target: { value: "Sold **all**." } }); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save" })); });
    for (let round = 0; round < 5; round++) await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(document.querySelector(".koi-markdown")?.textContent).toBe("Sold all.");
  });

  it("the transaction form shows the chosen type's fields, with the types in the app's words", async () => {
    await show(<pages.Transactions />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Add transaction" })); });
    const form = within(screen.getByRole("dialog")); // the page's filters have labels like "Type" too
    const pick = (type: string) => {
      const select = form.getByLabelText("Type") as HTMLSelectElement;
      act(() => { fireEvent.change(select, { target: { value: [...select.options].find((option) => option.text === type)?.value } }); });
    };
    expect(form.getByLabelText("Quantity")).not.toBeNull(); // a buy by default
    expect(form.queryByLabelText("Amount")).toBeNull();
    pick("deposit");
    expect(form.queryByLabelText("Quantity")).toBeNull();
    expect(form.queryByLabelText("Instrument")).toBeNull();
    expect(form.getByLabelText("Amount")).not.toBeNull();
    pick("dividend");
    expect(form.getByLabelText("Gross dividend")).not.toBeNull();
    expect(form.getByLabelText("Tax withheld")).not.toBeNull();
  });

  it("Tax gives 19% of the year's realized gain", async () => {
    await show(<pages.Tax />);
    choose("Year", "2024");
    expect(document.body.textContent).toContain("Tax on sales (PLN)18.43"); // 19% of 1,098 - 1,001 = 97
  });

  it("Transactions shows the cash each one moved, and filters", async () => {
    const text = await show(<pages.Transactions />);
    expect(text).not.toContain("undefined");
    expect(text).toContain("-5,005.00 PLN"); // buy KOIA 50 at 100, fee 5
    expect(text).toContain("+162.00 PLN"); // dividend 200 less 38 tax
    expect(text).toContain("-801.00 USD"); // the US account's buy, in its own currency
    expect(document.querySelector('td a[href^="#company/"]')).not.toBeNull(); // the ticker opens the company
    choose("Type", "dividend");
    expect(document.querySelectorAll("tbody tr")).toHaveLength(1);
  });

  it("Instruments shows each one's price and what's held, and filters", async () => {
    const text = await show(<pages.Instruments />);
    expect(text).toContain("50.00 USD"); // KOIB's price, in the currency the price fetch found
    expect(document.querySelector('[aria-label="Risk: high"]')).not.toBeNull(); // KOIB's signal bars
    expect(document.querySelector("td .koi-chip")?.textContent).toBe("dividend"); // KOIA's tag as a chip
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "koi b" } });
    expect(document.querySelectorAll("tbody tr")).toHaveLength(1);
  });

  it("the other screens list the made-up data", async () => {
    cleanup();
    expect(await show(<pages.Rules />)).toContain("fail");
    cleanup();
    expect(await show(<pages.Bonds />)).toContain("EDOMain1015/01/2024");
    for (const Page of [pages.Accounts, pages.Settings]) { // Settings: the app's tab in the settings popup
      cleanup();
      expect((await show(<Page />)).length).toBeGreaterThan(0);
    }
  });

  it("Polish shows translated screens", async () => {
    setLanguage("pl");
    const text = await show(<pages.Portfolio />);
    expect(text).toContain("Portfel");
    expect(text).toContain("Wartość (PLN)20\u00a0025,10"); // Polish groups thousands with a non-breaking space
    expect(text).toContain("21,5% · waluta");
  });
});
