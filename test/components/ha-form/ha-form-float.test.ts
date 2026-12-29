import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HaFormFloat } from "../../../src/components/ha-form/ha-form-float";
import "../../../src/components/ha-form/ha-form-float";
import type { HaInput } from "../../../src/components/input/ha-input";

// jsdom has no form-associated elements, which the real input needs
vi.mock("../../../src/components/input/ha-input", () => ({}));

describe("ha-form-float", () => {
  let element: HaFormFloat;
  const valueChanged = vi.fn();

  const input = () => element.shadowRoot!.querySelector<HaInput>("ha-input")!;

  const setData = async (data?: number) => {
    element.data = data as number;
    await element.updateComplete;
  };

  // Enter a text and pass the new value back, like the form does
  const enter = async (text: string) => {
    input().value = text;
    input().dispatchEvent(new InputEvent("input"));
    await element.updateComplete;
  };

  beforeEach(async () => {
    valueChanged.mockClear();
    element = document.createElement("ha-form-float");
    element.schema = { name: "offset", type: "float" };
    element.addEventListener("value-changed", (ev) => {
      const { value } = (ev as CustomEvent<{ value: number }>).detail;
      valueChanged(value);
      element.data = value;
    });
    document.body.append(element);
    await element.updateComplete;
  });

  afterEach(() => {
    element.remove();
  });

  it.each([
    { from: 5.05, text: "5.0", value: 5 },
    { from: 1.5, text: "2.50", value: 2.5 },
    { from: undefined, text: "40.710", value: 40.71 },
    { from: 1.5, text: "0.0", value: 0 },
  ])(
    "saves $text entered over $from and keeps its zeros",
    async ({ from, text, value }) => {
      await setData(from);
      await enter(text);

      expect(valueChanged).toHaveBeenCalledExactlyOnceWith(value);
      expect(input().value).toBe(text);
    }
  );

  it("does not fire again when only zeros are added", async () => {
    await setData(2.5);
    await enter("2.50");

    expect(valueChanged).not.toHaveBeenCalled();
    expect(input().value).toBe("2.50");
  });

  it("shows data that is set from outside after typing", async () => {
    await enter("2.50");
    await setData(3);

    expect(input().value).toBe("3");
  });

  it("clears the value", async () => {
    await setData(2.5);
    await enter("");

    expect(valueChanged).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(input().value).toBe("");
  });
});
