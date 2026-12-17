import { describe, expect, it } from "vitest";
import {
  getSelectOptions,
  matchSelectOptionValue,
} from "../../../src/components/ha-form/ha-form-select";
import type {
  HaFormSelectData,
  HaFormSelectSchema,
} from "../../../src/components/ha-form/types";

// The backend can send non-string option values (e.g. integers from a vol.In
// schema) even though the type declares strings, so cast in the test.
const asOptions = (options: (readonly [unknown, string])[]) =>
  options as unknown as HaFormSelectSchema["options"];

describe("getSelectOptions", () => {
  it.each([40, 0, "40", "auto"])(
    "matches the radio group's string value and retains %j on selection",
    (value) => {
      const options = asOptions([[value, "Option"]]);
      const [option] = getSelectOptions(options);

      expect(option.value).toBe(String(value));
      expect(matchSelectOptionValue(options, option.value)).toBe(value);
    }
  );

  it("uses the first matching option when a number and a string share a value", () => {
    const options = asOptions([
      [40, "Number"],
      ["40", "String"],
    ]);
    expect(getSelectOptions(options)).toEqual([
      { value: "40", label: "Number" },
    ]);
    expect(matchSelectOptionValue(options, "40")).toBe(40);
  });
});

describe("matchSelectOptionValue", () => {
  it("retains the numeric type of a matched option", () => {
    const options = asOptions([
      [1, "One"],
      [5, "Five"],
      [6, "Six"],
    ]);
    expect(matchSelectOptionValue(options, "5")).toBe(5);
  });

  it("matches a zero value correctly", () => {
    const options = asOptions([
      [0, "Zero"],
      [1, "One"],
    ]);
    expect(matchSelectOptionValue(options, "0")).toBe(0);
  });

  it("returns string option values unchanged", () => {
    const options = asOptions([
      ["a", "A"],
      ["b", "B"],
    ]);
    expect(matchSelectOptionValue(options, "b")).toBe("b");
  });

  it("returns the value unchanged when no option matches", () => {
    const options = asOptions([["a", "A"]]);
    expect(matchSelectOptionValue(options, "missing")).toBe("missing");
  });
});

describe("reportValidity", () => {
  const createSelect = (required: boolean, data: unknown) => {
    const element = document.createElement("ha-form-select");
    element.schema = {
      type: "select",
      name: "level",
      required,
      options: asOptions([
        [0, "Zero"],
        [1, "One"],
        ["auto", "Auto"],
      ]),
    };
    element.data = data as HaFormSelectData;
    return element;
  };

  it.each([0, 1, "auto"])("accepts %j for a required field", (data) => {
    expect(createSelect(true, data).reportValidity()).toBe(true);
  });

  it.each([undefined, null, ""])("rejects %j for a required field", (data) => {
    expect(createSelect(true, data).reportValidity()).toBe(false);
  });

  it.each([undefined, null, "", 0])(
    "accepts %j for an optional field",
    (data) => {
      expect(createSelect(false, data).reportValidity()).toBe(true);
    }
  );
});
