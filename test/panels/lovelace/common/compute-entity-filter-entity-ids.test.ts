import { describe, expect, it } from "vitest";
import {
  computeEntityFilterEntityIds,
  computeEntityFilterStateReads,
} from "../../../../src/panels/lovelace/common/compute-entity-filter-entity-ids";

describe("computeEntityFilterEntityIds", () => {
  it("collects filtered entities and the entities their conditions read", () => {
    expect(
      computeEntityFilterEntityIds(
        [
          { entity: "light.a" },
          {
            entity: "light.b",
            conditions: [
              { condition: "state", entity: "sun.sun", state: "above_horizon" },
            ],
          },
        ],
        [
          {
            condition: "numeric_state",
            above: "sensor.threshold",
          },
        ]
      ).sort()
    ).toEqual(["light.a", "light.b", "sensor.threshold", "sun.sun"]);
  });

  it("follows the location when a nested condition checks it", () => {
    expect(
      computeEntityFilterStateReads(
        [
          {
            entity: "light.a",
            conditions: [
              {
                condition: "or",
                conditions: [{ condition: "location", away: true }],
              },
            ],
          },
        ],
        undefined
      ).location
    ).toBe(true);
    expect(
      computeEntityFilterStateReads(
        [{ entity: "light.a" }],
        [{ condition: "state", state: "on" }]
      ).location
    ).toBe(false);
  });
});
