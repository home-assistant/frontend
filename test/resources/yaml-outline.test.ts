import { describe, expect, test } from "vitest";
import type {
  YamlOutlineEntry,
  YamlOutlineToken,
} from "../../src/resources/yaml_outline";
import {
  parseYamlOutline,
  splitYamlFlowSequence,
  stripYamlComment,
  unquoteYamlScalar,
} from "../../src/resources/yaml_outline";

// The outline decides which field the cursor is in for completions, hover and
// lint. A mistake here sends suggestions and warnings to the wrong level.

const lines = (doc: string) => doc.split("\n");

/** The keys leading to a token, with `-` for list items. */
const path = (token: YamlOutlineToken | undefined): string[] => {
  const result: string[] = [];
  let current = token;
  while (current) {
    result.unshift(current.kind === "entry" ? current.key : "-");
    current = current.parent.owner;
  }
  return result;
};

/** Parses with the cursor at the `|` in the document. */
const atCursor = (doc: string) => {
  const offset = doc.indexOf("|");
  const text = doc.slice(0, offset) + doc.slice(offset + 1);
  const before = text.slice(0, offset).split("\n");
  return parseYamlOutline(lines(text), {
    line: before.length - 1,
    col: before[before.length - 1].length,
  });
};

const entries = (doc: string) =>
  parseYamlOutline(lines(doc)).tokens.filter(
    (token): token is YamlOutlineEntry => token.kind === "entry"
  );

describe("parseYamlOutline", () => {
  test("nests keys by indentation", () => {
    const outline = parseYamlOutline(
      lines("a: 1\nb:\n  c: 2\n  d:\n    e: 3\nf: 4")
    );

    expect(outline.tokens.map(path)).toEqual([
      ["a"],
      ["b"],
      ["b", "c"],
      ["b", "d"],
      ["b", "d", "e"],
      ["f"],
    ]);
  });

  test("puts mappings of list items under the item", () => {
    const outline = parseYamlOutline(
      lines(
        "triggers:\n  - trigger: state\n    entity_id: light.a\n  - trigger: sun"
      )
    );

    expect(outline.tokens.map(path)).toEqual([
      ["triggers"],
      ["triggers", "-"],
      ["triggers", "-", "trigger"],
      ["triggers", "-", "entity_id"],
      ["triggers", "-"],
      ["triggers", "-", "trigger"],
    ]);
  });

  test("reads a compact list at the column of its key", () => {
    const outline = parseYamlOutline(
      lines("actions:\n- action: light.turn_on\n  data: {}\nmode: single")
    );

    expect(outline.tokens.map(path)).toEqual([
      ["actions"],
      ["actions", "-"],
      ["actions", "-", "action"],
      ["actions", "-", "data"],
      ["mode"],
    ]);
  });

  test("skips the lines of block scalars", () => {
    const keys = entries(
      "value_template: >\n  {{ states('a') }}\n  key: not a key\nfor: 5"
    );

    expect(keys.map((entry) => entry.key)).toEqual(["value_template", "for"]);
  });

  test("keeps the value of a key without its comment", () => {
    const [entry] = entries("mode: single # the default");

    expect(entry.value).toBe("single");
  });

  test("stops at the end of the first document", () => {
    const keys = entries("a: 1\n---\nb: 2");

    expect(keys.map((entry) => entry.key)).toEqual(["a"]);
  });

  test("reads quoted keys", () => {
    const keys = entries("\"quoted key\": 1\n'single': 2");

    expect(keys.map((entry) => entry.key)).toEqual(["quoted key", "single"]);
  });
});

describe("parseYamlOutline with a cursor", () => {
  test("finds a key being typed on an indented line", () => {
    const { cursorToken } = atCursor("trigger: state\nentity_id: light.a\nfo|");

    expect(cursorToken).toMatchObject({ kind: "entry", key: "fo" });
    expect((cursorToken as YamlOutlineEntry).partial).toBe(true);
    expect(path(cursorToken)).toEqual(["fo"]);
  });

  test("places a key on an empty line at the cursor's indentation", () => {
    const { cursorToken } = atCursor("repeat:\n  count: 2\n  |\nalias: Repeat");

    expect(cursorToken).toMatchObject({
      kind: "entry",
      key: "",
      partial: true,
    });
    expect(path(cursorToken)).toEqual(["repeat", ""]);
  });

  test("finds the value being typed after a key", () => {
    const { cursorToken } = atCursor("trigger: state\nentity_id: light.k|");

    expect(cursorToken).toMatchObject({
      kind: "entry",
      key: "entity_id",
      value: "light.k",
      separated: true,
    });
  });

  test("ignores the rest of the line after the cursor", () => {
    const { cursorToken } = atCursor("mode: si|ngle");

    expect(cursorToken).toMatchObject({ key: "mode", value: "si" });
  });

  test("finds a list item being typed", () => {
    const { cursorToken } = atCursor("entity_id:\n  - light.a\n  - sw|");

    expect(cursorToken).toMatchObject({ kind: "item", value: "sw" });
    expect(path(cursorToken)).toEqual(["entity_id", "-"]);
  });

  test("finds a key typed after a list dash", () => {
    const { cursorToken } = atCursor("triggers:\n  - trigger: state\n  - |");

    expect(cursorToken).toMatchObject({ kind: "item", value: "" });
    expect(path(cursorToken)).toEqual(["triggers", "-"]);
  });

  test("finds a key in the mapping of a list item", () => {
    const { cursorToken } = atCursor("triggers:\n  - trigger: state\n    ent|");

    expect(cursorToken).toMatchObject({ key: "ent", partial: true });
    expect(path(cursorToken)).toEqual(["triggers", "-", "ent"]);
  });

  test("has no cursor token inside a block scalar", () => {
    const { cursorToken } = atCursor("value_template: >\n  {{ sta| }}");

    expect(cursorToken).toBeUndefined();
  });
});

describe("YAML scalar helpers", () => {
  test("strips comments, but not a # inside a value", () => {
    expect(stripYamlComment("value # comment")).toBe("value");
    expect(stripYamlComment("color#1")).toBe("color#1");
    expect(stripYamlComment('"a # b" # comment')).toBe('"a # b"');
  });

  test("unquotes scalars", () => {
    expect(unquoteYamlScalar('"light.kitchen"')).toBe("light.kitchen");
    expect(unquoteYamlScalar("'it''s'")).toBe("it's");
    expect(unquoteYamlScalar("plain")).toBe("plain");
  });

  test("splits a flow sequence into its scalars with offsets", () => {
    expect(splitYamlFlowSequence("[a, 'b, c', d]")).toEqual([
      { text: "a", offset: 1 },
      { text: "'b, c'", offset: 4 },
      { text: "d", offset: 12 },
    ]);
  });

  test("keeps an unfinished quoted scalar of a flow sequence", () => {
    expect(splitYamlFlowSequence('[a, "li')).toEqual([
      { text: "a", offset: 1 },
      { text: '"li', offset: 4 },
    ]);
  });

  // Took seconds for a few dozen characters, on every keystroke.
  test("reads a value of many exclamation marks quickly", () => {
    const start = performance.now();
    parseYamlOutline([`message: ${"!".repeat(1000)} x`]);

    expect(performance.now() - start).toBeLessThan(1000);
  });
});
