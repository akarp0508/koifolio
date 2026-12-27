import { t } from "../i18n";
import { RecordModal, useCollection } from "../data";

/** Adds or edits the plan for one holding: an instrument in one account. */
export function PlanModal({ accountId, instrumentId, onClose }: { accountId: string; instrumentId: string; onClose: () => void }) {
  const { records: plans } = useCollection("plans");
  const { records: accounts } = useCollection("accounts");
  const { records: instruments } = useCollection("instruments");
  const ticker = instruments.find((instrument) => instrument.id === instrumentId)?.ticker ?? "?";
  const account = accounts.find((candidate) => candidate.id === accountId)?.name ?? "?";
  return (
    <RecordModal
      collection="plans"
      title={`${t("Plan")}: ${ticker} · ${account}`}
      record={plans.find((plan) => plan.accountId === accountId && plan.instrumentId === instrumentId)}
      initial={{ accountId, instrumentId }}
      fields={{
        accountId: { hidden: true },
        instrumentId: { hidden: true },
        plan: { long: true },
        risk: { label: t("Risk here (overrides the company's)"), options: [{ value: "", label: t("Company's risk") }, { value: "low", label: t("low") }, { value: "medium", label: t("medium") }, { value: "high", label: t("high") }] },
        targetPrice: { label: t("Target price") },
        stopPrice: { label: t("Stop price") },
        tags: { label: t("Tags (comma-separated)") },
      }}
      onClose={onClose}
    />
  );
}
