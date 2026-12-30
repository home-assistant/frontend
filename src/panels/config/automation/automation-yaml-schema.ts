/**
 * YAML field schemas of automations, scripts and their triggers, conditions
 * and actions. The YAML editor uses them for completions, hover tooltips and
 * linting.
 *
 * The schemas combine static descriptions of the built-in types with the
 * trigger, condition and action descriptions the backend sends. They don't
 * import any editor element, so the developer tools can use them without
 * loading the automation editor.
 */

import type { HassService, HassServices } from "home-assistant-js-websocket";
import memoizeOne from "memoize-one";
import { computeDomain } from "../../../common/entity/compute_domain";
import { computeObjectId } from "../../../common/entity/compute_object_id";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../common/translations/localize";
import type {
  ConditionDescription,
  ConditionDescriptions,
} from "../../../data/condition";
import type { FieldWithVisibility } from "../../../data/field_visibility";
import { getHiddenFieldKeys } from "../../../data/field_visibility";
import type { Action } from "../../../data/script";
import { getActionType, MODES } from "../../../data/script";
import type {
  EntitySelector,
  SelectOption,
  SelectSelector,
  Selector,
  TargetSelector,
} from "../../../data/selector";
import {
  AUTOMATION_CONDITION_BEHAVIORS,
  AUTOMATION_TRIGGER_BEHAVIORS,
} from "../../../data/selector";
import { getServiceFlatFields } from "../../../data/service";
import type {
  TriggerDescription,
  TriggerDescriptions,
} from "../../../data/trigger";
import type {
  YamlFieldSchema,
  YamlFieldSchemaMap,
  YamlMappingView,
} from "../../../resources/yaml_field_schema";
import {
  allowUnknownFields,
  hasAllowUnknownFields,
} from "../../../resources/yaml_field_schema";

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

const PREFIX = "ui.panel.config.automation.editor.yaml_schema";

/**
 * A translation key under `PREFIX`, without the prefix. The description keys
 * are listed by hand: `LocalizeKeys` folds them into its pattern for keys
 * like `ui.panel.config.<page>.description`.
 */
type SchemaKey =
  | (LocalizeKeys extends infer Key
      ? Key extends `${typeof PREFIX}.${infer Rest}`
        ? Rest
        : never
      : never)
  | "automation.description"
  | "script.description";

type FieldOptions = Omit<YamlFieldSchema, "descriptionKey" | "selector">;

const field = (
  key: SchemaKey,
  selector?: Selector,
  options?: FieldOptions
): YamlFieldSchema => ({
  descriptionKey: `${PREFIX}.${key}` as LocalizeKeys,
  selector,
  ...options,
});

type FieldResolver = (mapping: YamlMappingView) => YamlFieldSchemaMap;

/** Copies a map with extra fields, keeping whether it allows unknown keys. */
const extendFields = (
  fields: YamlFieldSchemaMap,
  extra: YamlFieldSchemaMap
): YamlFieldSchemaMap => {
  const result = { ...fields, ...extra };
  return hasAllowUnknownFields(fields) ? allowUnknownFields(result) : result;
};

/** A value of a record by key, ignoring keys of the object prototype. */
const own = <T>(
  record: Readonly<Record<string, T>> | undefined,
  key: string
): T | undefined =>
  record && Object.prototype.hasOwnProperty.call(record, key)
    ? record[key]
    : undefined;

const typeOf = (mapping: YamlMappingView, key: string): string | undefined => {
  const value = mapping.value(key);
  return typeof value === "string" && value ? value : undefined;
};

const TEXT: Selector = { text: null };
const MULTILINE_TEXT: Selector = { text: { multiline: true } };
const TEMPLATE: Selector = { template: null };
const BOOLEAN: Selector = { boolean: null };
const NUMBER: Selector = { number: null };
const DURATION: Selector = { duration: null };
const TIME: Selector = { time: null };
const OBJECT: Selector = { object: null };
const ENTITY: Selector = { entity: null };
const ENTITIES: Selector = { entity: { multiple: true } };
const ZONE: Selector = { entity: { filter: { domain: "zone" } } };
const DEVICE: Selector = { device: null };
const ATTRIBUTE: Selector = { attribute: null };
const STATES: Selector = { state: { multiple: true } };
const TRIGGERS: Selector = { trigger: null };
const CONDITIONS: Selector = { condition: null };
const ACTIONS: Selector = { action: null };

const select = (
  options: readonly string[] | readonly SelectOption[],
  config?: Omit<NonNullable<SelectSelector["select"]>, "options">
): Selector => ({ select: { options, ...config } });

const WEEKDAYS = select(["mon", "tue", "wed", "thu", "fri", "sat", "sun"], {
  multiple: true,
});

const ENTER_LEAVE = select(["enter", "leave"]);

const SUN_EVENTS = select(["sunrise", "sunset"]);

/** The domain and name of a trigger or condition type, like `sun.sunrise`. */
const splitType = (type: string): [domain: string, name: string] =>
  type.includes(".")
    ? [computeDomain(type), computeObjectId(type)]
    : [type, "_"];

/**
 * Options of a type select, labeled with their translated name. `keys`
 * gives the translation keys of the name and description of a type.
 */
const typeOptions = (
  types: readonly string[],
  keys: (type: string) => [label: string, description: string],
  localize: LocalizeFunc
): SelectOption[] =>
  types.map((type) => {
    const [label, description] = keys(type);
    return {
      value: type,
      label: localize(label as LocalizeKeys) || undefined,
      description: localize(description as LocalizeKeys) || undefined,
    };
  });

// ---------------------------------------------------------------------------
// Targets and fields of backend descriptions
// ---------------------------------------------------------------------------

type DescriptionTarget = TargetSelector["target"];

const targetIdFields = (target?: DescriptionTarget): YamlFieldSchemaMap => ({
  entity_id: field("target.entity_id", {
    entity: {
      multiple: true,
      filter: target?.entity as NonNullable<EntitySelector["entity"]>["filter"],
    },
  }),
  device_id: field("target.device_id", {
    device: { multiple: true, filter: target?.device },
  }),
  area_id: field("target.area_id", { area: { multiple: true } }),
  floor_id: field("target.floor_id", { floor: { multiple: true } }),
  label_id: field("target.label_id", { label: { multiple: true } }),
});

const targetFields = (target?: DescriptionTarget): YamlFieldSchemaMap => {
  const ids = targetIdFields(target);
  return {
    ...ids,
    exclude: field("target.exclude", undefined, { fields: ids }),
  };
};

const THRESHOLD_ENTRY_FIELDS: YamlFieldSchemaMap = {
  active_choice: field(
    "numeric_threshold.active_choice",
    select(["number", "entity"])
  ),
  number: field("numeric_threshold.number", NUMBER),
  entity: field("numeric_threshold.entity", ENTITY),
  unit_of_measurement: field("numeric_threshold.unit_of_measurement", TEXT),
};

const NUMERIC_THRESHOLD_FIELDS: YamlFieldSchemaMap = {
  type: field(
    "numeric_threshold.type",
    select(["above", "below", "between", "outside", "any"])
  ),
  value: field("numeric_threshold.value", OBJECT, {
    fields: THRESHOLD_ENTRY_FIELDS,
  }),
  value_min: field("numeric_threshold.value_min", OBJECT, {
    fields: THRESHOLD_ENTRY_FIELDS,
  }),
  value_max: field("numeric_threshold.value_max", OBJECT, {
    fields: THRESHOLD_ENTRY_FIELDS,
  }),
};

interface DescriptionField extends FieldWithVisibility {
  example?: unknown;
  description?: string;
}

/**
 * Turns selectors the YAML editor can't complete into ones it can: the
 * options of a behavior, and the keys of a numeric threshold.
 */
const yamlSelector = (
  selector: Selector | undefined,
  domain: string,
  localize: LocalizeFunc
): Pick<YamlFieldSchema, "selector" | "fields"> => {
  if (!selector) {
    return {};
  }
  if ("automation_behavior" in selector) {
    return {
      selector: select(
        selector.automation_behavior?.mode === "condition"
          ? AUTOMATION_CONDITION_BEHAVIORS
          : AUTOMATION_TRIGGER_BEHAVIORS
      ),
    };
  }
  if ("numeric_threshold" in selector) {
    return { selector: OBJECT, fields: NUMERIC_THRESHOLD_FIELDS };
  }
  if ("select" in selector && selector.select?.translation_key) {
    const { options, translation_key: translationKey } = selector.select;
    return {
      selector: {
        select: {
          ...selector.select,
          options: (options as readonly (string | SelectOption)[]).map(
            (option) =>
              typeof option === "string"
                ? {
                    value: option,
                    label:
                      localize(
                        `component.${domain}.selector.${translationKey}.options.${option}`
                      ) || undefined,
                  }
                : option
          ),
        },
      },
    };
  }
  return { selector };
};

/**
 * Whether a field must be written. The UI always sets required fields with a
 * default and required booleans, which Home Assistant itself does not ask for.
 */
const isRequired = ({ required, selector, ...rest }: DescriptionField) =>
  !!required &&
  rest.default === undefined &&
  !(selector && "boolean" in selector);

const descriptionField = (
  descriptionField_: DescriptionField,
  descriptionKey: LocalizeKeys,
  domain: string,
  localize: LocalizeFunc
): YamlFieldSchema => ({
  descriptionKey,
  description: descriptionField_.description,
  required: isRequired(descriptionField_),
  example: descriptionField_.example,
  default: descriptionField_.default,
  ...yamlSelector(descriptionField_.selector, domain, localize),
});

/** A value from the document, with the type its selector gives it. */
const typedValue = (
  value: string | string[] | undefined,
  selector: Selector | undefined
): unknown => {
  if (typeof value !== "string" || !selector) {
    return value;
  }
  if ("boolean" in selector) {
    return /^(?:true|yes|on)$/i.test(value)
      ? true
      : /^(?:false|no|off)$/i.test(value)
        ? false
        : value;
  }
  if ("number" in selector) {
    return value && !isNaN(Number(value)) ? Number(value) : value;
  }
  return value;
};

/**
 * The keys of a mapping described by the backend. Keys that are hidden by the
 * values of others are accepted, but neither offered nor required.
 */
const visibleFields = (
  descriptions: [string, DescriptionField][],
  fields: YamlFieldSchemaMap
): Pick<YamlFieldSchema, "fields" | "resolveFields"> => {
  if (descriptions.every(([, { visible }]) => visible === undefined)) {
    return { fields };
  }
  return {
    fields,
    resolveFields: (mapping) => {
      const data = Object.fromEntries(
        mapping.keys.map((key) => [
          key,
          // A key without a readable value holds a mapping.
          typedValue(mapping.value(key), own(fields, key)?.selector) ?? {},
        ])
      );
      const result = extendFields(fields, {});
      getHiddenFieldKeys(descriptions, data).forEach((key) => {
        result[key] = { ...fields[key], required: false, legacy: true };
      });
      return result;
    },
  };
};

/** The fields of a trigger or condition the backend describes. */
const platformFields = (
  kind: "trigger" | "condition",
  type: string,
  description: TriggerDescription | ConditionDescription,
  localize: LocalizeFunc
): YamlFieldSchemaMap => {
  const [domain, name] = splitType(type);
  const fields: YamlFieldSchemaMap = {};
  if (description.target) {
    fields.target = field(
      `${kind}.target`,
      { target: description.target },
      { fields: targetFields(description.target) }
    );
  }
  const options = Object.entries(description.fields) as [
    string,
    DescriptionField,
  ][];
  if (options.length) {
    const hidden = getHiddenFieldKeys(options, undefined);
    fields.options = field(`${kind}.options`, undefined, {
      required: options.some(
        ([key, option]) => isRequired(option) && !hidden.has(key)
      ),
      ...visibleFields(
        options,
        Object.fromEntries(
          options.map(([key, option]) => [
            key,
            descriptionField(
              option,
              `component.${domain}.${kind}s.${name}.fields.${key}.description`,
              domain,
              localize
            ),
          ])
        )
      ),
    });
  }
  if (
    kind === "trigger" &&
    (domain === "sun" || domain === "calendar") &&
    fields.options?.fields?.offset
  ) {
    // Replaced by the sign of the offset, and no longer described.
    fields.options.fields.offset_type = { legacy: true };
  }
  return fields;
};

/**
 * The fields of a built-in trigger or condition. They go next to its type, or
 * all of them in `options`.
 */
const builtInFields = (
  kind: "trigger" | "condition",
  fields: YamlFieldSchemaMap,
  inOptions: boolean
): YamlFieldSchemaMap =>
  inOptions
    ? { options: field(`${kind}.options`, undefined, { fields }) }
    : fields;

// ---------------------------------------------------------------------------
// Triggers
// ---------------------------------------------------------------------------

const BUILT_IN_TRIGGER_FIELDS: Record<string, YamlFieldSchemaMap> = {
  calendar: {
    entity_id: field(
      "triggers.calendar.entity_id",
      { entity: { filter: { domain: "calendar" } } },
      { required: true }
    ),
    event: field("triggers.calendar.event", select(["start", "end"])),
    offset: field("triggers.calendar.offset", TEXT),
  },
  conversation: {
    command: field("triggers.conversation.command", TEXT, { required: true }),
  },
  device: {
    device_id: field("triggers.device.device_id", DEVICE, { required: true }),
    domain: field("triggers.device.domain", TEXT, { required: true }),
    type: field("triggers.device.type", TEXT),
  },
  event: {
    event_type: field("triggers.event.event_type", TEXT, { required: true }),
    event_data: field("triggers.event.event_data", OBJECT),
    context: field("triggers.event.context", undefined, {
      fields: {
        user_id: field("triggers.event.user_id", TEXT),
        parent_id: field("triggers.event.parent_id", TEXT),
        id: field("triggers.event.context_id", TEXT),
      },
    }),
  },
  geo_location: {
    source: field("triggers.geo_location.source", TEXT, { required: true }),
    zone: field("triggers.geo_location.zone", ZONE, { required: true }),
    event: field("triggers.geo_location.event", ENTER_LEAVE),
  },
  homeassistant: {
    event: field(
      "triggers.homeassistant.event",
      select(["start", "shutdown"]),
      {
        required: true,
      }
    ),
  },
  mqtt: {
    topic: field("triggers.mqtt.topic", TEXT, { required: true }),
    payload: field("triggers.mqtt.payload", TEXT),
    value_template: field("triggers.mqtt.value_template", TEMPLATE),
    encoding: field("triggers.mqtt.encoding", TEXT),
    qos: field("triggers.mqtt.qos", select(["0", "1", "2"])),
  },
  numeric_state: {
    entity_id: field("triggers.numeric_state.entity_id", ENTITIES, {
      required: true,
    }),
    attribute: field("triggers.numeric_state.attribute", ATTRIBUTE),
    value_template: field("triggers.numeric_state.value_template", TEMPLATE),
    above: field("triggers.numeric_state.above", NUMBER),
    below: field("triggers.numeric_state.below", NUMBER),
    for: field("triggers.numeric_state.for", DURATION),
  },
  persistent_notification: {
    notification_id: field(
      "triggers.persistent_notification.notification_id",
      TEXT
    ),
    update_type: field(
      "triggers.persistent_notification.update_type",
      select(["added", "removed", "current", "updated"], { multiple: true })
    ),
  },
  state: {
    entity_id: field("triggers.state.entity_id", ENTITIES, { required: true }),
    attribute: field("triggers.state.attribute", ATTRIBUTE),
    from: field("triggers.state.from", STATES),
    to: field("triggers.state.to", STATES),
    not_from: field("triggers.state.not_from", STATES),
    not_to: field("triggers.state.not_to", STATES),
    for: field("triggers.state.for", DURATION),
  },
  sun: {
    event: field("triggers.sun.event", SUN_EVENTS, {
      required: true,
      ignoreCase: true,
    }),
    offset: field("triggers.sun.offset", TEXT),
  },
  tag: {
    tag_id: field("triggers.tag.tag_id", TEXT, { required: true }),
    device_id: field("triggers.tag.device_id", {
      device: { multiple: true },
    }),
  },
  template: {
    value_template: field("triggers.template.value_template", TEMPLATE, {
      required: true,
    }),
    for: field("triggers.template.for", DURATION),
  },
  time: {
    at: field("triggers.time.at", TIME, { required: true }),
    weekday: field("triggers.time.weekday", WEEKDAYS),
  },
  time_pattern: {
    hours: field("triggers.time_pattern.hours", TEXT),
    minutes: field("triggers.time_pattern.minutes", TEXT),
    seconds: field("triggers.time_pattern.seconds", TEXT),
  },
  webhook: {
    webhook_id: field("triggers.webhook.webhook_id", TEXT, { required: true }),
    allowed_methods: field(
      "triggers.webhook.allowed_methods",
      select(["GET", "HEAD", "POST", "PUT"], { multiple: true }),
      { ignoreCase: true }
    ),
    local_only: field("triggers.webhook.local_only", BOOLEAN),
  },
  zone: {
    entity_id: field("triggers.zone.entity_id", ENTITIES, { required: true }),
    zone: field("triggers.zone.zone", ZONE, { required: true }),
    event: field("triggers.zone.event", ENTER_LEAVE),
  },
};

// Device triggers take fields that depend on the integration.
const OPEN_TRIGGER_TYPES = new Set(["device"]);

const triggerResolver = memoizeOne(
  (localize: LocalizeFunc, descriptions?: TriggerDescriptions) => {
    const types = [
      ...Object.keys(BUILT_IN_TRIGGER_FIELDS).filter(
        (type) => !own(descriptions, type)
      ),
      ...Object.keys(descriptions ?? {}),
    ];
    const typeSelector = select(
      typeOptions(
        types,
        (type) => {
          if (own(descriptions, type)) {
            const [domain, name] = splitType(type);
            return [
              `component.${domain}.triggers.${name}.name`,
              `component.${domain}.triggers.${name}.description`,
            ];
          }
          const key = `ui.panel.config.automation.editor.triggers.type.${type}`;
          return [`${key}.label`, `${key}.description.picker`];
        },
        localize
      ),
      // Integrations can provide triggers without describing them.
      { custom_value: true }
    );

    const base: YamlFieldSchemaMap = {
      trigger: field("trigger.trigger", typeSelector, { required: true }),
      id: field("trigger.id", TEXT),
      alias: field("trigger.alias", TEXT),
      note: field("trigger.note", MULTILINE_TEXT),
      enabled: field("trigger.enabled", BOOLEAN),
      variables: field("trigger.variables", OBJECT),
    };
    const { trigger: _trigger, ...legacyBase } = base;
    legacyBase.platform = field("trigger.platform", typeSelector, {
      required: true,
      legacy: true,
    });

    const cache = new Map<string, YamlFieldSchemaMap>();

    const fieldsOfType = (
      type: string | undefined,
      legacy: boolean,
      inOptions: boolean
    ): YamlFieldSchemaMap => {
      const cacheKey = `${legacy}:${inOptions}:${type ?? ""}`;
      const cached = cache.get(cacheKey);
      if (cached) {
        return cached;
      }
      const common = legacy ? legacyBase : base;
      const description = type ? own(descriptions, type) : undefined;
      const builtIn = type ? own(BUILT_IN_TRIGGER_FIELDS, type) : undefined;
      let fields: YamlFieldSchemaMap;
      if (!type) {
        fields = common;
      } else if (builtIn) {
        // Also when it is described: MQTT describes only some of its fields.
        fields = {
          ...common,
          ...builtInFields("trigger", builtIn, inOptions),
        };
        if (OPEN_TRIGGER_TYPES.has(type)) {
          allowUnknownFields(fields);
        }
      } else if (description) {
        fields = {
          ...common,
          ...platformFields("trigger", type, description, localize),
        };
      } else {
        // A trigger the frontend doesn't know, such as one of an
        // integration that is not loaded.
        fields = allowUnknownFields({ ...common });
      }
      cache.set(cacheKey, fields);
      return fields;
    };

    const listFields: YamlFieldSchemaMap = allowUnknownFields({});

    const resolve: FieldResolver = (mapping) => {
      const keys = mapping.keys;
      const inOptions = keys.includes("options");
      if (!keys.includes("trigger") && keys.includes("platform")) {
        return fieldsOfType(typeOf(mapping, "platform"), true, inOptions);
      }
      if (!keys.includes("trigger") && keys.includes("triggers")) {
        return listFields;
      }
      return fieldsOfType(typeOf(mapping, "trigger"), false, inOptions);
    };

    listFields.triggers = field("trigger.triggers", TRIGGERS, {
      required: true,
      resolveFields: resolve,
    });

    return resolve;
  }
);

// ---------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------

const BUILT_IN_CONDITION_FIELDS: Record<string, YamlFieldSchemaMap> = {
  device: {
    device_id: field("conditions.device.device_id", DEVICE, { required: true }),
    domain: field("conditions.device.domain", TEXT, { required: true }),
    type: field("conditions.device.type", TEXT),
  },
  numeric_state: {
    entity_id: field("conditions.numeric_state.entity_id", ENTITIES, {
      required: true,
    }),
    attribute: field("conditions.numeric_state.attribute", ATTRIBUTE),
    value_template: field("conditions.numeric_state.value_template", TEMPLATE),
    above: field("conditions.numeric_state.above", NUMBER),
    below: field("conditions.numeric_state.below", NUMBER),
  },
  state: {
    entity_id: field("conditions.state.entity_id", ENTITIES, {
      required: true,
    }),
    attribute: field("conditions.state.attribute", ATTRIBUTE),
    state: field("conditions.state.state", STATES, { required: true }),
    for: field("conditions.state.for", DURATION),
    match: field("conditions.state.match", select(["all", "any"]), {
      ignoreCase: true,
    }),
  },
  sun: {
    after: field("conditions.sun.after", SUN_EVENTS, { ignoreCase: true }),
    before: field("conditions.sun.before", SUN_EVENTS, { ignoreCase: true }),
    after_offset: field("conditions.sun.after_offset", TEXT),
    before_offset: field("conditions.sun.before_offset", TEXT),
  },
  template: {
    value_template: field("conditions.template.value_template", TEMPLATE, {
      required: true,
    }),
  },
  time: {
    after: field("conditions.time.after", TIME),
    before: field("conditions.time.before", TIME),
    weekday: field("conditions.time.weekday", WEEKDAYS),
  },
  trigger: {
    id: field("conditions.trigger.id", TEXT, { required: true }),
  },
  zone: {
    entity_id: field("conditions.zone.entity_id", ENTITIES, {
      required: true,
    }),
    zone: field("conditions.zone.zone", ZONE, { required: true }),
  },
};

const LOGICAL_CONDITIONS = ["and", "or", "not"] as const;

const OPEN_CONDITION_TYPES = new Set(["device"]);

const conditionResolver = memoizeOne(
  (localize: LocalizeFunc, descriptions?: ConditionDescriptions) => {
    const types = [
      ...[...Object.keys(BUILT_IN_CONDITION_FIELDS), ...LOGICAL_CONDITIONS]
        .filter((type) => !own(descriptions, type))
        .sort(),
      ...Object.keys(descriptions ?? {}),
    ];
    const typeSelector = select(
      typeOptions(
        types,
        (type) => {
          if (own(descriptions, type)) {
            const [domain, name] = splitType(type);
            return [
              `component.${domain}.conditions.${name}.name`,
              `component.${domain}.conditions.${name}.description`,
            ];
          }
          const key = `ui.panel.config.automation.editor.conditions.type.${type}`;
          return [`${key}.label`, `${key}.description.picker`];
        },
        localize
      ),
      { custom_value: true }
    );

    const base: YamlFieldSchemaMap = {
      condition: field("condition.condition", typeSelector, { required: true }),
      alias: field("condition.alias", TEXT),
      note: field("condition.note", MULTILINE_TEXT),
      enabled: field("condition.enabled", BOOLEAN),
    };
    const { condition: _condition, ...shorthandBase } = base;

    const cache = new Map<string, YamlFieldSchemaMap>();
    const cached = (
      key: string,
      build: () => YamlFieldSchemaMap
    ): YamlFieldSchemaMap => {
      let fields = cache.get(key);
      if (!fields) {
        fields = build();
        cache.set(key, fields);
      }
      return fields;
    };

    const fieldsOfType = (
      type: string | undefined,
      inOptions: boolean
    ): YamlFieldSchemaMap =>
      cached(`type:${inOptions}:${type ?? ""}`, () => {
        if (!type) {
          return base;
        }
        const description = own(descriptions, type);
        if (description) {
          return {
            ...base,
            ...platformFields("condition", type, description, localize),
          };
        }
        if ((LOGICAL_CONDITIONS as readonly string[]).includes(type)) {
          return {
            ...base,
            conditions: field("condition.conditions", CONDITIONS, {
              required: true,
              resolveFields: resolve,
            }),
          };
        }
        const builtIn = own(BUILT_IN_CONDITION_FIELDS, type);
        if (builtIn) {
          const fields = {
            ...base,
            ...builtInFields("condition", builtIn, inOptions),
          };
          return OPEN_CONDITION_TYPES.has(type)
            ? allowUnknownFields(fields)
            : fields;
        }
        return allowUnknownFields({ ...base });
      });

    // `and: [...]`, `or: [...]` and `not: [...]`, and `condition: [...]` for
    // a list of conditions that must all pass.
    const shorthandFields = (key: string): YamlFieldSchemaMap =>
      cached(`shorthand:${key}`, () => ({
        ...shorthandBase,
        [key]: field(
          key === "condition"
            ? "condition.and"
            : (`condition.${key}` as SchemaKey),
          CONDITIONS,
          { required: true, resolveFields: resolve }
        ),
      }));

    function resolve(mapping: YamlMappingView): YamlFieldSchemaMap {
      if (!mapping.keys.includes("condition")) {
        const shorthand = LOGICAL_CONDITIONS.find((key) =>
          mapping.keys.includes(key)
        );
        if (shorthand) {
          return shorthandFields(shorthand);
        }
      }
      if (Array.isArray(mapping.value("condition"))) {
        return shorthandFields("condition");
      }
      return fieldsOfType(
        typeOf(mapping, "condition"),
        mapping.keys.includes("options")
      );
    }

    return resolve;
  }
);

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

const ACTION_BASE: YamlFieldSchemaMap = {
  alias: field("action.alias", TEXT),
  note: field("action.note", MULTILINE_TEXT),
  enabled: field("action.enabled", BOOLEAN),
  continue_on_error: field("action.continue_on_error", BOOLEAN),
};

const serviceOptions = (
  services: HassServices | undefined,
  localize: LocalizeFunc
): SelectOption[] =>
  Object.entries(services ?? {}).flatMap(([domain, domainServices]) =>
    Object.entries(domainServices).map(([name, service]) => ({
      value: `${domain}.${name}`,
      label:
        localize(`component.${domain}.services.${name}.name`) ||
        service.name ||
        undefined,
      description:
        localize(`component.${domain}.services.${name}.description`) ||
        service.description ||
        undefined,
    }))
  );

/**
 * Which data of an action is set outside `data`: the IDs of its target, or
 * possibly anything in `data_template`. Home Assistant merges them.
 */
type DataElsewhere = "ids" | "any" | undefined;

const dataElsewhere = (mapping: YamlMappingView): DataElsewhere =>
  mapping.keys.includes("data_template")
    ? "any"
    : mapping.keys.includes("target") || mapping.keys.includes("entity_id")
      ? "ids"
      : undefined;

// These domains take any data, as variables of the script.
const OPEN_DATA_DOMAINS = new Set(["script", "python_script"]);

const TARGET_IDS = Object.keys(targetIdFields());

const serviceDataFields = (
  domain: string,
  name: string,
  service: HassService | undefined,
  localize: LocalizeFunc,
  elsewhere: DataElsewhere
): Pick<YamlFieldSchema, "fields" | "resolveFields"> => {
  if (!service) {
    return { fields: allowUnknownFields({}) };
  }
  const descriptions = getServiceFlatFields(service.fields);
  // Services without described fields often take data anyway.
  if (!descriptions.length) {
    return { fields: allowUnknownFields({}) };
  }
  const fields: YamlFieldSchemaMap = {};
  for (const [key, description] of descriptions) {
    const schema = descriptionField(
      description,
      `component.${domain}.services.${name}.fields.${key}.description`,
      domain,
      localize
    );
    if (
      elsewhere === "any" ||
      (elsewhere === "ids" && TARGET_IDS.includes(key))
    ) {
      schema.required = false;
    }
    // Many actions normalize their options, such as color names.
    schema.ignoreCase = true;
    fields[key] = schema;
  }
  if (OPEN_DATA_DOMAINS.has(domain)) {
    allowUnknownFields(fields);
  }
  if (domain === "media_player" && name === "play_media") {
    // The ID and type of the media are also accepted outside `media`.
    fields.media = { ...fields.media, required: false };
    fields.media_content_id = { legacy: true };
    fields.media_content_type = { legacy: true };
    fields.extra = { legacy: true };
  }
  // The target can also be written in the data. Not every action that takes
  // one describes it.
  const targetIds = Object.fromEntries(
    Object.entries(targetIdFields()).map(([key, value]) => [
      key,
      { ...value, legacy: !service.target },
    ])
  );
  return visibleFields(
    descriptions,
    extendFields(fields, { ...targetIds, ...fields })
  );
};

const serviceResolver = memoizeOne(
  (localize: LocalizeFunc, services?: HassServices) => {
    const actionSelector = select(serviceOptions(services, localize), {
      custom_value: true,
    });
    const cache = new Map<string, YamlFieldSchemaMap>();

    return (
      action: string | undefined,
      legacy: boolean,
      base: YamlFieldSchemaMap,
      elsewhere?: DataElsewhere
    ): YamlFieldSchemaMap => {
      const cacheKey = `${legacy}:${action ?? ""}:${base === ACTION_BASE}:${elsewhere ?? ""}`;
      const cached = cache.get(cacheKey);
      if (cached) {
        return cached;
      }
      const [domain, name] =
        action && /^\w+\.\w+$/.test(action)
          ? [computeDomain(action), computeObjectId(action)]
          : ["", ""];
      const service = own(own(services, domain), name);
      const target = service?.target as DescriptionTarget | undefined;
      const fields: YamlFieldSchemaMap = {
        action: field("actions.service.action", actionSelector, {
          required: !legacy,
        }),
        service: field("actions.service.service", actionSelector, {
          required: legacy,
          legacy: true,
        }),
        // Accepted for every action, as Home Assistant merges it into the data.
        target: field(
          "actions.service.target",
          { target: target ?? null },
          { fields: targetFields(target), legacy: !!service && !service.target }
        ),
        data: field(
          "actions.service.data",
          OBJECT,
          serviceDataFields(domain, name, service, localize, elsewhere)
        ),
        data_template: field("actions.service.data_template", OBJECT, {
          legacy: true,
        }),
        entity_id: field("actions.service.entity_id", ENTITIES, {
          legacy: true,
        }),
        ...(!service || service.response
          ? {
              response_variable: field(
                "actions.service.response_variable",
                TEXT
              ),
            }
          : {}),
        metadata: field("actions.service.metadata", OBJECT, { legacy: true }),
        ...base,
      };
      cache.set(cacheKey, fields);
      return fields;
    };
  }
);

const actionResolver = memoizeOne(
  (
    localize: LocalizeFunc,
    services?: HassServices,
    triggerDescriptions?: TriggerDescriptions,
    conditionDescriptions?: ConditionDescriptions
  ) => {
    const resolveTrigger = triggerResolver(localize, triggerDescriptions);
    const resolveCondition = conditionResolver(localize, conditionDescriptions);
    const resolveService = serviceResolver(localize, services);

    const triggers = (key: SchemaKey, options?: FieldOptions) =>
      field(key, TRIGGERS, { ...options, resolveFields: resolveTrigger });
    const conditions = (key: SchemaKey, options?: FieldOptions) =>
      field(key, CONDITIONS, { ...options, resolveFields: resolveCondition });
    const actions = (key: SchemaKey, options?: FieldOptions) =>
      field(key, ACTIONS, { ...options, resolveFields: resolve });

    const byType: Partial<Record<string, YamlFieldSchemaMap>> = {
      delay: {
        delay: field("actions.delay.delay", DURATION, { required: true }),
      },
      wait_template: {
        wait_template: field("actions.wait_template.wait_template", TEMPLATE, {
          required: true,
        }),
        timeout: field("actions.wait_template.timeout", DURATION),
        continue_on_timeout: field(
          "actions.wait_template.continue_on_timeout",
          BOOLEAN
        ),
        on_complete: actions("actions.wait_template.on_complete"),
        on_timeout: actions("actions.wait_template.on_timeout"),
      },
      wait_for_trigger: {
        wait_for_trigger: triggers(
          "actions.wait_for_trigger.wait_for_trigger",
          {
            required: true,
          }
        ),
        timeout: field("actions.wait_for_trigger.timeout", DURATION),
        continue_on_timeout: field(
          "actions.wait_for_trigger.continue_on_timeout",
          BOOLEAN
        ),
        on_complete: actions("actions.wait_for_trigger.on_complete"),
        on_timeout: actions("actions.wait_for_trigger.on_timeout"),
      },
      fire_event: {
        event: field("actions.event.event", TEXT, { required: true }),
        event_data: field("actions.event.event_data", OBJECT),
        event_data_template: field(
          "actions.event.event_data_template",
          OBJECT,
          { legacy: true }
        ),
      },
      device_action: allowUnknownFields({
        device_id: field("actions.device.device_id", DEVICE, {
          required: true,
        }),
        domain: field("actions.device.domain", TEXT, { required: true }),
        type: field("actions.device.type", TEXT),
      }),
      repeat: {
        repeat: field("actions.repeat.repeat", undefined, {
          required: true,
          fields: {
            count: field("actions.repeat.count", { number: { min: 1 } }),
            while: conditions("actions.repeat.while"),
            until: conditions("actions.repeat.until"),
            for_each: field("actions.repeat.for_each", OBJECT),
            sequence: actions("actions.repeat.sequence", { required: true }),
          },
        }),
      },
      choose: {
        choose: field(
          "actions.choose.choose",
          { object: { multiple: true } },
          {
            required: true,
            fields: {
              conditions: conditions("actions.choose.conditions", {
                required: true,
              }),
              sequence: actions("actions.choose.sequence", { required: true }),
              alias: field("actions.choose.alias", TEXT),
              note: field("actions.choose.note", MULTILINE_TEXT),
            },
          }
        ),
        default: actions("actions.choose.default"),
      },
      if: {
        if: conditions("actions.if.if", { required: true }),
        then: actions("actions.if.then", { required: true }),
        else: actions("actions.if.else"),
      },
      variables: {
        variables: field("actions.variables.variables", OBJECT, {
          required: true,
        }),
      },
      stop: {
        stop: field("actions.stop.stop", TEXT, { required: true }),
        error: field("actions.stop.error", BOOLEAN),
        response_variable: field("actions.stop.response_variable", TEXT),
      },
      sequence: {
        sequence: actions("actions.sequence.sequence", { required: true }),
        metadata: field("actions.service.metadata", OBJECT, { legacy: true }),
      },
      parallel: {
        parallel: actions("actions.parallel.parallel", { required: true }),
      },
      set_conversation_response: {
        set_conversation_response: field(
          "actions.set_conversation_response.set_conversation_response",
          TEMPLATE,
          { required: true }
        ),
      },
    };

    const withBase = new Map<string, YamlFieldSchemaMap>();
    const fieldsOfType = (type: string): YamlFieldSchemaMap => {
      let fields = withBase.get(type);
      if (!fields) {
        fields = extendFields(byType[type]!, ACTION_BASE);
        withBase.set(type, fields);
      }
      return fields;
    };

    // Before the type is known: every key that sets the type of an action.
    const optional = ([key, value]: [string, YamlFieldSchema]): [
      string,
      YamlFieldSchema,
    ] => [key, { ...value, required: false }];
    const unknownFields: YamlFieldSchemaMap = allowUnknownFields({
      ...Object.fromEntries(
        [
          ["action", resolveService(undefined, false, {}).action] as [
            string,
            YamlFieldSchema,
          ],
          ...Object.entries(byType)
            .filter(([type]) => type !== "device_action")
            .map(([, fields]) => Object.entries(fields!)[0]),
          [
            "condition",
            field(
              "actions.condition.condition",
              resolveCondition({ keys: [], value: () => undefined }).condition
                .selector
            ),
          ] as [string, YamlFieldSchema],
          ["device_id", byType.device_action!.device_id] as [
            string,
            YamlFieldSchema,
          ],
        ].map(optional)
      ),
      ...ACTION_BASE,
    });

    const conditionActions = new WeakMap<
      YamlFieldSchemaMap,
      YamlFieldSchemaMap
    >();

    function resolve(mapping: YamlMappingView): YamlFieldSchemaMap {
      const type = getActionType(
        Object.fromEntries(mapping.keys.map((key) => [key, true])) as Action
      );
      if (type === "service") {
        const legacy = !mapping.keys.includes("action");
        return resolveService(
          typeOf(mapping, legacy ? "service" : "action"),
          legacy,
          ACTION_BASE,
          dataElsewhere(mapping)
        );
      }
      if (type === "check_condition") {
        const fields = resolveCondition(mapping);
        let result = conditionActions.get(fields);
        if (!result) {
          result = extendFields(fields, {
            ...(fields.condition
              ? {
                  condition: {
                    ...fields.condition,
                    descriptionKey: `${PREFIX}.actions.condition.condition`,
                  },
                }
              : {}),
            continue_on_error: ACTION_BASE.continue_on_error,
          });
          conditionActions.set(fields, result);
        }
        return result;
      }
      if (byType[type]) {
        return fieldsOfType(type);
      }
      return unknownFields;
    }

    return resolve;
  }
);

// ---------------------------------------------------------------------------
// Automations and scripts
// ---------------------------------------------------------------------------

const modeFields = (localize: LocalizeFunc): YamlFieldSchemaMap => ({
  max: field("automation.max", { number: { min: 1 } }),
  max_exceeded: field(
    "automation.max_exceeded",
    select([
      "silent",
      "critical",
      "fatal",
      "error",
      "warning",
      "warn",
      "info",
      "debug",
      "notset",
    ]),
    { ignoreCase: true }
  ),
  mode: field(
    "automation.mode",
    select(
      MODES.map((mode) => ({
        value: mode,
        label: localize(`ui.panel.config.automation.editor.modes.${mode}`),
        description: localize(
          `ui.panel.config.automation.editor.modes.${mode}_description`
        ),
      }))
    )
  ),
});

const TRACE = field("automation.trace", undefined, {
  fields: {
    stored_traces: field("automation.stored_traces", { number: { min: 0 } }),
  },
});

const blueprintFields = (
  key: "automation.use_blueprint" | "script.use_blueprint"
): YamlFieldSchema =>
  field(key, undefined, {
    required: true,
    fields: {
      path: field("automation.path", TEXT, { required: true }),
      input: field("automation.input", OBJECT),
    },
  });

/** Picks the fields of a blueprint when the mapping uses one. */
const withBlueprint =
  (
    fields: (mapping: YamlMappingView) => YamlFieldSchemaMap,
    blueprint: YamlFieldSchemaMap
  ): FieldResolver =>
  (mapping) =>
    mapping.keys.includes("use_blueprint") ? blueprint : fields(mapping);

const automationResolver = memoizeOne(
  (
    localize: LocalizeFunc,
    services?: HassServices,
    triggerDescriptions?: TriggerDescriptions,
    conditionDescriptions?: ConditionDescriptions
  ): FieldResolver => {
    const resolveTrigger = triggerResolver(localize, triggerDescriptions);
    const resolveCondition = conditionResolver(localize, conditionDescriptions);
    const resolveAction = actionResolver(
      localize,
      services,
      triggerDescriptions,
      conditionDescriptions
    );

    // The singular keys were used before 2024.10.
    const fields = (legacyTriggers: boolean, legacyActions: boolean) => ({
      alias: field("automation.alias", TEXT),
      description: field("automation.description", MULTILINE_TEXT),
      triggers: field("automation.triggers", TRIGGERS, {
        required: !legacyTriggers,
        resolveFields: resolveTrigger,
      }),
      conditions: field("automation.conditions", CONDITIONS, {
        resolveFields: resolveCondition,
      }),
      actions: field("automation.actions", ACTIONS, {
        required: !legacyActions,
        resolveFields: resolveAction,
      }),
      ...modeFields(localize),
      variables: field("automation.variables", OBJECT),
      trigger_variables: field("automation.trigger_variables", OBJECT),
      trace: TRACE,
      id: field("automation.id", TEXT),
      initial_state: field("automation.initial_state", BOOLEAN),
      hide_entity: { legacy: true },
      trigger: field("automation.trigger", TRIGGERS, {
        legacy: true,
        required: legacyTriggers,
        resolveFields: resolveTrigger,
      }),
      condition: field("automation.condition", CONDITIONS, {
        legacy: true,
        resolveFields: resolveCondition,
      }),
      action: field("automation.action", ACTIONS, {
        legacy: true,
        required: legacyActions,
        resolveFields: resolveAction,
      }),
    });
    const variants = new Map<string, YamlFieldSchemaMap>();

    return withBlueprint(
      (mapping) => {
        const legacyTriggers =
          mapping.keys.includes("trigger") &&
          !mapping.keys.includes("triggers");
        const legacyActions =
          mapping.keys.includes("action") && !mapping.keys.includes("actions");
        const key = `${legacyTriggers}:${legacyActions}`;
        let result = variants.get(key);
        if (!result) {
          result = fields(legacyTriggers, legacyActions);
          variants.set(key, result);
        }
        return result;
      },
      // Values set next to the blueprint override the ones it creates.
      allowUnknownFields({
        alias: field("automation.alias", TEXT),
        description: field("automation.description", MULTILINE_TEXT),
        id: field("automation.id", TEXT),
        initial_state: field("automation.initial_state", BOOLEAN),
        use_blueprint: blueprintFields("automation.use_blueprint"),
      })
    );
  }
);

const scriptResolver = memoizeOne(
  (
    localize: LocalizeFunc,
    services?: HassServices,
    triggerDescriptions?: TriggerDescriptions,
    conditionDescriptions?: ConditionDescriptions
  ): FieldResolver => {
    const mode = modeFields(localize);
    const fields: YamlFieldSchemaMap = {
      alias: field("script.alias", TEXT),
      description: field("script.description", MULTILINE_TEXT),
      icon: field("script.icon", { icon: null }),
      ...mode,
      mode: { ...mode.mode, descriptionKey: `${PREFIX}.script.mode` },
      fields: field("script.fields", OBJECT),
      variables: field("script.variables", OBJECT),
      sequence: field("script.sequence", ACTIONS, {
        required: true,
        resolveFields: actionResolver(
          localize,
          services,
          triggerDescriptions,
          conditionDescriptions
        ),
      }),
      trace: TRACE,
    };
    return withBlueprint(
      () => fields,
      allowUnknownFields({
        alias: field("script.alias", TEXT),
        description: field("script.description", MULTILINE_TEXT),
        icon: field("script.icon", { icon: null }),
        use_blueprint: blueprintFields("script.use_blueprint"),
      })
    );
  }
);

// ---------------------------------------------------------------------------
// Schemas of the editors
// ---------------------------------------------------------------------------

/** The schema of the YAML of one trigger. */
export const triggerYamlSchema = memoizeOne(
  (
    localize: LocalizeFunc,
    triggerDescriptions?: TriggerDescriptions
  ): YamlFieldSchema => ({
    selector: TRIGGERS,
    resolveFields: triggerResolver(localize, triggerDescriptions),
  })
);

/** The schema of the YAML of one condition. */
export const conditionYamlSchema = memoizeOne(
  (
    localize: LocalizeFunc,
    conditionDescriptions?: ConditionDescriptions
  ): YamlFieldSchema => ({
    selector: CONDITIONS,
    resolveFields: conditionResolver(localize, conditionDescriptions),
  })
);

/** The schema of the YAML of one action. */
export const actionYamlSchema = memoizeOne(
  (
    localize: LocalizeFunc,
    services?: HassServices,
    triggerDescriptions?: TriggerDescriptions,
    conditionDescriptions?: ConditionDescriptions
  ): YamlFieldSchema => ({
    selector: ACTIONS,
    resolveFields: actionResolver(
      localize,
      services,
      triggerDescriptions,
      conditionDescriptions
    ),
  })
);

/** The schema of the YAML of an action performed from the developer tools. */
export const performActionYamlSchema = memoizeOne(
  (localize: LocalizeFunc, services?: HassServices): YamlFieldSchema => {
    const resolveService = serviceResolver(localize, services);
    // The developer tools store the response themselves.
    const withoutResponse = new WeakMap<
      YamlFieldSchemaMap,
      YamlFieldSchemaMap
    >();
    return {
      resolveFields: (mapping) => {
        const legacy =
          !mapping.keys.includes("action") && mapping.keys.includes("service");
        const fields = resolveService(
          typeOf(mapping, legacy ? "service" : "action"),
          legacy,
          {},
          dataElsewhere(mapping)
        );
        let result = withoutResponse.get(fields);
        if (!result) {
          const { response_variable: _responseVariable, ...rest } = fields;
          result = rest;
          withoutResponse.set(fields, result);
        }
        return result;
      },
    };
  }
);

/** The schema of the YAML of a whole automation. */
export const automationYamlSchema = memoizeOne(
  (
    localize: LocalizeFunc,
    services?: HassServices,
    triggerDescriptions?: TriggerDescriptions,
    conditionDescriptions?: ConditionDescriptions
  ): YamlFieldSchema => ({
    resolveFields: automationResolver(
      localize,
      services,
      triggerDescriptions,
      conditionDescriptions
    ),
  })
);

/** The schema of the YAML of a whole script. */
export const scriptYamlSchema = memoizeOne(
  (
    localize: LocalizeFunc,
    services?: HassServices,
    triggerDescriptions?: TriggerDescriptions,
    conditionDescriptions?: ConditionDescriptions
  ): YamlFieldSchema => ({
    resolveFields: scriptResolver(
      localize,
      services,
      triggerDescriptions,
      conditionDescriptions
    ),
  })
);
