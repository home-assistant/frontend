import type { TemplateResult } from "lit";
import { html } from "lit";
import { until } from "lit/directives/until";
import type { ConfigEntry } from "../../../data/config_entries";
import type { HomeAssistant } from "../../../types";

export const renderConfigEntryError = (
  hass: Pick<HomeAssistant, "localize" | "loadBackendTranslation">,
  entry: ConfigEntry
): TemplateResult => {
  if (entry.reason) {
    if (entry.error_reason_translation_key) {
      // The error may be translated by another integration, e.g. one raised by
      // a shared helper and owned by the homeassistant integration.
      const translationDomain =
        entry.error_reason_translation_domain || entry.domain;
      const lokalisePromExc = hass
        .loadBackendTranslation("exceptions", translationDomain)
        .then(
          (localize) =>
            localize(
              `component.${translationDomain}.exceptions.${entry.error_reason_translation_key}.message`,
              entry.error_reason_translation_placeholders ?? undefined
            ) || entry.reason
        );
      return html`${until(lokalisePromExc)}`;
    }
    const lokalisePromError = hass
      .loadBackendTranslation("config", entry.domain)
      .then(
        (localize) =>
          localize(`component.${entry.domain}.config.error.${entry.reason}`) ||
          entry.reason
      );
    return html`${until(lokalisePromError, entry.reason)}`;
  }
  return html`
    <br />
    <a href=${`/config/logs?search=${encodeURIComponent(entry.domain)}`}>
      ${hass.localize(
        "ui.panel.config.integrations.config_entry.check_the_logs"
      )}
    </a>
  `;
};
