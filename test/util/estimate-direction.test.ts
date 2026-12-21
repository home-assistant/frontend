import { assert, describe, it } from "vitest";
import { estimateDirection } from "../../src/common/util/estimate-direction";

describe("Estimate direction tests", () => {
  const fixtures = [
    { input: "[", output: "neutral" },
    { input: "0", output: "neutral" },
    { input: "123", output: "neutral" },
    { input: "a", output: "ltr" },
    { input: "א", output: "rtl" },
    { input: "\u0000", output: "neutral" },
    { input: " ", output: "neutral" },
    { input: "!", output: "neutral" },
    { input: "@", output: "neutral" },
    { input: "[", output: "neutral" },
    { input: "`", output: "neutral" },
    { input: "A", output: "ltr" },
    { input: "english", output: "ltr" },
    { input: "sentence", output: "ltr" },
    { input: "Un", output: "ltr" },
    { input: "simple", output: "ltr" },
    { input: "anglais", output: "ltr" },
    { input: "phrase", output: "ltr" },
    { input: "שלום", output: "rtl" },
    { input: "אנגלית ENGLISH", output: "rtl" },
    { input: "Home Assistant הופעל תוך 17 שניות.", output: "rtl" },
    { input: "שלום Home Assistant", output: "rtl" },
    { input: "17 - שלום Home Assistant", output: "rtl" },
    { input: "English שלום", output: "ltr" },
    { input: "Home Assistant שלום", output: "ltr" },
    { input: "123 ! 456", output: "neutral" },
    { input: "أ", output: "rtl" },
    { input: "الجملة", output: "rtl" },
    { input: "الانجليزية", output: "rtl" },
    { input: "بسيطة", output: "rtl" },
    { input: ", שלום", output: "rtl" },
    { input: ", hello", output: "ltr" },
  ];

  it("classifies direction for text inputs", () => {
    for (const { input, output } of fixtures) {
      assert.strictEqual(
        estimateDirection(input),
        output,
        `should classify '${input}' as '${output}'`
      );
    }
  });
});
