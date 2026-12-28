import { expect, test } from "vitest";
import { historyStart } from "./HistoryUpdates";

test("history goes five years back, or to an older first trade", () => {
  expect(historyStart(undefined, "2026-12-28")).toBe("2021-12-28");
  expect(historyStart("2024-03-01", "2026-12-28")).toBe("2021-12-28");
  expect(historyStart("2019-06-10", "2026-12-28")).toBe("2019-06-10");
  expect(historyStart(undefined, "2028-02-29")).toBe("2023-03-01");
});
