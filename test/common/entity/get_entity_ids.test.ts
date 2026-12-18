import type { HassEntityStates } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import { getEntityIds } from "../../../src/common/entity/get_entity_ids";

const state = (entityId: string) => ({
  entity_id: entityId,
  state: "on",
  attributes: {},
});

describe("getEntityIds", () => {
  it("keeps the same array until the ids or their order change", () => {
    const states = {
      "light.a": state("light.a"),
      "light.b": state("light.b"),
    } as unknown as HassEntityStates;
    const entityIds = getEntityIds(states);

    expect(getEntityIds({ ...states })).toBe(entityIds);

    const { "light.a": lightA, ...rest } = states;
    const reordered = getEntityIds({ ...rest, "light.a": lightA });
    expect(reordered).not.toBe(entityIds);
    expect(reordered).toEqual(["light.b", "light.a"]);
  });

  it("reads a map again after it changes in place", () => {
    const states = new Map([["light.a", state("light.a")]]) as Map<string, any>;
    const entityIds = getEntityIds(states);
    expect(getEntityIds(states)).toBe(entityIds);

    states.set("light.b", state("light.b"));
    expect(getEntityIds(states)).toEqual(["light.a", "light.b"]);
  });
});
