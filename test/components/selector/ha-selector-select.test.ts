import { describe, expect, it } from "vitest";
import type { SelectOption } from "../../../src/data/selector";
import {
  findPickerOption,
  toPickerId,
} from "../../../src/components/ha-selector/ha-selector-select";

describe("picker IDs", () => {
  it("are never empty, so the picker can select every option", () => {
    expect(toPickerId("")).not.toBe("");
    expect(toPickerId(0)).not.toBe("");
  });

  it("find the option they were made from", () => {
    const options: SelectOption[] = [
      { value: "", label: "None" },
      { value: "___empty___", label: "Placeholder-like" },
      { value: "option:", label: "Prefix-like" },
      { value: "a", label: "A" },
    ];

    for (const option of options) {
      expect(findPickerOption(options, toPickerId(option.value))).toBe(option);
    }
    expect(findPickerOption(options, "a")).toBeUndefined();
    expect(findPickerOption(options, undefined)).toBeUndefined();
  });

  it("match a number and its text", () => {
    // ha-form-select passes numeric option values at runtime.
    const options = [{ value: 0, label: "Zero" }] as unknown as SelectOption[];

    expect(findPickerOption(options, toPickerId("0"))).toBe(options[0]);
  });
});
