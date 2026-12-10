import { IntlMessageFormat } from "intl-messageformat";
import { describe, expect, it } from "vitest";
import { describeAction } from "../../src/data/script_i18n";
import en from "../../src/translations/en.json";
import type { HomeAssistant, HomeAssistantFormatters } from "../../src/types";

type TranslationNode = string | { [key: string]: TranslationNode };

const localize = (key: string, values?: Record<string, unknown>) => {
  const message = key
    .split(".")
    .reduce<TranslationNode | undefined>(
      (translations, part) =>
        typeof translations === "object" ? translations[part] : undefined,
      en as TranslationNode
    );
  return typeof message === "string"
    ? (new IntlMessageFormat(message, "en").format(values) as string)
    : "";
};

const hass = { localize } as unknown as HomeAssistant;

const formatters = {} as HomeAssistantFormatters;

// The message pads the reason with spaces
const describeStop = (stop: string) =>
  describeAction(
    { stop },
    [],
    hass.localize,
    hass.locale,
    hass.config,
    hass.states,
    hass.entities,
    hass.services,
    formatters
  ).trim();

describe("stop action description", () => {
  it("gives the reason", () => {
    expect(describeStop("Nobody is home")).toContain("because: Nobody is home");
  });

  // A stop action added in the editor starts with an empty reason
  it("leaves out an empty reason", () => {
    expect(describeStop("")).toBe("Stop");
  });
});
