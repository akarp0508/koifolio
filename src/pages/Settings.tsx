import { Field, Heading, Input, Stack } from "koi-ui";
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
    </Stack>
  );
}
