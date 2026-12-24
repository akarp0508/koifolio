import { Button, Chip, Heading, Table } from "koi-ui";
import { useState } from "react";
import { RecordModal, useCollection } from "../data";
import { useRuleResults } from "../portfolio/useRuleResults";

type Editing = { id: string } | "new" | null;
const kindLabel = { max_per_company: "Maximum per company", min_low_risk: "Minimum in low risk" };

export function Rules() {
  const { records: rules } = useCollection("rules");
  const { records: accounts } = useCollection("accounts");
  const results = useRuleResults();
  const [editing, setEditing] = useState<Editing>(null);
  const edited = rules.find((rule) => editing !== "new" && rule.id === editing?.id);

  return (
    <>
      <Heading level={1} actions={<Button variant="primary" onClick={() => setEditing("new")}>Add rule</Button>}>Rules</Heading>
      <Table
        rows={results}
        rowKey={(result) => result.rule.id}
        onRowClick={(result) => setEditing({ id: result.rule.id })}
        columns={[
          { key: "ok", label: "Status", render: (result) => <Chip tone={result.ok ? "gain" : "loss"}>{result.ok ? "pass" : "fail"}</Chip> },
          { key: "rule", label: "Rule", render: (result) => `${kindLabel[result.rule.kind]} ${result.rule.percent}%` },
          { key: "message", label: "Detail" },
        ]}
      />
      {editing && (
        <RecordModal
          collection="rules"
          title={edited ? "Edit rule" : "New rule"}
          record={edited}
          initial={{ kind: "max_per_company" }}
          fields={{
            kind: { label: "Rule", options: [{ value: "max_per_company", label: kindLabel.max_per_company }, { value: "min_low_risk", label: kindLabel.min_low_risk }] },
            percent: { label: "Percent of value plus cash" },
            accountId: { label: "Account", options: [{ value: "", label: "All accounts together" }, ...accounts.map((account) => ({ value: account.id, label: account.name }))] },
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
