import { describe, expect, it } from "vitest";
import type { LocalizeFunc } from "../../../../src/common/translations/localize";
import { editorTranslations } from "../../../../src/panels/lovelace/editor/editor-translations";

const strings: Record<string, string> = {
  "ui.panel.lovelace.editor.card.tile.data_description.tap_action": "Tile tap",
  "ui.panel.lovelace.editor.action-editor.descriptions.hold_action":
    "Generic hold",
};

const localize = ((key: string) => strings[key] ?? "") as LocalizeFunc;

describe("editorTranslations", () => {
  it("falls back to the generic action descriptions", () => {
    const { computeHelper } = editorTranslations(
      localize,
      "ui.panel.lovelace.editor.card.tile"
    );
    const action = (name: string) => ({
      name,
      selector: { ui_action: {} },
    });

    expect(computeHelper(action("tap_action"))).toBe("Tile tap");
    expect(computeHelper(action("hold_action"))).toBe("Generic hold");
    expect(computeHelper(action("icon_hold_action"))).toBe("");
    expect(computeHelper({ name: "hold_action", selector: { text: {} } })).toBe(
      ""
    );
  });
});
