import { describe, expect, it } from "vitest";
import {
  computeLogbookItem,
  computeRunTraceLink,
  computeTraceLink,
  classifyLogbookEntry,
  entityDisplay,
  computeLogbookCause,
  computeLogbookGlyph,
  nodeColor,
  isSameLogbookEntry,
} from "../../../src/panels/logbook/logbook-entry-model";
import type { LogbookEntry } from "../../../src/data/logbook";
import type {
  BuildLogbookItemOptions,
  LogbookNameDetail,
} from "../../../src/panels/logbook/logbook-entry-model";
import type { HomeAssistant } from "../../../src/types";
import {
  mockArea,
  mockDevice,
  mockEntity,
  mockStateObj,
} from "../../common/entity/context/context-mock";

const baseValues = ({
  states = {},
  entities = {},
  devices = {},
  areas = {},
  floors = {},
  localize = (() => "") as HomeAssistant["localize"],
  formatEntityState = ((_stateObj, state) =>
    state ?? "") as HomeAssistant["formatEntityState"],
  formatEntityAttributeName = ((_stateObj, attribute) =>
    attribute) as HomeAssistant["formatEntityAttributeName"],
  formatEntityAttributeValue = (() =>
    "") as HomeAssistant["formatEntityAttributeValue"],
}: Partial<HomeAssistant>) => ({
  states,
  registries: { entities, devices, areas, floors },
  localize,
  formatters: {
    formatEntityState,
    formatEntityAttributeName,
    formatEntityAttributeValue,
  },
});

type TestValues = ReturnType<typeof baseValues>;

const displayOf = (
  values: TestValues,
  entityId: string,
  nameDetail?: LogbookNameDetail
) =>
  entityDisplay(values.states[entityId], values.registries, false, nameDetail);

const causeOf = (
  values: TestValues,
  item: LogbookEntry,
  userIdToName: Record<string, string>,
  systemUserIds?: Set<string>
) =>
  computeLogbookCause(
    values.states,
    values.registries,
    values.localize,
    item,
    userIdToName,
    systemUserIds
  );

const itemOf = (
  values: TestValues,
  item: LogbookEntry,
  opts?: BuildLogbookItemOptions
) =>
  computeLogbookItem(
    values.states,
    values.registries,
    values.localize,
    values.formatters,
    item,
    opts
  );

const entry = (partial: Partial<LogbookEntry>): LogbookEntry => ({
  when: 0,
  name: "",
  ...partial,
});

describe("classifyLogbookEntry", () => {
  it("classifies an entity state change as 'entity'", () => {
    expect(
      classifyLogbookEntry(entry({ entity_id: "light.x", state: "on" }))
    ).toBe("entity");
  });

  it("classifies an automation/script run as 'automation'", () => {
    expect(
      classifyLogbookEntry(
        entry({
          entity_id: "automation.x",
          domain: "automation",
          source: "time",
        })
      )
    ).toBe("automation");
    expect(
      classifyLogbookEntry(entry({ entity_id: "script.x", domain: "script" }))
    ).toBe("automation");
  });

  it("treats turning an automation on/off as an entity state change", () => {
    expect(
      classifyLogbookEntry(
        entry({ entity_id: "automation.x", domain: "automation", state: "on" })
      )
    ).toBe("entity");
  });

  it("classifies an integration/app event (message, no state) as 'integration'", () => {
    expect(
      classifyLogbookEntry(
        entry({ domain: "hacs", message: "2 updates available" })
      )
    ).toBe("integration");
  });
});

describe("entityDisplay", () => {
  const values = baseValues({
    states: {
      "sensor.allee_battery": mockStateObj({
        entity_id: "sensor.allee_battery",
        attributes: { friendly_name: "Caméra Allée Battery state" },
      }),
    },
    entities: {
      "sensor.allee_battery": mockEntity({
        entity_id: "sensor.allee_battery",
        name: "Battery state",
        device_id: "device_1",
        next_name_part: "device",
      }),
    },
    devices: {
      device_1: mockDevice({
        id: "device_1",
        name: "Caméra Allée",
        area_id: "area_1",
      }),
    },
    areas: { area_1: mockArea({ area_id: "area_1", name: "Allée" }) },
  });

  it("shows 'Area ▸ Device' with no name detail (defaults to full)", () => {
    expect(displayOf(values, "sensor.allee_battery")).toEqual({
      primary: "Battery state",
      secondary: "Allée ▸ Caméra Allée",
    });
  });

  it("shows 'Area ▸ Device' for the 'area' name detail", () => {
    expect(displayOf(values, "sensor.allee_battery", "area")).toEqual({
      primary: "Battery state",
      secondary: "Allée ▸ Caméra Allée",
    });
  });

  it("shows the device only for the 'device' name detail", () => {
    expect(displayOf(values, "sensor.allee_battery", "device")).toEqual({
      primary: "Battery state",
      secondary: "Caméra Allée",
    });
  });

  it("shows no context for the 'entity' name detail", () => {
    expect(displayOf(values, "sensor.allee_battery", "entity")).toEqual({
      primary: "Battery state",
      secondary: undefined,
    });
  });

  it("shows no context for the 'none' name detail", () => {
    expect(displayOf(values, "sensor.allee_battery", "none")).toEqual({
      primary: "Battery state",
      secondary: undefined,
    });
  });

  it("drops the device from context when the entity uses the device name", () => {
    const h = baseValues({
      states: { "sensor.desk": mockStateObj({ entity_id: "sensor.desk" }) },
      entities: {
        "sensor.desk": mockEntity({
          entity_id: "sensor.desk",
          device_id: "device_1",
          next_name_part: "device",
        }),
      },
      devices: {
        device_1: mockDevice({
          id: "device_1",
          name: "Desk",
          area_id: "area_1",
        }),
      },
      areas: { area_1: mockArea({ area_id: "area_1", name: "Office" }) },
    });
    // entity has no own name -> primary is the device name, context is area only
    expect(displayOf(h, "sensor.desk")).toEqual({
      primary: "Desk",
      secondary: "Office",
    });
  });

  describe("with a parent device", () => {
    const h = baseValues({
      states: {
        "sensor.outlet_1_power": mockStateObj({
          entity_id: "sensor.outlet_1_power",
        }),
      },
      entities: {
        "sensor.outlet_1_power": mockEntity({
          entity_id: "sensor.outlet_1_power",
          name: "Power",
          device_id: "outlet_1",
          next_name_part: "device",
        }),
      },
      devices: {
        outlet_1: mockDevice({
          id: "outlet_1",
          name: "Outlet 1",
          parent_device_id: "strip",
          next_name_part: "parent_device",
        }),
        strip: mockDevice({
          id: "strip",
          name: "Power strip",
          area_id: "area_1",
        }),
      },
      areas: { area_1: mockArea({ area_id: "area_1", name: "Garage" }) },
    });

    it("shows 'Area ▸ Parent ▸ Device' by default", () => {
      expect(displayOf(h, "sensor.outlet_1_power")).toEqual({
        primary: "Power",
        secondary: "Garage ▸ Power strip ▸ Outlet 1",
      });
    });

    it("shows 'Parent ▸ Device' for the 'device' name detail", () => {
      expect(displayOf(h, "sensor.outlet_1_power", "device")).toEqual({
        primary: "Power",
        secondary: "Power strip ▸ Outlet 1",
      });
    });

    it("shows no context for the 'entity' name detail", () => {
      expect(displayOf(h, "sensor.outlet_1_power", "entity")).toEqual({
        primary: "Power",
        secondary: undefined,
      });
    });
  });

  it("returns an empty display for a deleted entity", () => {
    expect(displayOf(baseValues({}), "light.removed")).toEqual({});
  });
});

describe("computeLogbookCause", () => {
  const localizeStub = (table: Record<string, string> = {}) =>
    ((key: string) => table[key] ?? "") as HomeAssistant["localize"];

  it("uses state kind and entity id as name when source names an entity", () => {
    const values = baseValues({ localize: localizeStub() });
    const cause = causeOf(
      values,
      entry({
        domain: "automation",
        source: "state of binary_sensor.porte",
      }),
      {}
    );
    expect(cause?.type).toBe("state");
    // Entity not in the states — falls back to entity id
    expect(cause?.name).toBe("binary_sensor.porte");
    expect(cause?.entityId).toBe("binary_sensor.porte");
  });

  it("labels a service call with the domain name and integration kind", () => {
    const values = baseValues({
      localize: localizeStub({
        "component.light.title": "Light",
      }),
    });
    const cause = causeOf(
      values,
      entry({
        context_event_type: "call_service",
        context_domain: "light",
        context_service: "turn_on",
      }),
      {}
    );
    expect(cause?.type).toBe("integration");
    expect(cause?.name).toBe("Light");
    expect(cause?.brandDomain).toBe("light");
  });

  it("uses entity id as name when source entity has no state", () => {
    const values = baseValues({ localize: localizeStub() });
    const cause = causeOf(
      values,
      entry({ domain: "automation", source: "numeric state of sensor.temp" }),
      {}
    );
    expect(cause?.type).toBe("state");
    expect(cause?.name).toBe("sensor.temp");
  });

  it("uses scheduled kind for time-based triggers", () => {
    const values = baseValues({ localize: localizeStub() });
    const cause = causeOf(
      values,
      entry({ domain: "automation", source: "time pattern" }),
      {}
    );
    expect(cause?.type).toBe("scheduled");
  });

  it("flags a system user when its id is in the system set", () => {
    const values = baseValues({ localize: localizeStub() });
    const cause = causeOf(
      values,
      entry({ context_user_id: "cloud_user" }),
      { cloud_user: "Home Assistant Cloud" },
      new Set(["cloud_user"])
    );
    expect(cause?.type).toBe("user");
    expect(cause?.name).toBe("Home Assistant Cloud");
    expect(cause?.systemUser).toBe(true);
  });

  it("does not flag a regular user as a system user", () => {
    const values = baseValues({ localize: localizeStub() });
    const cause = causeOf(
      values,
      entry({ context_user_id: "person_1" }),
      { person_1: "Alice" },
      new Set(["cloud_user"])
    );
    expect(cause?.type).toBe("user");
    expect(cause?.systemUser).toBe(false);
  });
});

describe("computeLogbookGlyph", () => {
  it("returns the automation/script glyph for a run", () => {
    expect(
      computeLogbookGlyph(
        entry({ entity_id: "automation.x", domain: "automation" }),
        "automation",
        undefined,
        "automation"
      )
    ).toEqual({ type: "automation", script: false });
    expect(
      computeLogbookGlyph(
        entry({ entity_id: "script.x", domain: "script" }),
        "automation",
        undefined,
        "script"
      )
    ).toEqual({ type: "automation", script: true });
  });

  it("returns the entity state glyph when there is a historic state", () => {
    const historic = mockStateObj({ entity_id: "light.x" });
    expect(
      computeLogbookGlyph(
        entry({ entity_id: "light.x", icon: "mdi:bulb" }),
        "entity",
        historic,
        "light"
      )
    ).toEqual({ type: "state", stateObj: historic, icon: "mdi:bulb" });
  });

  it("falls back to the integration brand glyph", () => {
    expect(
      computeLogbookGlyph(
        entry({ domain: "zha", message: "x" }),
        "integration",
        undefined,
        "zha"
      )
    ).toEqual({ type: "brand", domain: "zha", icon: undefined });
  });
});

describe("computeLogbookItem", () => {
  it("builds an entity item (name, state as 'value', context, glyph)", () => {
    const values = baseValues({
      localize: ((key: string) => key) as HomeAssistant["localize"],
      formatEntityState: ((_stateObj: any, state: string) =>
        state === "on"
          ? "Allumé"
          : state) as HomeAssistant["formatEntityState"],
      states: {
        "light.salon": mockStateObj({
          entity_id: "light.salon",
          attributes: { friendly_name: "Spots Salon" },
        }),
      },
      entities: {
        "light.salon": mockEntity({
          entity_id: "light.salon",
          name: "Spots Salon",
          device_id: "device_1",
          next_name_part: "device",
        }),
      },
      devices: {
        device_1: mockDevice({
          id: "device_1",
          name: "Ampli",
          area_id: "area_1",
        }),
      },
      areas: { area_1: mockArea({ area_id: "area_1", name: "Salon" }) },
    });
    const model = itemOf(
      values,
      entry({ entity_id: "light.salon", state: "on", when: 1000 }),
      {}
    );
    expect(model.category).toBe("entity");
    expect(model.name).toBe("Spots Salon");
    expect(model.context).toBe("Salon ▸ Ampli");
    expect(model.value).toEqual({ text: "Allumé", type: "state" });
    expect(model.glyph.type).toBe("state");
    expect(model.when).toBe(1_000_000);
  });

  it("builds an automation item ('Triggered' value, automation glyph, trigger cause)", () => {
    const values = baseValues({
      localize: ((key: string) =>
        ({
          "ui.components.logbook.automation_triggered": "Triggered",
          "ui.components.logbook.trigger_type.state": "State",
        })[key] ?? "") as HomeAssistant["localize"],
    });
    const model = itemOf(
      values,
      entry({
        entity_id: "automation.x",
        domain: "automation",
        name: "Mode nuit",
        source: "state of binary_sensor.porte",
      }),
      {}
    );
    expect(model.category).toBe("automation");
    expect(model.name).toBe("Mode nuit");
    expect(model.context).toBeUndefined();
    expect(model.value).toEqual({ text: "Triggered", type: "state" });
    expect(model.glyph).toEqual({ type: "automation", script: false });
    expect(model.cause?.type).toBe("state");
    expect(model.cause?.name).toBe("binary_sensor.porte");
  });

  it("builds an integration item (message as 'phrase', brand glyph)", () => {
    const values = baseValues({
      localize: (() => "") as HomeAssistant["localize"],
    });
    const model = itemOf(
      values,
      entry({ domain: "zha", name: "Remote", message: "button pressed" }),
      {}
    );
    expect(model.category).toBe("integration");
    expect(model.name).toBe("Remote");
    expect(model.value).toEqual({ text: "button pressed", type: "message" });
    expect(model.glyph).toEqual({
      type: "brand",
      domain: "zha",
      icon: undefined,
    });
    expect(model.cause).toBeUndefined();
  });

  it("keeps the name of an entry logged for an entity (logbook.log)", () => {
    const values = baseValues({
      states: {
        "sensor.kettle_status": mockStateObj({
          entity_id: "sensor.kettle_status",
          attributes: { friendly_name: "Status" },
        }),
      },
      entities: {
        "sensor.kettle_status": mockEntity({
          entity_id: "sensor.kettle_status",
          name: "Status",
        }),
      },
    });
    const model = itemOf(
      values,
      entry({
        entity_id: "sensor.kettle_status",
        domain: "sensor",
        name: "Kettle",
        message: "Water is hot.",
      }),
      {}
    );
    expect(model.name).toBe("Kettle");
    expect(model.value).toEqual({ text: "Water is hot.", type: "message" });
  });

  it("keeps the entity name for an automation run", () => {
    const values = baseValues({
      states: {
        "automation.wake_up": mockStateObj({
          entity_id: "automation.wake_up",
          attributes: { friendly_name: "Morning routine" },
        }),
      },
      entities: {
        "automation.wake_up": mockEntity({
          entity_id: "automation.wake_up",
          name: "Morning routine",
        }),
      },
    });
    const model = itemOf(
      values,
      entry({
        entity_id: "automation.wake_up",
        domain: "automation",
        name: "Wake up",
        message: "triggered",
      }),
      {}
    );
    expect(model.name).toBe("Morning routine");
  });

  it("shows 'Ran' for a script started by something else (context, no source)", () => {
    const values = baseValues({
      localize: ((key: string) =>
        ({ "ui.components.logbook.script_ran": "Ran" })[key] ??
        "") as HomeAssistant["localize"],
    });
    const model = itemOf(
      values,
      entry({
        entity_id: "script.x",
        domain: "script",
        message: "started",
        context_event_type: "automation_triggered",
        context_name: "Some automation",
      }),
      {}
    );
    expect(model.value).toEqual({ text: "Ran", type: "state" });
  });
});

describe("attribute changes", () => {
  const isolated = (value: string) => `\u2068${value}\u2069`;
  const values = baseValues({
    states: {
      "climate.hallway": mockStateObj({
        entity_id: "climate.hallway",
        state: "off",
        attributes: { friendly_name: "Hallway thermostat" },
      }),
    },
    localize: ((key: string, args?: Record<string, string>) =>
      ({
        "ui.components.logbook.attribute_change": `${args?.attribute}: ${args?.old_value} ${args?.arrow} ${args?.new_value}`,
        "ui.components.logbook.attribute_set": `${args?.attribute}: ${args?.value}`,
        "ui.components.logbook.attribute_short_name.climate.temperature":
          "Target",
        "ui.components.logbook.attribute_short_name.climate.target_temp_low":
          "Lower target",
        "ui.components.logbook.attribute_short_name.climate.target_temp_high":
          "Upper target",
      })[key] ?? "") as HomeAssistant["localize"],
    formatEntityAttributeName: ((_stateObj, attribute) =>
      `<${attribute}>`) as HomeAssistant["formatEntityAttributeName"],
    formatEntityAttributeValue: ((_stateObj, _attribute, value) =>
      `${value} °F`) as HomeAssistant["formatEntityAttributeValue"],
  });
  const targetChange = entry({
    entity_id: "climate.hallway",
    message: "set temperature to 68",
    attribute_changes: { temperature: { old: 72, new: 68 } },
  });

  it("shows the old and new value instead of the raw message", () => {
    const item = itemOf(values, targetChange);
    expect(item.category).toBe("entity");
    expect(item.value).toEqual({
      text: `Target: ${isolated("72 °F")} → ${isolated("68 °F")}`,
      type: "attribute",
    });
  });

  it("points the arrow to the new value in right-to-left languages", () => {
    expect(itemOf(values, targetChange, { isRTL: true }).value!.text).toBe(
      `Target: ${isolated("72 °F")} ← ${isolated("68 °F")}`
    );
  });

  it("shows both ends of a range", () => {
    const item = itemOf(
      values,
      entry({
        entity_id: "climate.hallway",
        attribute_changes: {
          target_temp_low: { old: 66, new: 68 },
          target_temp_high: { old: 76, new: 74 },
        },
      })
    );
    expect(item.value!.text).toBe(
      `Lower target: ${isolated("66 °F")} → ${isolated("68 °F")} · Upper target: ${isolated("76 °F")} → ${isolated("74 °F")}`
    );
  });

  it.each([
    [
      "target_temp_low",
      `Lower target: ${isolated("72 °F")} → ${isolated("74 °F")}`,
    ],
    [
      "target_temp_high",
      `Upper target: ${isolated("72 °F")} → ${isolated("74 °F")}`,
    ],
  ])("shows only the end of a range that changed: %s", (attribute, text) => {
    const item = itemOf(
      values,
      entry({
        entity_id: "climate.hallway",
        attribute_changes: { [attribute]: { old: 72, new: 74 } },
      })
    );
    expect(item.value!.text).toBe(text);
    expect(item.attributeChanges).toHaveLength(1);
  });

  it("uses the full name of an attribute without a short name", () => {
    const item = itemOf(
      values,
      entry({
        entity_id: "climate.hallway",
        attribute_changes: { humidity: { old: 72, new: 74 } },
      })
    );
    expect(item.value!.text).toBe(
      `<humidity>: ${isolated("72 °F")} → ${isolated("74 °F")}`
    );
  });

  it("adds the change to the state it came with", () => {
    const item = itemOf(values, { ...targetChange, state: "cool" });
    expect(item.value).toEqual({
      text: `cool · Target: ${isolated("72 °F")} → ${isolated("68 °F")}`,
      type: "state",
    });
  });

  it("shows only the new value of targets that came with a new mode", () => {
    const item = itemOf(
      values,
      entry({
        entity_id: "climate.hallway",
        state: "heat_cool",
        attribute_changes: {
          target_temp_low: { new: 67 },
          target_temp_high: { new: 72 },
        },
      })
    );
    expect(item.value!.text).toBe(
      `heat_cool · Lower target: ${isolated("67 °F")} · Upper target: ${isolated("72 °F")}`
    );
    // The details dialog renders these
    expect(item.attributeChanges).toEqual([
      {
        name: "<target_temp_low>",
        shortName: "Lower target",
        oldValue: undefined,
        newValue: isolated("67 °F"),
      },
      {
        name: "<target_temp_high>",
        shortName: "Upper target",
        oldValue: undefined,
        newValue: isolated("72 °F"),
      },
    ]);
  });

  it("falls back to the message for an entity that is gone", () => {
    expect(itemOf(baseValues({}), targetChange).value).toEqual({
      text: "set temperature to 68",
      type: "message",
    });
  });

  it("has no state to color the node with", () => {
    const { glyph, category } = itemOf(values, targetChange);
    expect(
      nodeColor(category, glyph.type === "state" ? glyph.stateObj : undefined)
    ).toBeUndefined();
  });
});

describe("isSameLogbookEntry", () => {
  const a = entry({
    when: 1.234567,
    entity_id: "light.x",
    state: "on",
    name: "Light",
  });

  it("matches an identical entry", () => {
    expect(isSameLogbookEntry(a, { ...a })).toBe(true);
  });

  it("rejects an entry differing by any field", () => {
    expect(isSameLogbookEntry(a, { ...a, when: 1.234568 })).toBe(false);
    expect(isSameLogbookEntry(a, { ...a, entity_id: "light.y" })).toBe(false);
    expect(isSameLogbookEntry(a, { ...a, state: "off" })).toBe(false);
    expect(isSameLogbookEntry(a, { ...a, name: "Other" })).toBe(false);
    expect(isSameLogbookEntry(a, { ...a, message: "turned on" })).toBe(false);
  });

  it("matches entity-less entries on name/message/when", () => {
    const b = entry({ when: 2, name: "HACS", message: "2 updates available" });
    expect(isSameLogbookEntry(b, { ...b })).toBe(true);
    expect(isSameLogbookEntry(b, { ...b, message: "other" })).toBe(false);
  });
});

describe("computeTraceLink", () => {
  const traceContexts = {
    ctx_1: { run_id: "run_9", domain: "automation", item_id: "auto_1" },
  };

  it("builds the trace URL for a known context", () => {
    expect(computeTraceLink(traceContexts, "ctx_1")).toBe(
      "/config/automation/trace/auto_1?run_id=run_9"
    );
  });

  it("returns undefined for an unknown or missing context", () => {
    expect(computeTraceLink(traceContexts, "ctx_2")).toBeUndefined();
    expect(computeTraceLink(traceContexts, undefined)).toBeUndefined();
    expect(computeTraceLink({}, "ctx_1")).toBeUndefined();
  });

  it("encodes the item id, which is free-form for automations", () => {
    expect(
      computeTraceLink(
        {
          ctx_1: {
            run_id: "run_9",
            domain: "automation",
            item_id: "lights?evening #2",
          },
        },
        "ctx_1"
      )
    ).toBe("/config/automation/trace/lights%3Fevening%20%232?run_id=run_9");
  });
});

describe("computeRunTraceLink", () => {
  // An automation that called a script: both runs share the context, and the
  // trace contexts keep only the script's run for it.
  const traceContexts = {
    ctx_1: { run_id: "run_script", domain: "script", item_id: "child_a" },
  };
  const runRow = (partial: Partial<LogbookEntry>): LogbookEntry => ({
    when: 1,
    context_id: "ctx_1",
    ...partial,
  });

  it("links the run a row names, not the last run of its context", () => {
    expect(
      computeRunTraceLink(
        traceContexts,
        runRow({
          domain: "automation",
          item_id: "parent",
          run_id: "run_parent",
        })
      )
    ).toBe("/config/automation/trace/parent?run_id=run_parent");
  });

  it("encodes the item id, which is free-form for automations", () => {
    expect(
      computeRunTraceLink(
        traceContexts,
        runRow({
          domain: "automation",
          item_id: "1700000000000 lights/on",
          run_id: "run_1",
        })
      )
    ).toBe("/config/automation/trace/1700000000000%20lights%2Fon?run_id=run_1");
  });

  it("falls back to the context for entries recorded without a run", () => {
    expect(
      computeRunTraceLink(traceContexts, runRow({ domain: "script" }))
    ).toBe("/config/script/trace/child_a?run_id=run_script");
  });

  it("does not link a run without trace contexts, as for non-admins", () => {
    expect(
      computeRunTraceLink(
        {},
        runRow({
          domain: "automation",
          item_id: "parent",
          run_id: "run_parent",
        })
      )
    ).toBeUndefined();
  });

  it("does not link a run whose context has no stored trace", () => {
    expect(
      computeRunTraceLink(
        traceContexts,
        runRow({
          context_id: "ctx_2",
          domain: "automation",
          item_id: "parent",
          run_id: "run_parent",
        })
      )
    ).toBeUndefined();
  });
});

describe("computeLogbookItem cause", () => {
  const values = baseValues({
    localize: (() => "") as HomeAssistant["localize"],
  });
  const users = { user_1: "Alice" };

  it("prefers the automation over the user who ran it", () => {
    const model = itemOf(
      values,
      entry({
        entity_id: "light.ceiling",
        state: "on",
        context_user_id: "user_1",
        context_event_type: "automation_triggered",
        context_entity_id: "automation.wake_up",
        context_name: "Wake up",
      }),
      { userIdToName: users }
    );
    expect(model.cause?.type).toBe("automation");
    expect(model.cause?.name).toBe("Wake up");
  });

  it("keeps the user for a direct action call", () => {
    const model = itemOf(
      values,
      entry({
        entity_id: "light.ceiling",
        state: "on",
        context_user_id: "user_1",
        context_event_type: "call_service",
        context_domain: "light",
        context_service: "turn_on",
      }),
      { userIdToName: users }
    );
    expect(model.cause?.type).toBe("user");
    expect(model.cause?.name).toBe("Alice");
  });

  it("falls back to the context cause without a user", () => {
    const model = itemOf(
      values,
      entry({
        entity_id: "light.ceiling",
        state: "on",
        context_event_type: "automation_triggered",
        context_name: "Wake up",
      }),
      { userIdToName: users }
    );
    expect(model.cause?.type).toBe("automation");
  });

  it("leaves the cause empty without any context", () => {
    const model = itemOf(
      values,
      entry({ entity_id: "light.ceiling", state: "on" }),
      { userIdToName: users }
    );
    expect(model.cause).toBeUndefined();
  });
});

describe("computeLogbookItem run rows", () => {
  it("uses the run label instead of the raw backend message", () => {
    const values = baseValues({
      localize: ((key: string) => key) as HomeAssistant["localize"],
    });
    const model = itemOf(
      values,
      entry({
        entity_id: "automation.wake_up",
        domain: "automation",
        name: "Wake up",
        message: "triggered",
      }),
      {}
    );
    expect(model.value).toEqual({
      text: "ui.components.logbook.automation_triggered",
      type: "state",
    });
  });

  it("keeps the custom message of a domain-only entry (logbook.log)", () => {
    const values = baseValues({
      localize: ((key: string) => key) as HomeAssistant["localize"],
    });
    const model = itemOf(
      values,
      entry({ domain: "script", name: "Backup", message: "Backup finished" }),
      {}
    );
    expect(model.value).toEqual({ text: "Backup finished", type: "message" });
  });

  it("uses the run label for a run with a trigger source", () => {
    const values = baseValues({
      localize: ((key: string) => key) as HomeAssistant["localize"],
    });
    const model = itemOf(
      values,
      entry({
        entity_id: "automation.wake_up",
        domain: "automation",
        name: "Wake up",
        message: "triggered by time pattern",
      }),
      {}
    );
    expect(model.value).toEqual({
      text: "ui.components.logbook.automation_triggered",
      type: "state",
    });
  });

  it("uses the run label for a started script", () => {
    const values = baseValues({
      localize: ((key: string) => key) as HomeAssistant["localize"],
    });
    const model = itemOf(
      values,
      entry({
        entity_id: "script.backup",
        domain: "script",
        name: "Backup",
        message: "started",
      }),
      {}
    );
    expect(model.value).toEqual({
      text: "ui.components.logbook.script_ran",
      type: "state",
    });
  });

  // logbook.log with an automation entity_id used to show "Triggered" (#53746)
  it("keeps a custom message logged for an automation", () => {
    const values = baseValues({
      localize: ((key: string) => key) as HomeAssistant["localize"],
    });
    const model = itemOf(
      values,
      entry({
        entity_id: "automation.wake_up",
        domain: "automation",
        name: "Wake up",
        message: "skipped, nobody home",
      }),
      {}
    );
    expect(model.value).toEqual({
      text: "skipped, nobody home",
      type: "message",
    });
  });

  it("only treats the domain's own run message as a run", () => {
    const values = baseValues({
      localize: ((key: string) => key) as HomeAssistant["localize"],
    });
    const automation = itemOf(
      values,
      entry({
        entity_id: "automation.wake_up",
        domain: "automation",
        name: "Wake up",
        message: "started",
      }),
      {}
    );
    const script = itemOf(
      values,
      entry({
        entity_id: "script.backup",
        domain: "script",
        name: "Backup",
        message: "triggered",
      }),
      {}
    );
    expect(automation.value).toEqual({ text: "started", type: "message" });
    expect(script.value).toEqual({ text: "triggered", type: "message" });
  });
});
