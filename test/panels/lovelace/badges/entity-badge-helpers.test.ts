import { describe, expect, it } from "vitest";

import { DEFAULT_NAME_PARTS } from "../../../../src/common/entity/entity_content";
import { migrateEntityBadgeConfig } from "../../../../src/panels/lovelace/badges/entity-badge-helpers";
import type { EntityBadgeConfig } from "../../../../src/panels/lovelace/badges/types";

const BASE: EntityBadgeConfig = { type: "entity", entity: "light.kitchen" };

describe("migrateEntityBadgeConfig", () => {
  it("returns the same config reference when there is nothing to migrate", () => {
    const config: EntityBadgeConfig = {
      ...BASE,
      label: [{ type: "name", name: "entity" }],
      content: [{ type: "state" }],
    };

    expect(migrateEntityBadgeConfig(config)).toBe(config);
  });

  it("drops a name that was not shown", () => {
    expect(migrateEntityBadgeConfig({ ...BASE, name: "Kitchen" })).toEqual(
      BASE
    );
  });

  it("moves a shown name to the label", () => {
    expect(migrateEntityBadgeConfig({ ...BASE, show_name: true })).toEqual({
      ...BASE,
      label: DEFAULT_NAME_PARTS,
    });

    expect(
      migrateEntityBadgeConfig({ ...BASE, show_name: true, name: "Kitchen" })
    ).toEqual({ ...BASE, label: "Kitchen" });

    expect(
      migrateEntityBadgeConfig({
        ...BASE,
        show_name: true,
        name: [{ type: "area" }, { type: "text", text: "light" }],
      })
    ).toEqual({
      ...BASE,
      label: [
        { type: "name", name: "area" },
        { type: "text", text: "light" },
      ],
    });
  });

  it("moves the name to the content when the state is hidden", () => {
    expect(
      migrateEntityBadgeConfig({
        ...BASE,
        show_name: true,
        show_state: false,
        name: "Kitchen",
      })
    ).toEqual({ ...BASE, content: "Kitchen" });
  });

  it("empties the content when neither the name nor the state is shown", () => {
    expect(migrateEntityBadgeConfig({ ...BASE, show_state: false })).toEqual({
      ...BASE,
      content: [],
    });
  });

  it("converts the state content", () => {
    expect(
      migrateEntityBadgeConfig({
        ...BASE,
        state_content: ["state", "brightness", "last-changed"],
      })
    ).toEqual({
      ...BASE,
      content: [
        { type: "state" },
        { type: "attribute", attribute: "brightness" },
        { type: "state", state: "last_changed" },
      ],
    });
  });

  it("replaces the name keyword of the state content with the name", () => {
    expect(
      migrateEntityBadgeConfig({
        ...BASE,
        name: "Kitchen",
        state_content: ["name", "state"],
      })
    ).toEqual({
      ...BASE,
      content: [{ type: "text", text: "Kitchen" }, { type: "state" }],
    });

    expect(
      migrateEntityBadgeConfig({ ...BASE, state_content: "name" })
    ).toEqual({ ...BASE, content: DEFAULT_NAME_PARTS });
  });

  it("converts the display type", () => {
    expect(
      migrateEntityBadgeConfig({ ...BASE, display_type: "minimal" })
    ).toEqual({ ...BASE, content: [] });

    expect(
      migrateEntityBadgeConfig({ ...BASE, display_type: "standard" })
    ).toEqual(BASE);

    expect(
      migrateEntityBadgeConfig({ ...BASE, display_type: "complete" })
    ).toEqual({ ...BASE, label: DEFAULT_NAME_PARTS });
  });

  it("lets show_name and show_state win over the display type", () => {
    expect(
      migrateEntityBadgeConfig({
        ...BASE,
        display_type: "complete",
        show_name: false,
      })
    ).toEqual(BASE);

    expect(
      migrateEntityBadgeConfig({
        ...BASE,
        display_type: "minimal",
        show_state: true,
      })
    ).toEqual(BASE);
  });

  it("keeps an existing label and content over the old options", () => {
    const label = [{ type: "name" as const, name: "area" as const }];
    const content = [{ type: "state" as const }];

    expect(
      migrateEntityBadgeConfig({
        ...BASE,
        label,
        content,
        show_name: true,
        name: "Kitchen",
        state_content: "brightness",
      })
    ).toEqual({ ...BASE, label, content });
  });

  it("does not change a config that is already converted", () => {
    const migrated = migrateEntityBadgeConfig({
      ...BASE,
      show_name: true,
      name: "Kitchen",
      state_content: ["state", "brightness"],
    });

    expect(migrateEntityBadgeConfig(migrated)).toBe(migrated);
  });
});
