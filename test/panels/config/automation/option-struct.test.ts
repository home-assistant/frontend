import { assert } from "superstruct";
import { describe, expect, test } from "vitest";
import { optionStruct } from "../../../../src/panels/config/automation/structs";

const OPTION = { conditions: [], sequence: [] };

describe("optionStruct", () => {
  test.each([undefined, true, false])(
    "accepts enabled: %s in the visual editor",
    (enabled) => {
      expect(() => assert({ ...OPTION, enabled }, optionStruct)).not.toThrow();
    }
  );

  test("rejects a templated enabled so the option opens in YAML", () => {
    expect(() =>
      assert({ ...OPTION, enabled: "{{ false }}" }, optionStruct)
    ).toThrow(/enabled/);
  });
});
