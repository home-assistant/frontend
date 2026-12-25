import type {
  Connection,
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";
import { ensureArray } from "../common/array/ensure-array";
import { createDurationData } from "../common/datetime/create_duration_data";
import { applyDurationSign } from "../common/datetime/normalize_duration";
import type { WeekdayShort } from "../common/datetime/weekday";
import { computeDomain } from "../common/entity/compute_domain";
import { navigate } from "../common/navigate";
import type { LocalizeKeys } from "../common/translations/localize";
import { createSearchParam } from "../common/url/search-params";
import type { Context, HomeAssistant } from "../types";
import type { BlueprintInput } from "./blueprint";
import type { ConditionDescription } from "./condition";
import { CONDITION_BUILDING_BLOCKS } from "./condition";
import type {
  DeviceCondition,
  DeviceTrigger,
} from "./device/device_automation";
import {
  fillVisibleFieldDefaults,
  type FieldWithVisibility,
} from "./field_visibility";
import type { Action, Field, MODES, Option } from "./script";
import type { TargetSelector } from "./selector";
import type { HassServiceTargetWithExclude } from "./target";
import { migrateAutomationAction } from "./script";
import type { TriggerDescription } from "./trigger";

export const AUTOMATION_DEFAULT_MODE: (typeof MODES)[number] = "single";
export const AUTOMATION_DEFAULT_MAX = 10;

export const DYNAMIC_PREFIX = "__DYNAMIC__";

export const isDynamic = (key: string | undefined): boolean | undefined =>
  key?.startsWith(DYNAMIC_PREFIX);

export const getValueFromDynamic = (key: string): string =>
  key.substring(DYNAMIC_PREFIX.length);

export interface AutomationEntity extends HassEntityStateBase {
  attributes: HassEntityStateAttributeBase & {
    id?: string;
    last_triggered: string;
  };
}

export type AutomationConfig =
  ManualAutomationConfig | BlueprintAutomationConfig;

export interface ManualAutomationConfig {
  id?: string;
  alias?: string;
  description?: string;
  triggers: Trigger | Trigger[];
  /** @deprecated Use `triggers` instead */
  trigger?: Trigger | Trigger[];
  conditions?: Condition | Condition[];
  /** @deprecated Use `conditions` instead */
  condition?: Condition | Condition[];
  actions: Action | Action[];
  /** @deprecated Use `actions` instead */
  action?: Action | Action[];
  mode?: (typeof MODES)[number];
  max?: number;
  max_exceeded?:
    | "silent"
    | "critical"
    | "fatal"
    | "error"
    | "warning"
    | "warn"
    | "info"
    | "debug"
    | "notset";
  variables?: Record<string, unknown>;
}

export interface BlueprintAutomationConfig extends ManualAutomationConfig {
  use_blueprint: { path: string; input?: BlueprintInput };
}

export interface ForDict {
  days?: number;
  hours?: number;
  minutes?: number;
  seconds?: number;
  milliseconds?: number;
}

export interface ContextConstraint {
  context_id?: string;
  parent_id?: string;
  user_id?: string | string[];
}

export interface TriggerList {
  triggers: Trigger | Trigger[] | undefined;
}

export interface BaseTrigger {
  alias?: string;
  note?: string;
  /** @deprecated Use `trigger` instead */
  platform?: string;
  trigger: string;
  id?: string;
  variables?: Record<string, unknown>;
  enabled?: boolean;
  options?: Record<string, unknown>;
}

export interface PlatformTrigger extends BaseTrigger {
  trigger: Exclude<string, LegacyTrigger["trigger"]>;
  target?: HassServiceTargetWithExclude;
}

export interface StateTrigger extends BaseTrigger {
  trigger: "state";
  entity_id: string | string[];
  attribute?: string;
  from?: string | string[];
  not_from?: string | string[];
  to?: string | string[];
  not_to?: string | string[];
  for?: string | number | ForDict;
}

export interface GeoLocationTrigger extends BaseTrigger {
  trigger: "geo_location";
  source: string;
  zone: string;
  // Home Assistant defaults to "enter"
  event?: "enter" | "leave";
}

export interface MqttTrigger extends BaseTrigger {
  trigger: "mqtt";
  topic: string;
  payload?: string;
}

export interface HassTrigger extends BaseTrigger {
  trigger: "homeassistant";
  event: "start" | "shutdown";
}

export interface NumericStateTrigger extends BaseTrigger {
  trigger: "numeric_state";
  entity_id: string | string[];
  attribute?: string;
  above?: number;
  below?: number;
  value_template?: string;
  for?: string | number | ForDict;
  ignore_invalid_states?: boolean;
}

export interface ConversationTrigger extends BaseTrigger {
  trigger: "conversation";
  command: string | string[];
}

export interface SunTrigger extends BaseTrigger {
  trigger: "sun";
  offset?: string | number | ForDict;
  event: "sunrise" | "sunset";
}

export interface TimePatternTrigger extends BaseTrigger {
  trigger: "time_pattern";
  hours?: number | string;
  minutes?: number | string;
  seconds?: number | string;
}

export interface WebhookTrigger extends BaseTrigger {
  trigger: "webhook";
  webhook_id: string;
  allowed_methods?: string[];
  local_only?: boolean;
}

export interface PersistentNotificationTrigger extends BaseTrigger {
  trigger: "persistent_notification";
  notification_id?: string;
  update_type?: string[];
}

export interface ZoneTrigger extends BaseTrigger {
  trigger: "zone";
  entity_id: string | string[];
  zone: string;
  // Home Assistant defaults to "enter"
  event?: "enter" | "leave";
}

export interface TagTrigger extends BaseTrigger {
  trigger: "tag";
  tag_id: string;
  device_id?: string;
}

export type TimeTriggerAt = string | { entity_id: string; offset?: string };

export interface TimeTrigger extends BaseTrigger {
  trigger: "time";
  at: TimeTriggerAt | TimeTriggerAt[];
  weekday?: string | string[];
}

export interface TemplateTrigger extends BaseTrigger {
  trigger: "template";
  value_template: string;
  for?: string | number | ForDict;
}

export interface EventTrigger extends BaseTrigger {
  trigger: "event";
  event_type: string;
  event_data?: any;
  context?: ContextConstraint;
}

export interface CalendarTrigger extends BaseTrigger {
  trigger: "calendar";
  event?: "start" | "end";
  entity_id: string;
  offset?: string | number | ForDict;
}

export type LegacyTrigger =
  | StateTrigger
  | MqttTrigger
  | GeoLocationTrigger
  | HassTrigger
  | NumericStateTrigger
  | SunTrigger
  | ConversationTrigger
  | TimePatternTrigger
  | WebhookTrigger
  | PersistentNotificationTrigger
  | ZoneTrigger
  | TagTrigger
  | TimeTrigger
  | TemplateTrigger
  | EventTrigger
  | DeviceTrigger
  | CalendarTrigger;

export type Trigger = LegacyTrigger | TriggerList | PlatformTrigger;

interface BaseCondition {
  condition: string;
  alias?: string;
  note?: string;
  enabled?: boolean;
  options?: Record<string, unknown>;
}

export interface PlatformCondition extends BaseCondition {
  condition: Exclude<string, LegacyCondition["condition"]>;
  target?: HassServiceTargetWithExclude;
}

export interface LogicalCondition extends BaseCondition {
  condition: "and" | "not" | "or";
  conditions: Condition | Condition[];
}

export interface StateCondition extends BaseCondition {
  condition: "state";
  entity_id: string;
  attribute?: string;
  state: string | number | string[];
  for?: string | number | ForDict;
  match?: "all" | "any";
}

export interface NumericStateCondition extends BaseCondition {
  condition: "numeric_state";
  entity_id: string;
  attribute?: string;
  above?: string | number;
  below?: string | number;
  value_template?: string;
}

export interface SunCondition extends BaseCondition {
  condition: "sun";
  after_offset?: number;
  before_offset?: number;
  after?: "sunrise" | "sunset";
  before?: "sunrise" | "sunset";
}

export interface ZoneCondition extends BaseCondition {
  condition: "zone";
  entity_id: string;
  zone: string;
}

export interface TimeCondition extends BaseCondition {
  condition: "time";
  after?: string;
  before?: string;
  weekday?: WeekdayShort | WeekdayShort[];
}

export interface TemplateCondition extends BaseCondition {
  condition: "template";
  value_template: string;
}

export interface TriggerCondition extends BaseCondition {
  condition: "trigger";
  id: string | string[];
}

type ShorthandBaseCondition = Omit<BaseCondition, "condition">;

export interface ShorthandAndConditionList extends ShorthandBaseCondition {
  condition: Condition[];
}

export interface ShorthandAndCondition extends ShorthandBaseCondition {
  and: Condition[];
}

export interface ShorthandOrCondition extends ShorthandBaseCondition {
  or: Condition[];
}

export interface ShorthandNotCondition extends ShorthandBaseCondition {
  not: Condition[];
}

export interface AutomationElementGroupCollection {
  titleKey?: LocalizeKeys;
  generic?: boolean;
  groups: AutomationElementGroup;
}

export type AutomationElementGroup = Record<
  string,
  {
    icon?: string;
    members?: AutomationElementGroup;
    // Backend element domains (e.g. "calendar", "sun") whose triggers/conditions
    // are bundled into this group instead of appearing as their own dynamic
    // domain group.
    domains?: string[];
  }
>;

export type LegacyCondition =
  | StateCondition
  | NumericStateCondition
  | SunCondition
  | ZoneCondition
  | TimeCondition
  | TemplateCondition
  | DeviceCondition
  | LogicalCondition
  | TriggerCondition;

export type Condition = LegacyCondition | PlatformCondition;

export type ConditionWithShorthand =
  | Condition
  | ShorthandAndConditionList
  | ShorthandAndCondition
  | ShorthandOrCondition
  | ShorthandNotCondition
  | string;

export const expandConditionWithShorthand = (
  cond: ConditionWithShorthand
): Condition => {
  // A bare template string is shorthand for a template condition
  if (typeof cond === "string") {
    return { condition: "template", value_template: cond };
  }

  if ("condition" in cond && Array.isArray(cond.condition)) {
    return {
      condition: "and",
      conditions: cond.condition,
    };
  }

  for (const condition of CONDITION_BUILDING_BLOCKS) {
    if (condition in cond) {
      return {
        condition,
        conditions: cond[condition],
      } as Condition;
    }
  }

  return cond as Condition;
};

export const triggerAutomationActions = (
  callService: HomeAssistant["callService"],
  entityId: string
) => {
  callService("automation", "trigger", {
    entity_id: entityId,
    skip_condition: true,
  });
};

export const deleteAutomation = (
  callApi: HomeAssistant["callApi"],
  id: string
) => callApi("DELETE", `config/automation/config/${id}`);

let initialAutomationEditorData: Partial<AutomationConfig> | undefined;

export const fetchAutomationFileConfig = (
  callApi: HomeAssistant["callApi"],
  id: string
) => callApi<AutomationConfig>("GET", `config/automation/config/${id}`);

export const getAutomationStateConfig = (
  callWS: HomeAssistant["callWS"],
  entity_id: string
) =>
  callWS<{ config: AutomationConfig }>({
    type: "automation/config",
    entity_id,
  });

export const saveAutomationConfig = (
  callApi: HomeAssistant["callApi"],
  id: string,
  config: AutomationConfig
) => callApi<undefined>("POST", `config/automation/config/${id}`, config);

/**
 * Accumulates whether a deprecated config option was migrated while
 * normalizing an automation or script config. Used to surface an alert
 * offering to save the migrated configuration.
 */
export interface AutomationMigrationReport {
  deprecated: boolean;
}

export const normalizeAutomationConfig = <
  T extends Partial<AutomationConfig> | AutomationConfig,
>(
  config: T,
  report?: AutomationMigrationReport
): T => {
  config = migrateAutomationConfig(config, report);

  // Normalize data: ensure triggers, actions and conditions are lists
  // Happens when people copy paste their automations into the config
  for (const key of ["triggers", "conditions", "actions"]) {
    const value = config[key];
    if (value && !Array.isArray(value)) {
      config[key] = [value];
    }
  }

  return config;
};

export const migrateAutomationConfig = <
  T extends Partial<AutomationConfig> | AutomationConfig,
>(
  config: T,
  report?: AutomationMigrationReport
) => {
  if ("trigger" in config) {
    if (!("triggers" in config)) {
      config.triggers = config.trigger;
    }
    delete config.trigger;
  }
  if ("condition" in config) {
    if (!("conditions" in config)) {
      config.conditions = config.condition;
    }
    delete config.condition;
  }
  if ("action" in config) {
    if (!("actions" in config)) {
      config.actions = config.action;
    }
    delete config.action;
  }

  if (config.triggers) {
    config.triggers = migrateAutomationTrigger(config.triggers, report);
  }

  if (config.actions) {
    config.actions = migrateAutomationAction(config.actions, report);
  }

  return config;
};

// The fields of the row holding a trigger, condition or action, as opposed to
// the configuration of its type. The UI editors of some types build their value
// from scratch, so these have to be carried over explicitly.
export const TRIGGER_ROW_CONFIG_KEYS = [
  "alias",
  "note",
  "id",
  "enabled",
  "variables",
] as const;

export const CONDITION_ROW_CONFIG_KEYS = ["alias", "note", "enabled"] as const;

export const ACTION_ROW_CONFIG_KEYS = [
  "alias",
  "note",
  "enabled",
  "continue_on_error",
] as const;

// The behavior field only gets its default once the item has a target.
export const fillPlatformItemDefaults = (
  description: {
    target?: TargetSelector["target"];
    fields: Record<string, FieldWithVisibility>;
  },
  target: HassServiceTargetWithExclude | undefined,
  options: Record<string, unknown>,
  loadDefaults: boolean
): { values: Record<string, unknown>; changed: boolean } =>
  fillVisibleFieldDefaults(
    Object.entries(description.fields ?? {}),
    options,
    loadDefaults,
    (field) =>
      !!field.selector &&
      "automation_behavior" in field.selector &&
      !!description.target &&
      !target
  );

export const pickRowConfig = <T extends object>(
  row: T,
  keys: readonly string[]
): Partial<T> => {
  const source = row as Record<string, unknown>;
  const config: Record<string, unknown> = {};
  for (const key of keys) {
    if (key in source) {
      config[key] = source[key];
    }
  }
  return config as Partial<T>;
};

// Older sun and calendar triggers set a positive offset with an offset type,
// which the backend folds into the sign of the offset.
const OFFSET_TYPE_TRIGGER_DOMAINS = ["sun", "calendar"];

const foldOffsetType = (
  options: Record<string, unknown>
): Record<string, unknown> => {
  const { offset_type: offsetType, ...folded } = options;
  const offset = createDurationData(
    folded.offset as string | number | ForDict | undefined
  );
  if (offset && !Object.values(offset).every(Number.isFinite)) {
    return options;
  }
  if (offsetType === "before" && offset) {
    folded.offset = applyDurationSign(offset, true);
  }
  return folded;
};

export const getRowNote = (note: unknown): string | undefined =>
  typeof note === "string" ? note.trim() || undefined : undefined;

export const migrateAutomationTrigger = (
  trigger: Trigger | Trigger[],
  report?: AutomationMigrationReport
): Trigger | Trigger[] => {
  if (!trigger || typeof trigger !== "object") {
    return trigger;
  }

  if (Array.isArray(trigger)) {
    return trigger.map((t) => migrateAutomationTrigger(t, report)) as Trigger[];
  }

  if ("triggers" in trigger && trigger.triggers) {
    trigger.triggers = migrateAutomationTrigger(trigger.triggers, report);
  }

  if ("platform" in trigger) {
    if (!("trigger" in trigger)) {
      // @ts-ignore
      trigger.trigger = trigger.platform;
    }
    delete trigger.platform;
  }

  if (
    "options" in trigger &&
    typeof trigger.options === "object" &&
    trigger.options !== null
  ) {
    if ("behavior" in trigger.options) {
      // Deprecated behavior values renamed in 2026; the backend raises a repair
      // when they are still used, so flag the migration to offer saving.
      if (trigger.options.behavior === "any") {
        trigger.options.behavior = "each";
        if (report) {
          report.deprecated = true;
        }
      } else if (trigger.options.behavior === "last") {
        trigger.options.behavior = "all";
        if (report) {
          report.deprecated = true;
        }
      }
    }
    if (
      "offset_type" in trigger.options &&
      OFFSET_TYPE_TRIGGER_DOMAINS.includes(computeDomain(trigger.trigger))
    ) {
      trigger.options = foldOffsetType(trigger.options);
    }
  }

  return trigger;
};

export const flattenTriggers = (
  triggers: undefined | Trigger | Trigger[]
): Trigger[] => {
  if (!triggers) {
    return [];
  }

  const flatTriggers: Trigger[] = [];

  ensureArray(triggers).forEach((t) => {
    // Incomplete YAML can leave null entries in the trigger list
    if (!t || typeof t !== "object") {
      return;
    }
    if ("triggers" in t) {
      if (t.triggers) {
        flatTriggers.push(...flattenTriggers(t.triggers));
      }
    } else {
      flatTriggers.push(t);
    }
  });
  return flatTriggers;
};

export const showAutomationEditor = (
  data?: Partial<AutomationConfig>,
  expanded?: boolean
) => {
  initialAutomationEditorData = data;
  const params = expanded ? `?${createSearchParam({ expanded: "1" })}` : "";
  navigate(`/config/automation/edit/new${params}`);
};

export const duplicateAutomation = (config: AutomationConfig) => {
  showAutomationEditor({
    ...config,
    id: undefined,
    alias: undefined,
  });
};

export const getAutomationEditorInitData = () => {
  const data = initialAutomationEditorData;
  initialAutomationEditorData = undefined;
  return data;
};

export const isTrigger = (config: unknown): boolean => {
  if (!config || typeof config !== "object") {
    return false;
  }
  const trigger = config as Record<string, unknown>;
  return (
    ("trigger" in trigger && typeof trigger.trigger === "string") ||
    ("platform" in trigger && typeof trigger.platform === "string")
  );
};

export const isCondition = (config: unknown): boolean => {
  if (!config || typeof config !== "object") {
    return false;
  }
  const condition = config as Record<string, unknown>;
  return "condition" in condition && typeof condition.condition === "string";
};

export const subscribeTrigger = (
  connection: Connection,
  onChange: (result: {
    variables: {
      trigger: Record<string, unknown>;
    };
    context: Context;
  }) => void,
  trigger: Trigger | Trigger[],
  variables?: Record<string, unknown>
) =>
  connection.subscribeMessage(onChange, {
    type: "subscribe_trigger",
    trigger,
    variables,
  });

export const testCondition = (
  callWS: HomeAssistant["callWS"],
  condition: Condition | Condition[],
  variables?: Record<string, unknown>
) =>
  callWS<{ result: boolean; template_errors?: string[] }>({
    type: "test_condition",
    condition,
    variables,
  });

export const subscribeCondition = (
  connection: Connection,
  onChange: (result: {
    result?: boolean;
    error?: string | { code: string; message: string };
    /** Template errors while still producing a result. */
    template_errors?: string[];
  }) => void,
  condition: Condition
) =>
  connection.subscribeMessage(onChange, {
    type: "subscribe_condition",
    condition,
  });

export interface AutomationClipboard {
  trigger?: Trigger;
  condition?: Condition;
  action?: Action;
}

export interface BaseSidebarConfig {
  delete: () => void;
  close: (focus?: boolean) => void;
  editNote: () => void;
}

export interface TriggerSidebarConfig extends BaseSidebarConfig {
  type: "trigger";
  save: (value: Trigger) => void;
  replace?: () => void;
  rename: () => void;
  editId: () => void;
  disable: () => void;
  duplicate: () => void;
  cut: () => void;
  copy: () => void;
  insertAfter: (value: Trigger | Trigger[]) => boolean;
  toggleYamlMode: (yamlMode?: boolean) => void;
  config: Trigger;
  description?: TriggerDescription;
  yamlMode: boolean;
  uiSupported: boolean;
  paste: () => void;
  pasteAvailable: () => boolean;
}

export interface ConditionSidebarConfig extends BaseSidebarConfig {
  type: "condition";
  save: (value: Condition) => void;
  replace?: () => void;
  rename: () => void;
  disable: () => void;
  test: () => void;
  duplicate: () => void;
  cut: () => void;
  copy: () => void;
  insertAfter: (value: Condition | Condition[]) => boolean;
  toggleYamlMode: (yamlMode?: boolean) => void;
  config: Condition;
  description?: ConditionDescription;
  yamlMode: boolean;
  uiSupported: boolean;
  paste: () => void;
  pasteAvailable: () => boolean;
}

export interface ActionSidebarConfig extends BaseSidebarConfig {
  type: "action";
  save: (value: Action) => void;
  replace?: () => void;
  rename: () => void;
  disable: () => void;
  continueOnError: () => void;
  duplicate: () => void;
  cut: () => void;
  copy: () => void;
  insertAfter: (value: Action | Action[]) => boolean;
  run: () => void;
  toggleYamlMode: (yamlMode?: boolean) => void;
  config: {
    action: Action;
  };
  yamlMode: boolean;
  uiSupported: boolean;
  paste: () => void;
  pasteAvailable: () => boolean;
}

export interface OptionSidebarConfig extends BaseSidebarConfig {
  type: "option";
  save: (value: unknown) => void;
  rename: () => void;
  duplicate: () => void;
  toggleYamlMode: (yamlMode?: boolean) => void;
  yamlMode?: boolean;
  config: {
    option?: Option;
  };
  defaultOption?: boolean;
  note?: string;
}

export interface ScriptFieldSidebarConfig extends BaseSidebarConfig {
  type: "script-field";
  save: (value: Field) => void;
  config: {
    field: Field;
    selector: boolean;
    key: string;
    excludeKeys: string[];
  };
  toggleYamlMode: () => void;
  yamlMode: boolean;
}

export type SidebarConfig =
  | TriggerSidebarConfig
  | ConditionSidebarConfig
  | ActionSidebarConfig
  | OptionSidebarConfig
  | ScriptFieldSidebarConfig;

export interface ShowAutomationEditorParams {
  data?: Partial<AutomationConfig>;
  expanded?: boolean;
}
