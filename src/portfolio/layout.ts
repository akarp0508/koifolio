import { useState } from "react";

// A page's layout is kept per device, like the window size: another screen may want another one.
// `split` is the first block's share of a two-block row; `heights` are row heights in pixels (absent = the default).
type Layout = { split?: number; heights: Record<string, number | undefined> };

/** The sizes the user dragged a page's resizable rows to, kept in this device's local storage under `key`. */
export function useLayout(key: string) {
  const [layout, setLayout] = useState<Layout>(() => {
    try { return { heights: {}, ...JSON.parse(localStorage.getItem(key) ?? "{}") }; } catch { return { heights: {} }; }
  });
  const change = (update: (current: Layout) => Layout) => setLayout((current) => {
    const next = update(current);
    localStorage.setItem(key, JSON.stringify(next));
    return next;
  });
  return {
    layout,
    setSplit: (split: number | undefined) => change((current) => ({ ...current, split })),
    setHeight: (row: string) => (height: number | undefined) => change((current) => ({ ...current, heights: { ...current.heights, [row]: height } })),
  };
}
