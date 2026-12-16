import { describe, expect, it } from "vitest";
import { computeLocalize } from "../../../src/common/translations/localize";
import en from "../../../src/translations/en.json";

const localizeWith = (strings: Record<string, string>, language = "en") =>
  computeLocalize<string>(document.createElement("div"), language, {
    [language]: strings,
  });

describe("computeLocalize", () => {
  it("fills product names without the caller passing them", async () => {
    const localize = await localizeWith({
      key: "Nothing in the {marketplace} yet",
    });
    expect(localize("key")).toBe("Nothing in the Marketplace yet");
  });

  it("keeps the names next to the caller's values", async () => {
    const localize = await localizeWith({
      key: "{name} came from the {marketplace}",
    });
    expect(localize("key", { name: "Card" })).toBe(
      "Card came from the Marketplace"
    );
  });

  it("uses the actual count in integration health plural templates for non-English plural rules", async () => {
    const { logs, repairs } =
      en.ui.panel.config.integrations.config_entry.health;

    // French selects "one" for 0; Russian selects "one" for 21.
    const frLocalize = await localizeWith({ logs, repairs }, "fr");
    expect(
      frLocalize("logs", { errors: 0, warnings: 0, integration: "Hue" })
    ).toBe("0 error and 0 warning from Hue in the recent log");

    const ruLocalize = await localizeWith({ logs, repairs }, "ru");
    expect(
      ruLocalize("logs", { errors: 21, warnings: 1, integration: "Hue" })
    ).toBe("21 error and 1 warning from Hue in the recent log");
    expect(ruLocalize("repairs", { count: 21, integration: "Hue" })).toBe(
      "21 open repair for Hue"
    );
  });
});
