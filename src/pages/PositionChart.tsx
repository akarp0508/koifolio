import { LineChart, Modal } from "koi-ui";
import { valueHistory, type Tx } from "../calc/positions";
import { useSeries } from "../data";

/** The value of one holding over time, from the stored daily closes. */
export function PositionChart({ title, instrumentId, transactions, onClose }: { title: string; instrumentId: string; transactions: Tx[]; onClose: () => void }) {
  const { points, loading } = useSeries("history", instrumentId);
  const values = valueHistory(transactions.filter((tx) => tx.instrumentId === instrumentId), points);
  const first = values[0]?.value ?? 0;
  const last = values[values.length - 1]?.value ?? 0;

  return (
    <Modal open title={title} onClose={onClose}>
      {loading ? "Loading…" : (
        <LineChart
          label={`Value of ${title} over time`}
          tone={last >= first ? "gain" : "loss"}
          points={values.map((value) => ({ x: value.date, y: value.value }))}
          format={(value) => value.toFixed(0)}
        />
      )}
    </Modal>
  );
}
