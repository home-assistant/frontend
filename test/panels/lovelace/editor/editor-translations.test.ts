import { describe, expect, it } from "vitest";
import type { LocalizeFunc } from "../../../../src/common/translations/localize";
import { editorTranslations } from "../../../../src/panels/lovelace/editor/editor-translations";

const strings: Record<string, string> = {
  "ui.panel.lovelace.editor.card.tile.data_description.hold_action":
    "Tile hold",
  "ui.panel.lovelace.editor.action-editor.descriptions.hold_action":
    "Generic hold",
  "ui.panel.lovelace.editor.action-editor.descriptions.tap_action":
    "Generic tap",
  "ui.panel.lovelace.editor.card.area.sections.display.name": "Display",
  "ui.panel.lovelace.editor.card.area.sections.display.description":
    "How the card looks",
};

const localize = ((key: string) => strings[key] ?? "") as LocalizeFunc;

describe("editorTranslations", () => {
  it("falls back to the generic action descriptions", () => {
    const tile = editorTranslations(
      localize,
      "ui.panel.lovelace.editor.card.tile"
    ).computeHelper;
    const button = editorTranslations(
      localize,
      "ui.panel.lovelace.editor.card.button"
    ).computeHelper;
    const action = (name: string) => ({
      name,
      selector: { ui_action: {} },
    });

    expect(tile(action("hold_action"))).toBe("Tile hold");
    expect(button(action("hold_action"))).toBe("Generic hold");
    expect(button(action("tap_action"))).toBe("");
    expect(button(action("icon_hold_action"))).toBe("");
    expect(button({ name: "hold_action", selector: { text: {} } })).toBe("");
  });

  // Without its own keys, a section would show without a title.
  it("reads the title and description of a section from its own keys", () => {
    const { computeLabel, computeHelper } = editorTranslations(
      localize,
      "ui.panel.lovelace.editor.card.area"
    );
    const section = { name: "display", type: "section", schema: [] } as const;

    expect(computeLabel(section)).toBe("Display");
    expect(computeHelper(section)).toBe("How the card looks");
  });
});
