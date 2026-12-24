import { t } from "../i18n";
import { Field, Input, Select, Stack } from "koi-ui";
import { useEffect, useState } from "react";
import { useSingle } from "../data";

/** Koifolio's own settings, shown as its tab in the settings popup. */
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
      <Field label={t("Base currency (totals are shown in it)")}>
        <Input value={currency} onChange={(event) => setCurrency(event.target.value)} onBlur={save} maxLength={3} />
      </Field>
      <Field label={t("Exchange rate for the cost of a trade")} hint={t("The last rate published before the trade (the Polish tax rule), or the rate of the trade date.")}>
        <Select value={settings.costFxRule} onChange={(event) => void update({ costFxRule: event.target.value as typeof settings.costFxRule })}>
          <option value="previous_publication">{t("Last published before the trade")}</option>
          <option value="transaction_date">{t("Rate of the trade date")}</option>
        </Select>
      </Field>
      <Field label={t("Language")}>
        <Select value={settings.language} onChange={(event) => void update({ language: event.target.value })}>
          <option value="en">English</option>
          <option value="pl">Polski</option>
        </Select>
      </Field>
    </Stack>
  );
}
