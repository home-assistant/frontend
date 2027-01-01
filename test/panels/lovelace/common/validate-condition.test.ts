import { describe, it, expect, vi } from "vitest";
import * as selector from "../../../../src/data/selector";
import type {
  Condition,
  VisibilityCondition,
} from "../../../../src/panels/lovelace/common/validate-condition";
import {
  addEntityToCondition,
  checkConditionsMet,
  extractConditionEntityIds,
  validateConditionalConfig,
} from "../../../../src/panels/lovelace/common/validate-condition";
import type { HomeAssistant } from "../../../../src/types";

const createMockHass = (
  states: Record<
    string,
    { state: string; attributes?: Record<string, unknown> }
  > = {}
) =>
  ({
    states,
    user: { id: "user1" },
  }) as unknown as HomeAssistant;

describe("validateConditionalConfig", () => {
  describe("state condition validation", () => {
    it("should return true for valid state condition", () => {
      const conditions = [
        { condition: "state", entity: "sensor.test", state: "on" },
      ] as any;
      expect(validateConditionalConfig(conditions)).toBe(true);
    });

    it("should return false for state condition without state or state_not", () => {
      const conditions = [{ condition: "state", entity: "sensor.test" }] as any;
      expect(validateConditionalConfig(conditions)).toBe(false);
    });
  });

  describe("numeric_state condition validation", () => {
    it("should return true for valid numeric_state condition", () => {
      const conditions = [
        { condition: "numeric_state", entity: "sensor.test", above: 0 },
      ] as any;
      expect(validateConditionalConfig(conditions)).toBe(true);
    });
  });

  describe("location condition validation", () => {
    it.each([
      ["locations", { condition: "location", locations: ["home"] }],
      ["target", { condition: "location", target: { label_id: "store" } }],
      ["empty target", { condition: "location", target: {} }],
      [
        "a target with an exclude",
        {
          condition: "location",
          target: { label_id: "store", exclude: { entity_id: "zone.store_1" } },
        },
      ],
      ["away", { condition: "location", away: true }],
      [
        "a match mode",
        { condition: "location", target: {}, match_mode: "active_zone" },
      ],
      [
        "locations and away",
        { condition: "location", locations: ["home"], away: true },
      ],
    ])("should return true with %s", (_name, condition) => {
      expect(validateConditionalConfig([condition] as any)).toBe(true);
    });

    it.each([
      ["a string target", { condition: "location", target: "zone.home" }],
      ["a list target", { condition: "location", target: ["zone.home"] }],
      [
        "a target with a non-string ID",
        { condition: "location", target: { entity_id: 5 } },
      ],
      [
        "a target with an unknown key",
        { condition: "location", target: { zone_id: "zone.home" } },
      ],
      [
        "an exclude with a non-string ID",
        { condition: "location", target: { exclude: { entity_id: 5 } } },
      ],
      [
        "a nested exclude",
        {
          condition: "location",
          target: { exclude: { exclude: { entity_id: "zone.home" } } },
        },
      ],
      ["a non-boolean away", { condition: "location", away: "yes" }],
      [
        "an unknown match mode",
        { condition: "location", target: {}, match_mode: "nearest" },
      ],
      [
        "locations with a target",
        { condition: "location", locations: ["home"], target: {} },
      ],
      [
        "locations with a match mode",
        { condition: "location", locations: ["home"], match_mode: "any_zone" },
      ],
      [
        "a non-boolean away with a target",
        { condition: "location", target: {}, away: "yes" },
      ],
    ])("should return false with %s", (_name, condition) => {
      expect(validateConditionalConfig([condition] as any)).toBe(false);
    });

    it("should return false without locations, target or away", () => {
      expect(
        validateConditionalConfig([
          { condition: "location", away: false },
        ] as any)
      ).toBe(false);
    });
  });

  describe("server-evaluated condition validation", () => {
    it("should accept server-evaluated conditions, leaving them to core", () => {
      const conditions = [
        { condition: "template", value_template: "{{ true }}" },
        { condition: "sun", after: "sunset" },
        {
          condition: "zone",
          entity_id: "device_tracker.me",
          zone: "zone.home",
        },
        {
          condition: "device",
          device_id: "abc",
          domain: "light",
          type: "is_on",
        },
      ] as any;
      expect(validateConditionalConfig(conditions)).toBe(true);
    });
  });
});

describe("checkConditionsMet", () => {
  describe("state condition evaluation", () => {
    it("should return true when state matches", () => {
      const hass = createMockHass({
        "sensor.test": { state: "on" },
      });
      const conditions = [
        { condition: "state", entity: "sensor.test", state: "on" },
      ] as any;
      expect(checkConditionsMet(conditions, hass, {})).toBe(true);
    });

    it("should return false when state does not match", () => {
      const hass = createMockHass({
        "sensor.test": { state: "off" },
      });
      const conditions = [
        { condition: "state", entity: "sensor.test", state: "on" },
      ] as any;
      expect(checkConditionsMet(conditions, hass, {})).toBe(false);
    });

    it("should return false for condition without state or state_not", () => {
      const hass = createMockHass({
        "sensor.test": { state: "on" },
      });
      const conditions = [{ condition: "state", entity: "sensor.test" }] as any;
      expect(checkConditionsMet(conditions, hass, {})).toBe(false);
    });

    it("should not crash with invalid condition type", () => {
      const hass = createMockHass({
        "sensor.test": { state: "5" },
      });
      const conditions = [
        { condition: "numeric", entity: "sensor.test", above: 0 },
      ] as any;
      // Should not throw - this was the bug
      expect(() => checkConditionsMet(conditions, hass, {})).not.toThrow();
      expect(checkConditionsMet(conditions, hass, {})).toBe(false);
    });
  });

  describe("not condition evaluation", () => {
    const hass = createMockHass({
      "light.a": { state: "on" },
      "light.b": { state: "off" },
    });
    const notOf = (conditions: Condition[]): Condition[] => [
      { condition: "not", conditions },
    ];
    const isOn = (entity: string): Condition => ({
      condition: "state",
      entity,
      state: "on",
    });

    it("fails when one of its conditions matches", () => {
      expect(
        checkConditionsMet(notOf([isOn("light.a"), isOn("light.b")]), hass, {})
      ).toBe(false);
    });

    it("passes when none of its conditions match", () => {
      expect(
        checkConditionsMet(notOf([isOn("light.b"), isOn("light.c")]), hass, {})
      ).toBe(true);
    });

    it("passes with an empty list", () => {
      expect(checkConditionsMet(notOf([]), hass, {})).toBe(true);
    });
  });

  describe("numeric_state condition evaluation", () => {
    it("should return true when value is above threshold", () => {
      const hass = createMockHass({
        "sensor.test": { state: "5" },
      });
      const conditions = [
        { condition: "numeric_state", entity: "sensor.test", above: 0 },
      ] as any;
      expect(checkConditionsMet(conditions, hass, {})).toBe(true);
    });

    it("should return false when the attribute has no value", () => {
      // Number(null) is 0, which must not count as a reading below 18
      const hass = createMockHass({
        "climate.test": {
          state: "heat",
          attributes: { current_temperature: null },
        },
      });
      const conditions = [
        {
          condition: "numeric_state",
          entity: "climate.test",
          attribute: "current_temperature",
          below: 18,
        },
      ] as any;
      expect(checkConditionsMet(conditions, hass, {})).toBe(false);
    });

    it("should return false when the state is empty", () => {
      // Number("") is 0 as well
      const hass = createMockHass({
        "sensor.test": { state: "" },
      });
      const conditions = [
        { condition: "numeric_state", entity: "sensor.test", below: 18 },
      ] as any;
      expect(checkConditionsMet(conditions, hass, {})).toBe(false);
    });

    it("should compare an attribute value of 0", () => {
      const hass = createMockHass({
        "climate.test": {
          state: "heat",
          attributes: { current_temperature: 0 },
        },
      });
      const conditions = [
        {
          condition: "numeric_state",
          entity: "climate.test",
          attribute: "current_temperature",
          below: 18,
        },
      ] as any;
      expect(checkConditionsMet(conditions, hass, {})).toBe(true);
    });
  });

  describe("legacy conditions", () => {
    it("should handle legacy state condition", () => {
      const hass = createMockHass({
        "sensor.test": { state: "on" },
      });
      const conditions = [{ entity: "sensor.test", state: "on" }] as any;
      expect(checkConditionsMet(conditions, hass, {})).toBe(true);
    });

    it("should return false for legacy condition without state", () => {
      const hass = createMockHass({
        "sensor.test": { state: "on" },
      });
      const conditions = [{ entity: "sensor.test" }] as any;
      expect(checkConditionsMet(conditions, hass, {})).toBe(false);
    });
  });

  describe("location condition evaluation", () => {
    const createLocationHass = (state: string, inZones: string[]) =>
      ({
        states: {
          "person.me": {
            entity_id: "person.me",
            state,
            attributes: { user_id: "user1", in_zones: inZones },
          },
          "zone.store_1": {
            entity_id: "zone.store_1",
            state: "1",
            attributes: {},
          },
          "zone.store_2": {
            entity_id: "zone.store_2",
            state: "0",
            attributes: {},
          },
          "zone.work": {
            entity_id: "zone.work",
            state: "0",
            attributes: {},
          },
        },
        entities: {
          "zone.store_1": { entity_id: "zone.store_1", labels: ["store"] },
          "zone.store_2": { entity_id: "zone.store_2", labels: ["store"] },
          "zone.work": {
            entity_id: "zone.work",
            labels: [],
            area_id: "downtown",
          },
        },
        devices: {},
        areas: { downtown: { area_id: "downtown", labels: [] } },
        user: { id: "user1" },
      }) as unknown as HomeAssistant;

    it("matches locations against the person state", () => {
      const hass = createLocationHass("Store", ["zone.store_1"]);
      expect(
        checkConditionsMet(
          [{ condition: "location", locations: ["Store"] }],
          hass,
          {}
        )
      ).toBe(true);
    });

    it("matches a zone label against in_zones", () => {
      const hass = createLocationHass("Store", ["zone.store_1"]);
      expect(
        checkConditionsMet(
          [{ condition: "location", target: { label_id: "store" } }],
          hass,
          {}
        )
      ).toBe(true);
    });

    it("matches a zone that is not the active zone", () => {
      // Active zone is the smaller "Work" zone inside the store zone.
      const hass = createLocationHass("Work", ["zone.work", "zone.store_2"]);
      expect(
        checkConditionsMet(
          [{ condition: "location", target: { entity_id: "zone.store_2" } }],
          hass,
          {}
        )
      ).toBe(true);
    });

    it("does not match when the person is in no selected zone", () => {
      const hass = createLocationHass("Work", ["zone.work"]);
      expect(
        checkConditionsMet(
          [{ condition: "location", target: { label_id: "store" } }],
          hass,
          {}
        )
      ).toBe(false);
    });

    it("does not match an excluded zone", () => {
      const hass = createLocationHass("Store", ["zone.store_1"]);
      expect(
        checkConditionsMet(
          [
            {
              condition: "location",
              target: {
                label_id: "store",
                exclude: { entity_id: "zone.store_1" },
              },
            },
          ],
          hass,
          {}
        )
      ).toBe(false);
    });

    it("matches zones in a selected area", () => {
      const hass = createLocationHass("Work", ["zone.work"]);
      expect(
        checkConditionsMet(
          [{ condition: "location", target: { area_id: "downtown" } }],
          hass,
          {}
        )
      ).toBe(true);
    });

    it("does not match when the person is in no zone", () => {
      const hass = createLocationHass("not_home", []);
      expect(
        checkConditionsMet(
          [{ condition: "location", target: { entity_id: "zone.store_1" } }],
          hass,
          {}
        )
      ).toBe(false);
    });

    it.each([
      ["not a mapping", "zone.store_1"],
      ["holds a non-string ID", { entity_id: ["zone.store_1", 5] }],
    ])("does not match a target that is %s", (_name, target) => {
      const hass = createLocationHass("Store", ["zone.store_1"]);
      const conditions = [{ condition: "location", target }] as any;
      expect(() => checkConditionsMet(conditions, hass, {})).not.toThrow();
      expect(checkConditionsMet(conditions, hass, {})).toBe(false);
    });

    it("only treats away: true as away", () => {
      const hass = createLocationHass("not_home", []);
      expect(
        checkConditionsMet(
          [{ condition: "location", away: "yes" }] as any,
          hass,
          {}
        )
      ).toBe(false);
    });

    it("picks up label changes for the same condition", () => {
      const conditions = [
        { condition: "location", target: { label_id: "work" } },
      ] as any;
      const hass = createLocationHass("Work", ["zone.work"]);
      expect(checkConditionsMet(conditions, hass, {})).toBe(false);

      // Registry updates replace hass.entities, which must refresh the cache.
      const relabeled = {
        ...hass,
        entities: {
          ...hass.entities,
          "zone.work": { ...hass.entities["zone.work"], labels: ["work"] },
        },
      } as unknown as HomeAssistant;
      expect(checkConditionsMet(conditions, relabeled, {})).toBe(true);
    });

    it("picks up a zone whose state returns without a registry change", () => {
      const conditions = [
        { condition: "location", target: { label_id: "store" } },
      ] as any;
      const hass = createLocationHass("Store", ["zone.store_1"]);
      // zone.store_1 has no state while zones reload.
      const { "zone.store_1": _store1, ...states } = hass.states;
      const reloading = { ...hass, states } as unknown as HomeAssistant;
      expect(checkConditionsMet(conditions, reloading, {})).toBe(false);

      // Same registries, state is back.
      expect(checkConditionsMet(conditions, hass, {})).toBe(true);
    });

    it("keeps the cache while an unrelated zone has no state", () => {
      const conditions = [
        { condition: "location", target: { label_id: "store" } },
      ] as any;
      const base = createLocationHass("Store", ["zone.store_1"]);
      // zone.work is registered but has no state.
      const { "zone.work": _work, ...states } = base.states;
      const hass = { ...base, states } as unknown as HomeAssistant;
      const resolve = vi.spyOn(selector, "resolveEntityIDs");
      expect(checkConditionsMet(conditions, hass, {})).toBe(true);
      const moved = {
        ...hass,
        states: { ...hass.states },
      } as unknown as HomeAssistant;
      expect(checkConditionsMet(conditions, moved, {})).toBe(true);
      expect(resolve).toHaveBeenCalledTimes(1);
      resolve.mockRestore();
    });

    it("drops a cached zone that loses its state", () => {
      const conditions = [
        { condition: "location", target: { label_id: "store" } },
      ] as any;
      const hass = createLocationHass("Store", ["zone.store_1"]);
      expect(checkConditionsMet(conditions, hass, {})).toBe(true);

      // Same registries, but zone.store_1 has no state any more.
      const { "zone.store_1": _store1, ...states } = hass.states;
      const removed = { ...hass, states } as unknown as HomeAssistant;
      expect(checkConditionsMet(conditions, removed, {})).toBe(false);
    });

    it("does not match a directly selected zone without a state", () => {
      const conditions = [
        { condition: "location", target: { entity_id: "zone.store_1" } },
      ] as any;
      const hass = createLocationHass("Store", ["zone.store_1"]);
      const { "zone.store_1": _store1, ...states } = hass.states;
      const removed = { ...hass, states } as unknown as HomeAssistant;
      expect(checkConditionsMet(conditions, removed, {})).toBe(false);

      // Picked up when the state is back.
      expect(checkConditionsMet(conditions, hass, {})).toBe(true);
    });

    it("re-checks in_zones when the person moves", () => {
      const conditions = [
        { condition: "location", target: { label_id: "store" } },
      ] as any;
      const hass = createLocationHass("Store", ["zone.store_1"]);
      expect(checkConditionsMet(conditions, hass, {})).toBe(true);

      // Same registries (cached zones), new person state.
      const moved = {
        ...hass,
        states: {
          ...hass.states,
          "person.me": {
            ...hass.states["person.me"],
            state: "Work",
            attributes: { user_id: "user1", in_zones: ["zone.work"] },
          },
        },
      } as unknown as HomeAssistant;
      expect(checkConditionsMet(conditions, moved, {})).toBe(false);
    });

    it("matches away when the person is not in any zone", () => {
      const hass = createLocationHass("not_home", []);
      const conditions = [
        { condition: "location", target: { label_id: "store" }, away: true },
      ] as any;
      expect(checkConditionsMet(conditions, hass, {})).toBe(true);
      expect(
        checkConditionsMet(
          [{ condition: "location", target: { label_id: "store" } }],
          hass,
          {}
        )
      ).toBe(false);
    });

    describe("active_zone", () => {
      const createActiveZoneHass = (state: string, inZones: string[]) =>
        ({
          states: {
            "person.me": {
              entity_id: "person.me",
              state,
              attributes: { user_id: "user1", in_zones: inZones },
            },
            "zone.home": {
              entity_id: "zone.home",
              state: "0",
              attributes: { friendly_name: "Home" },
            },
            "zone.store_1": {
              entity_id: "zone.store_1",
              state: "0",
              attributes: { friendly_name: "Store" },
            },
            "zone.work": {
              entity_id: "zone.work",
              state: "0",
              attributes: { friendly_name: "Work" },
            },
            // Named like zone.store_1.
            "zone.store_2": {
              entity_id: "zone.store_2",
              state: "0",
              attributes: { friendly_name: "Store" },
            },
            // Passive, and named like zone.work.
            "zone.work_campus": {
              entity_id: "zone.work_campus",
              state: "0",
              attributes: { friendly_name: "Work", passive: true },
            },
          },
          entities: {
            "zone.store_1": { entity_id: "zone.store_1", labels: ["store"] },
          },
          devices: {},
          areas: {},
          user: { id: "user1" },
        }) as unknown as HomeAssistant;

      const check = (hass: HomeAssistant, target: Record<string, unknown>) =>
        checkConditionsMet(
          [{ condition: "location", target, match_mode: "active_zone" }],
          hass,
          {}
        );

      it("matches the zone shown as the person state", () => {
        const hass = createActiveZoneHass("Store", ["zone.store_1"]);
        expect(check(hass, { entity_id: "zone.store_1" })).toBe(true);
        expect(check(hass, { label_id: "store" })).toBe(true);
      });

      it("matches home", () => {
        const hass = createActiveZoneHass("home", ["zone.home"]);
        expect(check(hass, { entity_id: "zone.home" })).toBe(true);
      });

      it("does not match a zone that is not the active zone", () => {
        const hass = createActiveZoneHass("Work", [
          "zone.work",
          "zone.store_1",
        ]);
        expect(check(hass, { entity_id: "zone.store_1" })).toBe(false);
        expect(
          checkConditionsMet(
            [{ condition: "location", target: { entity_id: "zone.store_1" } }],
            hass,
            {}
          )
        ).toBe(true);
      });

      it("does not match another zone with the same name", () => {
        const hass = createActiveZoneHass("Store", ["zone.store_2"]);
        expect(check(hass, { entity_id: "zone.store_1" })).toBe(false);
        expect(check(hass, { entity_id: "zone.store_2" })).toBe(true);
      });

      it.each([["active_zone"], ["any_zone"]])(
        "matches the state with %s when in_zones is empty",
        (matchMode) => {
          // Legacy device trackers don't report in_zones.
          const hass = createActiveZoneHass("Work", []);
          const conditions = (entityId: string) =>
            [
              {
                condition: "location",
                target: { entity_id: entityId },
                match_mode: matchMode,
              },
            ] as any;
          expect(checkConditionsMet(conditions("zone.work"), hass, {})).toBe(
            true
          );
          expect(checkConditionsMet(conditions("zone.store_1"), hass, {})).toBe(
            false
          );
        }
      );

      it("does not match a zone named not_home while away", () => {
        const hass = createActiveZoneHass("not_home", []);
        hass.states["zone.not_home"] = {
          entity_id: "zone.not_home",
          state: "0",
          attributes: { friendly_name: "not_home" },
        } as any;
        for (const matchMode of ["active_zone", "any_zone"]) {
          expect(
            checkConditionsMet(
              [
                {
                  condition: "location",
                  target: { entity_id: "zone.not_home" },
                  match_mode: matchMode,
                },
              ] as any,
              hass,
              {}
            )
          ).toBe(false);
        }
      });

      it("never matches a passive zone", () => {
        const hass = createActiveZoneHass("Work", [
          "zone.work",
          "zone.work_campus",
        ]);
        expect(check(hass, { entity_id: "zone.work_campus" })).toBe(false);
        expect(check(hass, { entity_id: "zone.work" })).toBe(true);
      });
    });
  });
});

describe("addEntityToCondition", () => {
  const cond = (c: any): VisibilityCondition => c as VisibilityCondition;

  it("stamps the host entity on lovelace state conditions, including the legacy shape", () => {
    // Entity-less conditions used to resolve through the evaluation context;
    // the server translation has no context, so the entity must be folded in
    // here — also for the legacy `{ state }` shape without a `condition` key.
    expect(
      addEntityToCondition(cond({ condition: "state", state: "on" }), "light.a")
    ).toEqual({ entity: "light.a", condition: "state", state: "on" });
    expect(addEntityToCondition(cond({ state: "on" }), "light.a")).toEqual({
      entity: "light.a",
      state: "on",
    });
    // an empty entity is "none" for the legacy evaluator (`entity || context`)
    expect(
      addEntityToCondition(
        cond({ condition: "state", entity: "", state: "on" }),
        "light.a"
      )
    ).toEqual({ condition: "state", entity: "light.a", state: "on" });
    expect(
      addEntityToCondition(
        cond({ condition: "numeric_state", above: 1 }),
        "light.a"
      )
    ).toEqual({ entity: "light.a", condition: "numeric_state", above: 1 });
  });

  it("keeps an explicit entity and leaves core-format and other conditions alone", () => {
    expect(
      addEntityToCondition(
        cond({ condition: "state", entity: "light.b", state: "on" }),
        "light.a"
      )
    ).toEqual({ condition: "state", entity: "light.b", state: "on" });
    const core = cond({
      condition: "state",
      entity_id: "light.b",
      state: "on",
    });
    expect(addEntityToCondition(core, "light.a")).toBe(core);
    const template = cond({ condition: "template", value_template: "{{ 1 }}" });
    expect(addEntityToCondition(template, "light.a")).toBe(template);
  });

  it("recurses into logical conditions", () => {
    expect(
      addEntityToCondition(
        cond({
          condition: "not",
          conditions: [{ state: "on" }, { condition: "user", users: ["u"] }],
        }),
        "light.a"
      )
    ).toEqual({
      condition: "not",
      conditions: [
        { entity: "light.a", state: "on" },
        { condition: "user", users: ["u"] },
      ],
    });
  });
});

describe("extractConditionEntityIds", () => {
  it("collects lovelace entity and core entity_id references", () => {
    const conditions = [
      { condition: "state", entity: "light.a", state: "on" },
      { condition: "state", entity_id: "binary_sensor.alert", state: "on" },
      {
        condition: "numeric_state",
        entity_id: "sensor.temp",
        above: "input_number.limit",
      },
    ] as any;
    expect([...extractConditionEntityIds(conditions)]).toEqual([
      "light.a",
      "binary_sensor.alert",
      "sensor.temp",
      "input_number.limit",
    ]);
  });

  it("collects legacy conditions without a condition key", () => {
    const conditions = [{ entity: "switch.a", state_not: "off" }] as any;
    expect([...extractConditionEntityIds(conditions)]).toEqual(["switch.a"]);
  });

  it("walks logical groups that hold a single child", () => {
    const conditions = [
      {
        condition: "and",
        conditions: { condition: "state", entity: "light.a", state: "on" },
      },
      {
        condition: "or",
        conditions: [
          { condition: "not", conditions: { entity: "light.b", state: "on" } },
        ],
      },
    ] as any;
    expect([...extractConditionEntityIds(conditions)]).toEqual([
      "light.a",
      "light.b",
    ]);
  });

  it("ignores conditions that read no entity", () => {
    const conditions = [
      { condition: "user", users: ["user1"] },
      { condition: "screen", media_query: "(min-width: 600px)" },
      { condition: "location", state: "home" },
    ] as any;
    expect(extractConditionEntityIds(conditions).size).toBe(0);
  });
});
