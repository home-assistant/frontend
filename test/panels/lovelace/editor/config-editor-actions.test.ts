import { describe, expect, it } from "vitest";
import { actionsSchema } from "../../../../src/panels/lovelace/editor/config-editor-actions";

// A card editor can limit the actions of a field, like the area card, which
// has no entity to show more info for. If the schema stopped passing the list
// on, the editor would quietly offer every action again. Without a list, the
// selector must still offer every action, as for the tile card.

const uiAction = (schema: ReturnType<typeof actionsSchema>[number]) =>
  "selector" in schema && "ui_action" in schema.selector
    ? schema.selector.ui_action
    : undefined;

describe("actionsSchema", () => {
  it("passes the allowed actions on to the action selector", () => {
    const [tapAction] = actionsSchema({
      tap_action: { default: "none", actions: ["navigate", "none"] },
    });
    expect(uiAction(tapAction)).toEqual({
      default_action: "none",
      actions: ["navigate", "none"],
    });
  });

  it("offers every action when none are listed", () => {
    const [tapAction] = actionsSchema({ tap_action: { default: "more-info" } });
    expect(uiAction(tapAction)).toEqual({ default_action: "more-info" });
  });
});
