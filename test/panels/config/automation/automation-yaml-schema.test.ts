import type { CompletionResult } from "@codemirror/autocomplete";
import { CompletionContext } from "@codemirror/autocomplete";
import { jinja } from "@codemirror/lang-jinja";
import { yaml } from "@codemirror/lang-yaml";
import { EditorState } from "@codemirror/state";
import type { HassServices } from "home-assistant-js-websocket";
import { describe, expect, test } from "vitest";
import type { LocalizeFunc } from "../../../../src/common/translations/localize";
import type { ConditionDescriptions } from "../../../../src/data/condition";
import type { TriggerDescriptions } from "../../../../src/data/trigger";
import {
  automationYamlSchema,
  performActionYamlSchema,
  scriptYamlSchema,
} from "../../../../src/panels/config/automation/automation-yaml-schema";
import type {
  YamlFieldSchema,
  YamlFieldSchemaMap,
  YamlMappingView,
} from "../../../../src/resources/yaml_field_schema";
import { haYamlCompletionSource } from "../../../../src/resources/yaml_ha_completions";
import en from "../../../../src/translations/en.json";

// These tests protect which keys and values the schemas offer, and that every
// built-in field is described.

const localize = (() => "") as unknown as LocalizeFunc;

const SERVICES = {
  light: {
    turn_on: {
      name: "Turn on",
      description: "Turns on lights.",
      target: { entity: [{ domain: ["light"] }] },
      fields: {
        brightness: { selector: { number: { min: 0, max: 255 } } },
        advanced_fields: {
          collapsed: true,
          fields: { transition: { selector: { number: {} } } },
        },
      },
    },
  },
  conversation: {
    process: {
      fields: { text: { required: true, selector: { text: {} } } },
      response: { optional: true },
    },
  },
  homeassistant: {
    restart: { fields: {} },
    update_entity: {
      fields: {
        entity_id: {
          required: true,
          selector: { entity: { multiple: true } },
        },
      },
    },
  },
  test: {
    conditional: {
      fields: {
        custom: { selector: { boolean: {} } },
        level: {
          required: true,
          selector: { number: {} },
          visible: { field: "custom", value: true },
        },
      },
    },
  },
  script: {
    my_script: { fields: { who: { selector: { text: {} } } } },
  },
} as unknown as HassServices;

const TRIGGER_DESCRIPTIONS: TriggerDescriptions = {
  mqtt: {
    fields: {
      topic: { required: true, selector: { text: {} } },
      payload: { selector: { text: {} } },
    },
  },
  "sun.sunrise": {
    fields: {
      offset: { required: true, default: 0, selector: { duration: {} } },
    },
  },
  "light.turned_on": {
    target: { entity: [{ domain: ["light"] }] },
    fields: {
      behavior: {
        required: true,
        selector: { automation_behavior: { mode: "trigger" } },
      },
    },
  },
  "sensor.crossed_threshold": {
    target: { entity: [{ domain: ["sensor"] }] },
    fields: {
      threshold: {
        required: true,
        selector: { numeric_threshold: { mode: "crossed" } },
      },
    },
  },
};

const CONDITION_DESCRIPTIONS: ConditionDescriptions = {
  "light.is_on": {
    target: { entity: [{ domain: ["light"] }] },
    fields: {
      behavior: { selector: { automation_behavior: { mode: "condition" } } },
    },
  },
};

const AUTOMATION = automationYamlSchema(
  localize,
  SERVICES,
  TRIGGER_DESCRIPTIONS,
  CONDITION_DESCRIPTIONS
);

const stateFor = (doc: string) =>
  EditorState.create({ doc, extensions: [jinja({ base: yaml() })] });

/** Requests completions at the `|` in the document. */
const complete = (
  doc: string,
  schema: YamlFieldSchema = AUTOMATION
): CompletionResult | null => {
  const pos = doc.indexOf("|");
  const state = stateFor(doc.slice(0, pos) + doc.slice(pos + 1));
  return haYamlCompletionSource(() => ({ schema, localize }))(
    new CompletionContext(state, pos, true)
  ) as CompletionResult | null;
};

const labels = (result: CompletionResult | null) =>
  result?.options.map((option) => option.label);

describe("automationYamlSchema", () => {
  test("offers every type of action for a new action", () => {
    expect(labels(complete("triggers: []\nactions:\n  - |"))).toEqual(
      expect.arrayContaining([
        "action",
        "delay",
        "wait_template",
        "wait_for_trigger",
        "event",
        "repeat",
        "choose",
        "if",
        "variables",
        "stop",
        "sequence",
        "parallel",
        "set_conversation_response",
        "condition",
        "device_id",
        "alias",
        "enabled",
        "continue_on_error",
      ])
    );
  });

  test("offers the actions of the backend as values of action", () => {
    const result = complete("actions:\n  - action: |");

    expect(result!.options).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: "light.turn_on", detail: "Turn on" }),
        expect.objectContaining({ label: "conversation.process" }),
      ])
    );
  });

  test("offers the fields of an action, including those of its sections", () => {
    expect(
      labels(
        complete("actions:\n  - action: light.turn_on\n    data:\n      |")
      )
    ).toEqual(
      expect.arrayContaining(["brightness", "transition", "entity_id"])
    );
  });

  test("leaves out target and response for actions without them", () => {
    const keys = labels(
      complete("actions:\n  - action: homeassistant.restart\n    |")
    );

    expect(keys).not.toContain("target");
    expect(keys).not.toContain("response_variable");
    expect(keys).not.toContain("metadata");
  });

  test("follows the conditional visibility of fields", () => {
    const doc = (custom: string) =>
      `actions:\n  - action: test.conditional\n    data:\n      custom: ${custom}\n      `;

    expect(complete(`${doc("false")}|`)).toBeNull();
    expect(labels(complete(`${doc("true")}|`))).toContain("level");
  });

  test("offers the declared fields of a script", () => {
    expect(
      labels(
        complete("actions:\n  - action: script.my_script\n    data:\n      |")
      )
    ).toEqual(["who"]);
  });

  test("offers target IDs in the data only for actions with a target", () => {
    expect(
      labels(
        complete(
          "actions:\n  - action: conversation.process\n    data:\n      |"
        )
      )
    ).toEqual(["text"]);
  });

  // MQTT describes only some of the fields it takes.
  test("offers the fields of a built-in trigger, also in options", () => {
    expect(labels(complete("triggers:\n  - trigger: mqtt\n    |"))).toEqual(
      expect.arrayContaining(["topic", "payload", "qos"])
    );
    expect(
      labels(complete("triggers:\n  - trigger: mqtt\n    options:\n      |"))
    ).toEqual(expect.arrayContaining(["topic", "payload", "qos"]));
  });

  test("offers the keys of a numeric threshold", () => {
    expect(
      labels(
        complete(
          "triggers:\n  - trigger: sensor.crossed_threshold\n    options:\n      threshold:\n        |"
        )
      )
    ).toEqual(["type", "value", "value_min", "value_max"]);
  });

  test("offers the behaviors of a trigger", () => {
    expect(
      labels(
        complete(
          "triggers:\n  - trigger: light.turned_on\n    options:\n      behavior: |"
        )
      )
    ).toEqual(["each", "first", "all"]);
  });
});

describe("row schemas", () => {
  test("leave the response to the developer tools", () => {
    const keys = labels(
      complete(
        "action: conversation.process\n|",
        performActionYamlSchema(localize, SERVICES)
      )
    );

    expect(keys).toContain("data");
    expect(keys).not.toContain("response_variable");
  });
});

describe("descriptions", () => {
  const view = (values: Record<string, string> = {}): YamlMappingView => ({
    keys: Object.keys(values),
    value: (key) => values[key],
  });

  // A mapping of each type, to reach the fields of every type.
  const MAPPINGS = [
    {},
    { platform: "state" },
    { triggers: "" },
    { use_blueprint: "" },
    { action: "light.turn_on" },
    { service: "light.turn_on" },
    { action: "conversation.process" },
    { condition: "and" },
    { and: "" },
    ...[
      "calendar",
      "conversation",
      "device",
      "event",
      "geo_location",
      "homeassistant",
      "mqtt",
      "numeric_state",
      "persistent_notification",
      "state",
      "sun",
      "tag",
      "template",
      "time",
      "time_pattern",
      "trigger",
      "webhook",
      "zone",
      "light.turned_on",
      "sensor.crossed_threshold",
    ].map((type) => ({ trigger: type })),
    ...[
      "device",
      "numeric_state",
      "state",
      "sun",
      "template",
      "time",
      "trigger",
      "zone",
      "light.is_on",
    ].map((type) => ({ condition: type })),
    ...[
      "delay",
      "wait_template",
      "wait_for_trigger",
      "event",
      "device_id",
      "repeat",
      "choose",
      "if",
      "variables",
      "stop",
      "sequence",
      "parallel",
      "set_conversation_response",
    ].map((key) => ({ [key]: "" })),
  ].map(view);

  const collect = (schemas: YamlFieldSchema[]): Set<string> => {
    const keys = new Set<string>();
    const seen = new Set<YamlFieldSchemaMap>();
    const visit = (field: YamlFieldSchema) => {
      const maps = [
        field.fields,
        ...(field.resolveFields ? MAPPINGS.map(field.resolveFields) : []),
      ];
      for (const map of maps) {
        if (!map || seen.has(map)) continue;
        seen.add(map);
        for (const child of Object.values(map)) {
          if (child.descriptionKey) keys.add(child.descriptionKey);
          visit(child);
        }
      }
    };
    schemas.forEach(visit);
    return keys;
  };

  const translate = (key: string): string | undefined => {
    let value: unknown = en;
    for (const part of key.split(".")) {
      value = (value as Record<string, unknown> | undefined)?.[part];
    }
    if (typeof value !== "string") return undefined;
    const reference = /^\[%key:(.+)%\]$/.exec(value);
    return reference ? translate(reference[1].replace(/::/g, ".")) : value;
  };

  test("every built-in field has a description", () => {
    const keys = [
      ...collect([AUTOMATION, scriptYamlSchema(localize, SERVICES)]),
    ].filter((key) => !key.startsWith("component."));

    expect(keys.length).toBeGreaterThan(150);
    expect(keys.filter((key) => !translate(key))).toEqual([]);
  });
});
