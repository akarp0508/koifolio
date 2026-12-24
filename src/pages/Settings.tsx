import { Field, Heading, Input, Select, Stack } from "koi-ui";
import { useEffect, useState } from "react";
import { useSingle } from "../data";

export function Settings() {
  const { value: settings, update } = useSingle("settings");
  const [currency, setCurrency] = useState(settings.baseCurrency);
  useEffect(() => setCurrency(settings.baseCurrency), [settings.baseCurrency]);

  const save = () => {
    const code = currency.trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(code) && code !== settings.baseCurrency) void update({ baseCurrency: code });
    else setCurrency(settings.baseCurrency);
  };

  return (
    <Stack gap={4}>
      <Heading level={1}>Settings</Heading>
      <Field label="Base currency (totals are shown in it)">
        <Input value={currency} onChange={(event) => setCurrency(event.target.value)} onBlur={save} maxLength={3} />
      </Field>
      <Field label="Exchange rate for the cost of a trade" hint="The last rate published before the trade (the Polish tax rule), or the rate of the trade date.">
        <Select value={settings.costFxRule} onChange={(event) => void update({ costFxRule: event.target.value as typeof settings.costFxRule })}>
          <option value="previous_publication">Last published before the trade</option>
          <option value="transaction_date">Rate of the trade date</option>
        </Select>
      </Field>
    </Stack>
  );
}
