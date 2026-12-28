import { expect, test } from "vitest";
import { historyStart } from "./HistoryUpdates";

test("history goes five years and a week back, or to an older first trade", () => {
  expect(historyStart(undefined, "2026-12-28")).toBe("2021-12-21");
  expect(historyStart("2024-03-01", "2026-12-28")).toBe("2021-12-21");
  expect(historyStart("2019-06-10", "2026-12-28")).toBe("2019-06-10");
  expect(historyStart(undefined, "2028-02-29")).toBe("2023-02-22"); // 29 February rolls to 1 March, then a week back
});
