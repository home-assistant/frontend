import { describe, expect, it } from "vitest";
import type { LovelaceCardConfig } from "../../../../src/data/lovelace/config/card";
import type { LovelaceSectionConfig } from "../../../../src/data/lovelace/config/section";
import {
  isSecurityPanelEntity,
  SecurityViewStrategy,
} from "../../../../src/panels/security/strategies/security-view-strategy";
import type { HomeAssistant } from "../../../../src/types";
import { createMockEntityState, createMockHass } from "../../../fixtures/hass";

const createDoorHass = (): HomeAssistant => {
  const hass = createMockHass({
    "binary_sensor.front_door": createMockEntityState(
      "binary_sensor.front_door",
      "off",
      { device_class: "door" }
    ),
    "binary_sensor.shed_door": createMockEntityState(
      "binary_sensor.shed_door",
      "off",
      { device_class: "door" }
    ),
  });
  return {
    ...hass,
    config: { ...hass.config, components: ["logbook"] },
    panels: {},
  };
};

const sectionCards = (section?: LovelaceSectionConfig): LovelaceCardConfig[] =>
  section?.cards ?? [];

describe("security-view-strategy", () => {
  it("includes glass break binary sensors", () => {
    const hass = createMockHass();
    const stateObj = createMockEntityState("binary_sensor.glass_break", "off", {
      device_class: "glass_break",
    });
    hass.states[stateObj.entity_id] = stateObj;

    expect(
      isSecurityPanelEntity(
        hass.states,
        hass.entities,
        hass.devices,
        hass.areas,
        hass.floors,
        stateObj
      )
    ).toBe(true);
  });

  it.each(["off", "on"])("includes heat binary sensors when %s", (state) => {
    const hass = createMockHass();
    const stateObj = createMockEntityState(
      "binary_sensor.kitchen_heat",
      state,
      {
        device_class: "heat",
      }
    );
    hass.states[stateObj.entity_id] = stateObj;

    expect(isSecurityPanelEntity(hass, stateObj)).toBe(true);
  });

  it("renders active alerts as individual cards in a visible section", async () => {
    const hass = createMockHass();
    hass.config = { ...hass.config, components: [] };

    const view = await SecurityViewStrategy.generate(
      {
        type: "security",
        alert_entities: [{ entity: "binary_sensor.window" }],
      },
      hass
    );

    const alertSection = view.sidebar?.sections?.[0];

    expect(alertSection?.visibility).toEqual([
      {
        condition: "or",
        conditions: [
          {
            condition: "and",
            conditions: [
              {
                condition: "state",
                entity: "binary_sensor.window",
                state: "on",
              },
            ],
          },
        ],
      },
    ]);
    expect(alertSection?.cards).toEqual([
      {
        type: "heading",
        heading: "ui.panel.lovelace.strategy.security.active_alerts",
        heading_style: "title",
      },
      {
        type: "alert",
        entity: "binary_sensor.window",
        alert_color: "amber",
        visibility: [
          {
            condition: "state",
            entity: "binary_sensor.window",
            state: "on",
          },
        ],
        grid_options: { columns: 12 },
      },
    ]);
  });

  it("leaves hidden entities out of the tiles and the activity log", async () => {
    const view = await SecurityViewStrategy.generate(
      { type: "security", hidden: ["binary_sensor.shed_door"] },
      createDoorHass()
    );

    const tiles = (view.sections as LovelaceSectionConfig[])
      .flatMap(sectionCards)
      .filter((card) => card.type === "tile");
    expect(tiles.map((card) => card.entity)).toEqual([
      "binary_sensor.front_door",
    ]);
    const logbook = view
      .sidebar!.sections!.flatMap(sectionCards)
      .find((card) => card.type === "logbook");
    expect(logbook?.target.entity_id).toEqual(["binary_sensor.front_door"]);
  });

  it("shows the eye on tiles and both zones with a pencil in edit mode", async () => {
    const view = await SecurityViewStrategy.generate(
      {
        type: "security",
        alert_entities: [{ entity: "binary_sensor.front_door" }],
      },
      createDoorHass(),
      { editMode: true }
    );

    const [favorites, ...areaSections] =
      view.sections as LovelaceSectionConfig[];
    expect(sectionCards(favorites)).toEqual([
      expect.objectContaining({
        type: "heading",
        metadata: { id: "edit_favorites", interactive: true },
        badges: [
          expect.objectContaining({
            icon: "mdi:pencil",
            tap_action: {
              action: "fire-dom-event",
              security_panel: { type: "edit_favorites" },
            },
          }),
        ],
      }),
      expect.objectContaining({
        type: "empty-state",
        placeholder: true,
        metadata: { id: "edit_favorites_empty", interactive: true },
        buttons: [
          expect.objectContaining({
            tap_action: {
              action: "fire-dom-event",
              security_panel: { type: "edit_favorites" },
            },
          }),
        ],
      }),
    ]);
    expect(
      areaSections
        .flatMap(sectionCards)
        .filter((card) => card.type === "tile")
        .map((card) => card.metadata)
    ).toEqual([
      { id: "binary_sensor.front_door", hideable: true },
      { id: "binary_sensor.shed_door", hideable: true },
    ]);

    const alerts = view.sidebar!.sections![0];
    expect(alerts.visibility).toBeUndefined();
    expect(view.sidebar!.visibility).toBeUndefined();
    const [alertHeading, alertCard, ...rest] = sectionCards(alerts);
    expect(rest).toEqual([]);
    expect(alertHeading.metadata).toEqual({
      id: "edit_alerts",
      interactive: true,
    });
    expect(alertCard).toEqual(
      expect.objectContaining({
        type: "alert",
        entity: "binary_sensor.front_door",
        visibility: undefined,
      })
    );
  });

  it("shows an add button in the alerts zone only when editing it empty", async () => {
    const editView = await SecurityViewStrategy.generate(
      { type: "security", favorite_entities: ["binary_sensor.front_door"] },
      createDoorHass(),
      { editMode: true }
    );
    const [favorites] = editView.sections as LovelaceSectionConfig[];
    expect(
      sectionCards(favorites).some((card) => card.type === "empty-state")
    ).toBe(false);
    expect(sectionCards(editView.sidebar!.sections![0])[1]).toEqual(
      expect.objectContaining({
        type: "empty-state",
        metadata: { id: "edit_alerts_empty", interactive: true },
        buttons: [
          expect.objectContaining({
            tap_action: {
              action: "fire-dom-event",
              security_panel: { type: "edit_alerts" },
            },
          }),
        ],
      })
    );

    const view = await SecurityViewStrategy.generate(
      { type: "security" },
      createDoorHass()
    );
    expect(
      [
        ...(view.sections as LovelaceSectionConfig[]),
        ...view.sidebar!.sections!,
      ]
        .flatMap(sectionCards)
        .some((card) => card.type === "empty-state")
    ).toBe(false);
  });
});
