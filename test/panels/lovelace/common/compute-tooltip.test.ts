import type { HassEntityState } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import type { LocalizeFunc } from "../../../../src/common/translations/localize";
import type { CallServiceActionConfig } from "../../../../src/data/lovelace/config/action";
import { computeTooltip } from "../../../../src/panels/lovelace/common/compute-tooltip";

const TRANSLATIONS: Record<string, string> = {
  "ui.panel.lovelace.cards.picture-elements.hold": "Hold:",
  "ui.panel.lovelace.cards.picture-elements.tap": "Tap:",
  "ui.panel.lovelace.cards.picture-elements.navigate_to":
    "Navigate to {location}",
  "ui.panel.lovelace.cards.picture-elements.url": "Open window to {url_path}",
  "ui.panel.lovelace.cards.picture-elements.toggle": "Toggle {name}",
  "ui.panel.lovelace.cards.picture-elements.perform_action":
    "Perform action {name}",
  "ui.panel.lovelace.cards.picture-elements.more_info":
    "Show more info: {name}",
};

const localize = ((key: string, values?: Record<string, unknown>) =>
  (TRANSLATIONS[key] ?? key).replace(/\{(\w+)\}/g, (_match, name) =>
    String(values?.[name] ?? "")
  )) as LocalizeFunc;

const formatEntityName = () => "Kitchen";

const kitchen = { entity_id: "light.kitchen" } as HassEntityState;

describe("computeTooltip", () => {
  it("separates the tap and hold labels from a more info action", () => {
    expect(
      computeTooltip(
        localize,
        formatEntityName,
        {
          entity: "light.kitchen",
          tap_action: { action: "more-info" },
          hold_action: { action: "more-info" },
        },
        kitchen
      )
    ).toBe("Tap: Show more info: Kitchen\nHold: Show more info: Kitchen");
  });

  it("names the action of a perform-action", () => {
    expect(
      computeTooltip(
        localize,
        formatEntityName,
        {
          tap_action: {
            action: "perform-action",
            perform_action: "light.toggle",
          },
        },
        undefined
      )
    ).toBe("Tap: Perform action light.toggle");
  });

  it("names the service of a legacy call-service action", () => {
    expect(
      computeTooltip(
        localize,
        formatEntityName,
        {
          tap_action: {
            action: "call-service",
            service: "light.toggle",
          } as CallServiceActionConfig,
        },
        undefined
      )
    ).toBe("Tap: Perform action light.toggle");
  });

  it("keeps the separator for toggle actions", () => {
    expect(
      computeTooltip(
        localize,
        formatEntityName,
        { entity: "light.kitchen", tap_action: { action: "toggle" } },
        kitchen
      )
    ).toBe("Tap: Toggle Kitchen");
  });
});
