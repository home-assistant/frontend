import type { HassEntityStates } from "home-assistant-js-websocket";
import { is } from "superstruct";
import { describe, expect, it } from "vitest";
import {
  getStateContentEntities,
  resolveStateContent,
  stateContentStruct,
} from "../../../src/data/lovelace/state-content";
import { MockClimateEntity } from "../../../src/fake_data/entities/climate-entity";

const primary = new MockClimateEntity({
  entity_id: "climate.primary",
  state: "heat",
  attributes: { current_temperature: 19 },
}).toState();
const secondary = new MockClimateEntity({
  entity_id: "climate.secondary",
  state: "off",
  attributes: { current_temperature: 0 },
}).toState();
const states: HassEntityStates = {
  [primary.entity_id]: primary,
  [secondary.entity_id]: secondary,
};

describe("state content", () => {
  it.each(
    [
      "state",
      ["state", "current_temperature"],
      [],
      { entity: "climate.secondary" },
      { entity: "climate.secondary", attribute: "current_temperature" },
      [
        "state",
        { entity: "climate.secondary", attribute: "current_temperature" },
      ],
    ].map((content) => [content])
  )("accepts legacy and entity content: %j", (content) => {
    expect(is(content, stateContentStruct)).toBe(true);
  });

  it.each(
    [
      null,
      12,
      { attribute: "current_temperature" },
      { entity: "" },
      { entity: "not_an_entity_id" },
      { entity: "climate.secondary", attribute: "" },
      { entity: "climate.secondary", attribute: 12 },
      { entity: "climate.secondary", attributes: "current_temperature" },
      ["state", null],
    ].map((content) => [content])
  )("rejects malformed entity content: %j", (content) => {
    expect(is(content, stateContentStruct)).toBe(false);
  });

  it("keeps string content bound to the primary entity", () => {
    expect(resolveStateContent("current_temperature", primary, states)).toEqual(
      {
        stateObj: primary,
        content: "current_temperature",
      }
    );
  });

  it("defaults an entity object to that entity's state", () => {
    expect(
      resolveStateContent({ entity: secondary.entity_id }, primary, states)
    ).toEqual({
      stateObj: secondary,
      content: "state",
    });
  });

  it("resolves an attribute against its source entity", () => {
    expect(
      resolveStateContent(
        { entity: secondary.entity_id, attribute: "current_temperature" },
        primary,
        states
      )
    ).toEqual({
      stateObj: secondary,
      content: "current_temperature",
    });
  });

  it("does not substitute the primary entity when a secondary entity is missing", () => {
    expect(
      resolveStateContent({ entity: "climate.missing" }, primary, states)
    ).toEqual({
      stateObj: undefined,
      content: "state",
    });
  });

  it("selects only referenced secondary entities and removes duplicates", () => {
    expect(
      getStateContentEntities(
        [
          "state",
          { entity: secondary.entity_id },
          { entity: secondary.entity_id, attribute: "current_temperature" },
          { entity: "climate.missing" },
        ],
        states
      )
    ).toEqual({ [secondary.entity_id]: secondary });
    expect(getStateContentEntities(undefined, states)).toEqual({});
    expect(getStateContentEntities("state", states)).toEqual({});
  });

  it("tracks secondary-only updates and entities becoming available or disappearing", () => {
    const content = { entity: secondary.entity_id };
    expect(getStateContentEntities(content, undefined)).toEqual({});
    const initial = getStateContentEntities(content, states);
    const updated = { ...secondary, state: "heat" };
    const next = getStateContentEntities(content, {
      ...states,
      [secondary.entity_id]: updated,
    });
    expect(initial[secondary.entity_id]).toBe(secondary);
    expect(next[secondary.entity_id]).toBe(updated);
    expect(
      getStateContentEntities(content, { [primary.entity_id]: primary })
    ).toEqual({});
  });
});
