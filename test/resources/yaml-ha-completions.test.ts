import type { Completion, CompletionResult } from "@codemirror/autocomplete";
import { CompletionContext } from "@codemirror/autocomplete";
import { jinja } from "@codemirror/lang-jinja";
import { yaml } from "@codemirror/lang-yaml";
import { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { HassEntityState } from "home-assistant-js-websocket";
import { describe, expect, test } from "vitest";
import type { HaYamlCompletionContext } from "../../src/resources/yaml_ha_completions";
import {
  haYamlCompletionSource,
  haYamlHoverSource,
  haYamlLintSource,
  yamlSchemaCompletesValue,
} from "../../src/resources/yaml_ha_completions";
import type {
  YamlFieldSchema,
  YamlFieldSchemaMap,
} from "../../src/resources/yaml_field_schema";
import { allowUnknownFields } from "../../src/resources/yaml_field_schema";

// These tests protect which keys and values the YAML editor offers and flags
// at each level of a document.

const stateFor = (doc: string) =>
  EditorState.create({ doc, extensions: [jinja({ base: yaml() })] });

// The lint and hover sources only read `view.state`.
const viewFor = (doc: string) => ({ state: stateFor(doc) }) as EditorView;

const entity = (
  entityId: string,
  state: string,
  attributes: Record<string, unknown> = {}
) =>
  ({
    entity_id: entityId,
    state,
    attributes,
    context: { id: "", user_id: null, parent_id: null },
    last_changed: "",
    last_updated: "",
  }) as HassEntityState;

const STATES = {
  "light.kitchen": entity("light.kitchen", "on", { brightness: 255 }),
  "switch.fan": entity("switch.fan", "off"),
  "zone.home": entity("zone.home", "0"),
};

const ENTITY_COMPLETIONS: Completion[] = Object.keys(STATES).map(
  (entityId) => ({ label: entityId, apply: entityId })
);

const TRIGGER_FIELDS: YamlFieldSchemaMap = {
  trigger: {
    required: true,
    selector: { select: { options: ["state", "zone"], custom_value: true } },
  },
  alias: { selector: { text: null } },
  platform: { legacy: true },
};

const TRIGGER: YamlFieldSchema = {
  resolveFields: (mapping) => {
    switch (mapping.value("trigger")) {
      case "state":
        return {
          ...TRIGGER_FIELDS,
          entity_id: { required: true, selector: { entity: {} } },
          attribute: { selector: { attribute: null } },
          to: { selector: { state: {} } },
          for: { selector: { duration: null } },
        };
      case "zone":
        return {
          ...TRIGGER_FIELDS,
          zone: { selector: { entity: { filter: { domain: "zone" } } } },
          event: { selector: { select: { options: ["enter", "leave"] } } },
        };
      default:
        return TRIGGER_FIELDS;
    }
  },
};

const SCHEMA: YamlFieldSchema = {
  fields: {
    alias: { selector: { text: null } },
    triggers: { required: true, selector: { trigger: null }, ...TRIGGER },
    mode: {
      selector: {
        select: {
          options: [
            { value: "single", label: "Single" },
            { value: "queued", label: "Queued" },
          ],
        },
      },
    },
    initial_state: { selector: { boolean: null } },
    value_template: { selector: { template: null } },
    trace: { fields: { stored_traces: { selector: { number: null } } } },
    variables: { selector: { object: null } },
    data: { fields: allowUnknownFields({}) },
  },
};

/** Requests completions at the `|` in the document. */
const complete = (
  doc: string,
  extra: Partial<HaYamlCompletionContext> = {}
): CompletionResult | null => {
  const pos = doc.indexOf("|");
  const state = stateFor(doc.slice(0, pos) + doc.slice(pos + 1));
  return haYamlCompletionSource(() => ({
    schema: SCHEMA,
    states: STATES,
    entityCompletions: () => ENTITY_COMPLETIONS,
    ...extra,
  }))(new CompletionContext(state, pos, true)) as CompletionResult | null;
};

const labels = (result: CompletionResult | null) =>
  result?.options.map((option) => option.label);

/** The document after picking the completion with this label. */
const pick = (
  doc: string,
  label: string,
  extra?: Partial<HaYamlCompletionContext>
): string => {
  const pos = doc.indexOf("|");
  const text = doc.slice(0, pos) + doc.slice(pos + 1);
  const result = complete(doc, extra)!;
  const option = result.options.find((o) => o.label === label)!;
  const apply = typeof option.apply === "string" ? option.apply : label;
  return text.slice(0, result.from) + apply + text.slice(result.to ?? pos);
};

describe("haYamlCompletionSource keys", () => {
  test("offers the keys of the mapping at the cursor", () => {
    expect(labels(complete("alias: Test\nmo|"))).toEqual([
      "triggers",
      "mode",
      "initial_state",
      "value_template",
      "trace",
      "variables",
      "data",
    ]);
  });

  test("offers nested keys on an empty indented line", () => {
    expect(labels(complete("trace:\n  |"))).toEqual(["stored_traces"]);
  });

  test("offers the keys of a list item by its type", () => {
    expect(labels(complete("triggers:\n  - trigger: state\n    |"))).toEqual([
      "alias",
      "entity_id",
      "attribute",
      "to",
      "for",
    ]);
  });

  test("offers the keys of a new list item right after the dash", () => {
    expect(labels(complete("triggers:\n  - |"))).toEqual(["trigger", "alias"]);
  });

  test("boosts required keys", () => {
    const result = complete("triggers:\n  - |");
    const trigger = result!.options.find((o) => o.label === "trigger")!;

    expect(trigger.boost).toBeGreaterThan(0);
  });

  test("inserts a list for a key that holds one, indented from the key", () => {
    expect(pick("alias: a\ntri|", "triggers")).toBe(
      "alias: a\ntriggers:\n  - "
    );
  });

  test("inserts a nested mapping for a key that holds one", () => {
    expect(pick("variables: {}\ntra|", "trace")).toBe(
      "variables: {}\ntrace:\n  "
    );
  });

  test("inserts a key and a space for a scalar", () => {
    expect(pick("mo|", "mode")).toBe("mode: ");
  });

  test("offers nothing at the column of the dashes of a list", () => {
    expect(complete("triggers:\n  - trigger: state\n  |")).toBeNull();
  });

  test("takes the other keys into account when typing the first of an item", () => {
    expect(
      labels(complete("triggers:\n  - al|\n    trigger: zone\n    zone: a"))
    ).toEqual(["alias", "event"]);
  });

  test("only replaces the name when editing an existing key", () => {
    expect(pick("mo|de: single", "mode")).toBe("mode: single");
  });
});

describe("haYamlCompletionSource values", () => {
  test("offers the options of a select with their labels", () => {
    expect(complete("mode: |")!.options).toEqual([
      expect.objectContaining({ label: "single", detail: "Single" }),
      expect.objectContaining({ label: "queued", detail: "Queued" }),
    ]);
  });

  test("replaces the whole value being edited", () => {
    expect(pick("mode: si|ngle", "queued")).toBe("mode: queued");
  });

  test("replaces a value with spaces or in quotes as a whole", () => {
    expect(pick("mode: Living| Room # note", "queued")).toBe(
      "mode: queued # note"
    );
    expect(pick('mode: "si|ngle one"', "queued")).toBe('mode: "queued"');
    expect(pick("mode: [si|ngle one, b]", "queued")).toBe("mode: [queued, b]");
  });

  test("offers nothing in front of another value", () => {
    expect(complete('mode: |"single"')).toBeNull();
    expect(complete("mode: |[single]")).toBeNull();
  });

  test("offers booleans, but not inside quotes", () => {
    expect(labels(complete("initial_state: |"))).toEqual(["true", "false"]);
    expect(complete('initial_state: "|')).toBeNull();
  });

  test("offers the entities that pass the filter of the selector", () => {
    expect(
      labels(complete("triggers:\n  - trigger: zone\n    zone: |"))
    ).toEqual(["zone.home"]);
  });

  test("offers the states of the entity next to the value", () => {
    const result = complete(
      "triggers:\n  - trigger: state\n    entity_id: switch.fan\n    to: |",
      { language: "en" }
    );

    expect(labels(result)).toEqual(expect.arrayContaining(["on", "off"]));
  });

  // Home Assistant only takes strings here, a plain `on` is a boolean in YAML.
  test("quotes a state that YAML would not read as a string", () => {
    const doc = (value: string) =>
      `triggers:\n  - trigger: state\n    entity_id: switch.fan\n    to: ${value}`;

    expect(pick(doc("|"), "on", { language: "en" })).toBe(doc('"on"'));
    expect(pick(doc('"|"'), "on", { language: "en" })).toBe(doc('"on"'));
    expect(pick(doc("[|"), "off", { language: "en" })).toBe(doc('["off"'));
    expect(pick(doc("|"), "unavailable", { language: "en" })).toBe(
      doc("unavailable")
    );
  });

  test("offers the attributes of the entity next to the value", () => {
    const result = complete(
      "triggers:\n  - trigger: state\n    entity_id: light.kitchen\n    attribute: |"
    );

    expect(labels(result)).toEqual(["brightness"]);
  });

  test("completes the item being typed in a flow sequence", () => {
    const doc = "triggers:\n  - trigger: zone\n    event: [enter, l|";

    expect(complete(doc)!.from).toBe(doc.indexOf("|") - 1);
  });

  test("wraps a template in quotes unless it is already quoted", () => {
    expect(labels(complete("value_template: |"))).toEqual([
      '"{{ }}"',
      '"{% %}"',
    ]);
    expect(labels(complete('value_template: "|'))).toEqual(["{{ }}", "{% %}"]);
  });

  test("stays out of templates, comments and block scalars", () => {
    expect(complete('value_template: "{{ |')).toBeNull();
    expect(complete("mode: single # |")).toBeNull();
    expect(complete("value_template: >\n  |")).toBeNull();
  });

  test("offers nothing without a schema", () => {
    expect(complete("mo|", { schema: undefined })).toBeNull();
  });
});

describe("yamlSchemaCompletesValue", () => {
  const completesValue = (doc: string) => {
    const pos = doc.indexOf("|");
    return yamlSchemaCompletesValue(
      stateFor(doc.slice(0, pos) + doc.slice(pos + 1)),
      pos,
      SCHEMA
    );
  };

  test("is true for a field with values to complete", () => {
    expect(
      completesValue("triggers:\n  - trigger: state\n    entity_id: li|")
    ).toBe(true);
  });

  // The editor offers entities there instead.
  test("is false where the schema has no values to offer", () => {
    expect(completesValue("data:\n  entity_id: li|")).toBe(false);
    expect(completesValue("variables: li|")).toBe(false);
    expect(completesValue("mode: { entity_id: li|")).toBe(false);
  });
});

describe("haYamlLintSource", () => {
  const lint = (doc: string) =>
    haYamlLintSource(viewFor(doc), SCHEMA).map((diagnostic) => ({
      severity: diagnostic.severity,
      text: doc.slice(diagnostic.from, diagnostic.to),
      message: diagnostic.message,
    }));

  test("accepts a document that matches the schema", () => {
    expect(
      lint(
        "triggers:\n  - trigger: state\n    entity_id: light.kitchen\nmode: single\n"
      )
    ).toEqual([]);
  });

  test("warns about keys the schema doesn't know, at any depth", () => {
    expect(
      lint("triggers:\n  - trigger: state\n    entity_id: a\n    too: on")
    ).toEqual([expect.objectContaining({ severity: "warning", text: "too" })]);
  });

  test("allows any key where the schema says so", () => {
    expect(lint("triggers: []\ndata:\n  anything: 1")).toEqual([]);
  });

  test("reports a missing required key at the key or item holding it", () => {
    expect(lint("triggers:\n  - trigger: state\n    for: 5")).toEqual([
      expect.objectContaining({ severity: "warning", text: "-" }),
    ]);
    expect(lint("alias: Test")).toEqual([
      expect.objectContaining({ severity: "warning", text: "alias" }),
    ]);
  });

  test("accepts any keys, and misses none, next to a merge key", () => {
    expect(lint("triggers:\n  - <<: *base\n    for: 5\nmode: single")).toEqual(
      []
    );
  });

  test("accepts legacy keys", () => {
    expect(
      lint("triggers:\n  - trigger: state\n    entity_id: a\n    platform: x")
    ).toEqual([]);
  });

  test("warns about values that are not an option of a select", () => {
    expect(lint("triggers: []\nmode: singel")).toEqual([
      expect.objectContaining({ severity: "warning", text: "singel" }),
    ]);
    expect(
      lint("triggers:\n  - trigger: zone\n    event: [enter, leeve]")
    ).toEqual([expect.objectContaining({ text: "leeve" })]);
  });

  test("accepts templates, and any value of a select with custom values", () => {
    expect(
      lint("triggers:\n  - trigger: custom.trigger\nmode: \"{{ 'single' }}\"")
    ).toEqual([]);
  });

  test("localizes its messages", () => {
    const [diagnostic] = haYamlLintSource(
      viewFor("triggers: []\nnot_a_field: 1"),
      SCHEMA,
      ((key: string, values?: Record<string, string>) =>
        `${key}|${values?.field}`) as never
    );

    expect(diagnostic.message).toBe(
      "ui.components.yaml-editor.schema.unknown_field|not_a_field"
    );
  });
});

describe("haYamlHoverSource", () => {
  test("describes the key under the pointer", () => {
    const doc = "triggers:\n  - trigger: state\n    entity_id: light.kitchen";
    const keyFrom = doc.indexOf("entity_id");

    expect(
      haYamlHoverSource(viewFor(doc), keyFrom + 2, { schema: SCHEMA })
    ).toMatchObject({ pos: keyFrom, end: keyFrom + "entity_id".length });
  });

  test("shows nothing for a key the schema doesn't know", () => {
    expect(
      haYamlHoverSource(viewFor("unknown: 1"), 2, { schema: SCHEMA })
    ).toBeNull();
  });
});
