import type { CompletionResult } from "@codemirror/autocomplete";
import { CompletionContext } from "@codemirror/autocomplete";
import { jinja } from "@codemirror/lang-jinja";
import { yaml } from "@codemirror/lang-yaml";
import { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { HassServices } from "home-assistant-js-websocket";
import { describe, expect, test } from "vitest";
import type { LocalizeFunc } from "../../../../src/common/translations/localize";
import type { ConditionDescriptions } from "../../../../src/data/condition";
import type { TriggerDescriptions } from "../../../../src/data/trigger";
import {
  actionYamlSchema,
  automationYamlSchema,
  conditionYamlSchema,
  performActionYamlSchema,
  scriptYamlSchema,
  triggerYamlSchema,
} from "../../../../src/panels/config/automation/automation-yaml-schema";
import type {
  YamlFieldSchema,
  YamlFieldSchemaMap,
  YamlMappingView,
} from "../../../../src/resources/yaml_field_schema";
import {
  haYamlCompletionSource,
  haYamlLintSource,
} from "../../../../src/resources/yaml_ha_completions";
import en from "../../../../src/translations/en.json";

// These tests protect the schemas against false warnings on valid
// automations and scripts, which would teach people to ignore the linter,
// and check that common mistakes are flagged.

const localize = (() => "") as unknown as LocalizeFunc;

const SERVICES = {
  light: {
    turn_on: {
      name: "Turn on",
      description: "Turns on lights.",
      target: { entity: [{ domain: ["light"] }] },
      fields: {
        brightness: { selector: { number: { min: 0, max: 255 } } },
        flash: { selector: { select: { options: ["short", "long"] } } },
        color_name: { selector: { select: { options: ["lightblue"] } } },
        // Only required in the UI.
        with_default: { required: true, default: 1, selector: { number: {} } },
        flag: { required: true, selector: { boolean: {} } },
        advanced_fields: {
          collapsed: true,
          fields: { transition: { selector: { number: {} } } },
        },
      },
    },
  },
  media_player: {
    play_media: {
      target: { entity: [{ domain: ["media_player"] }] },
      fields: { media: { required: true, selector: { media: {} } } },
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

const lint = (doc: string, schema: YamlFieldSchema = AUTOMATION) =>
  haYamlLintSource({ state: stateFor(doc) } as EditorView, schema).map(
    (diagnostic) => ({
      severity: diagnostic.severity,
      text: doc.slice(diagnostic.from, diagnostic.to),
    })
  );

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

const VALID_AUTOMATION = `
alias: Everything
description: Uses every kind of trigger, condition and action
triggers:
  - trigger: state
    entity_id: light.kitchen
    not_from: unavailable
    for: "00:01:00"
    id: kitchen
    note: Kitchen light
  - platform: sun
    event: sunset
    offset: "-00:30:00"
  - trigger: light.turned_on
    target:
      entity_id: light.kitchen
    options:
      behavior: first
  - trigger: sensor.crossed_threshold
    target:
      entity_id: sensor.temperature
    options:
      threshold:
        type: above
        value:
          active_choice: number
          number: 20
  - trigger: sun
    event: SUNRISE
  - trigger: sun.sunrise
  - trigger: sun.sunrise
    options:
      offset: 5
      offset_type: before
  - trigger: mqtt
    topic: foo
    payload: "on"
    qos: 1
  - trigger: mqtt
    options:
      topic: foo
      encoding: utf-8
  - trigger: event
    event_type: test
    context:
      id: abc
  - trigger: device
    device_id: abc
    domain: zha
    type: remote_button_short_press
    subtype: turn_on
  - trigger: zwave_js.value_updated
    node_id: 5
  - triggers:
      - trigger: tag
        tag_id: abc
        device_id: def
conditions:
  - condition: state
    entity_id: light.kitchen
    state: "on"
  - or:
      - condition: trigger
        id: kitchen
      - "{{ true }}"
  - condition:
      - condition: template
        value_template: "{{ true }}"
  - condition: state
    options:
      entity_id: light.kitchen
      state: "on"
  - condition: light.is_on
    target:
      area_id: kitchen
    options:
      behavior: all
actions:
  - action: light.turn_on
    metadata: {}
    target:
      entity_id: light.kitchen
    data:
      brightness: 100
      transition: 2
      color_name: Light Blue
      flash: >-
        {{ "short" }}
      entity_id: light.hallway
  - service: light.turn_on
    entity_id: light.kitchen
  - action: media_player.play_media
    data:
      media_content_id: abc
      media_content_type: music
      extra: {}
  - action: conversation.process
    data:
      text: Hello
    response_variable: result
  - action: homeassistant.update_entity
    target:
      entity_id: light.kitchen
  - action: homeassistant.update_entity
    target:
      entity_id: light.kitchen
    data:
      area_id: kitchen
  - action: homeassistant.update_entity
    data_template:
      entity_id: light.kitchen
  - wait_template: "{{ true }}"
    timeout: 5
    on_complete:
      - delay: 1
    on_timeout:
      - delay: 1
  - action: script.my_script
    data:
      anything: 1
  - action: custom.not_loaded
    data:
      anything: 1
  - condition: state
    entity_id: light.kitchen
    state: "on"
    continue_on_error: true
  - choose:
      - conditions:
          - condition: template
            value_template: "{{ true }}"
        sequence:
          - delay: 5
    default:
      - stop: Done
  - if:
      - condition: sun
        after: sunset
    then:
      - wait_for_trigger:
          - trigger: homeassistant
            event: start
        timeout: 10
        on_timeout:
          - event: timed_out
            event_data:
              key: value
    else:
      - repeat:
          count: 2
          sequence:
            - parallel:
                - variables:
                    x: 1
                - sequence:
                    - set_conversation_response: Hi
  - enabled: false
    alias: Device action
    device_id: abc
    domain: light
    type: toggle
    entity_id: light.kitchen
mode: queued
max: 5
max_exceeded: WARNING
trace:
  stored_traces: 10
`;

describe("automationYamlSchema", () => {
  test("accepts a valid automation", () => {
    expect(lint(VALID_AUTOMATION)).toEqual([]);
  });

  test("accepts the keys used before triggers and actions were plural", () => {
    expect(
      lint(
        "trigger:\n  - platform: state\n    entity_id: a\naction:\n  - service: light.turn_on"
      )
    ).toEqual([]);
  });

  test("accepts any keys next to a blueprint", () => {
    expect(
      lint(
        "alias: From blueprint\nuse_blueprint:\n  path: motion_light.yaml\n  input:\n    motion_entity: binary_sensor.motion"
      )
    ).toEqual([]);
  });

  test("flags common mistakes", () => {
    expect(
      lint(`triggers:
  - trigger: state
    entitiy_id: light.kitchen
  - trigger: light.turned_on
    options:
      behavior: any
actions:
  - action: light.turn_on
    data:
      brightnes: 100
  - action: homeassistant.restart
    response_variable: result
mode: sometimes
`)
    ).toEqual([
      { severity: "warning", text: "entitiy_id" },
      { severity: "warning", text: "-" },
      { severity: "warning", text: "any" },
      { severity: "warning", text: "brightnes" },
      { severity: "warning", text: "response_variable" },
      { severity: "warning", text: "sometimes" },
    ]);
  });

  test("requires triggers and actions", () => {
    expect(lint("alias: Empty")).toEqual([
      { severity: "warning", text: "alias" },
      { severity: "warning", text: "alias" },
    ]);
  });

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
    expect(lint(`triggers: []\n${doc("false")}`)).toEqual([]);
    expect(lint(`triggers: []\n${doc("true")}`)).toEqual([
      { severity: "warning", text: "data" },
    ]);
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
  test("lint a single trigger, condition and action", () => {
    expect(
      lint(
        "trigger: state\nentity_id: a\ntypo: 1",
        triggerYamlSchema(localize, TRIGGER_DESCRIPTIONS)
      )
    ).toEqual([{ severity: "warning", text: "typo" }]);
    expect(
      lint(
        "not:\n  - condition: sun\n    after: sunrise",
        conditionYamlSchema(localize)
      )
    ).toEqual([]);
    expect(
      lint("delay: 5\ntypo: 1", actionYamlSchema(localize, SERVICES))
    ).toEqual([{ severity: "warning", text: "typo" }]);
  });

  test("lint a script", () => {
    expect(
      lint(
        "alias: Script\nicon: mdi:script\nfields:\n  who:\n    selector:\n      text:\nsequence:\n  - delay: 1\nmode: parallel",
        scriptYamlSchema(localize, SERVICES)
      )
    ).toEqual([]);
  });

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
