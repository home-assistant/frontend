import type {
  HassConfig,
  HassEntityStates,
  HassServices,
} from "home-assistant-js-websocket";
import { ensureArray } from "../common/array/ensure-array";
import { formatNumericDuration } from "../common/datetime/format_duration";
import { formatListWithAnds } from "../common/string/format-list";
import { hasTemplate, isTemplate } from "../common/string/has-template";
import type { LocalizeFunc } from "../common/translations/localize";
import type { HomeAssistant, HomeAssistantFormatters } from "../types";
import type { Condition } from "./automation";
import {
  describeCondition,
  describeDuration,
  type DescribeOptions,
} from "./automation_i18n";
import { localizeDeviceAutomationAction } from "./device/device_automation";
import type { EntityRegistryEntry } from "./entity/entity_registry";
import type { FrontendLocaleData } from "./translation";
import { domainToName } from "./integration";
import type { DomainManifestLookup } from "./integration";
import type {
  ActionType,
  ActionTypes,
  ChooseAction,
  DelayAction,
  DeviceAction,
  EventAction,
  IfAction,
  ParallelAction,
  RepeatAction,
  SequenceAction,
  SetConversationResponseAction,
  StopAction,
  VariablesAction,
  WaitForTriggerAction,
} from "./script";
import { getActionType } from "./script";

const actionTranslationBaseKey =
  "ui.panel.config.automation.editor.actions.type";

const shouldShowDomainPrefix = (
  domain: string,
  manifests?: DomainManifestLookup
): boolean => {
  if (!manifests) return true;
  const manifest = manifests[domain];
  if (!manifest) return true;
  return manifest.integration_type !== "entity" || !manifest.is_built_in;
};

/**
 * Describes an action that performs a service: its name, with the integration
 * in front unless it's a built-in entity integration.
 */
export const describeServiceAction = (
  config: ActionTypes["service"],
  localize: LocalizeFunc,
  locale: FrontendLocaleData,
  services: HassServices,
  manifests?: DomainManifestLookup
): string => {
  // Configs that were not migrated, like the one in a trace, can still use
  // the legacy `service` key.
  const serviceId = config.action ?? (config as { service?: string }).service;

  const targets: string[] = [];
  const targetOrData = config.target || config.data;
  if (typeof targetOrData === "string" && isTemplate(targetOrData)) {
    targets.push(
      localize(
        `${actionTranslationBaseKey}.service.description.target_template`,
        { name: "target" }
      )
    );
  }

  if (config.service_template || (serviceId && isTemplate(serviceId))) {
    return localize(
      targets.length
        ? `${actionTranslationBaseKey}.service.description.service_based_on_template`
        : `${actionTranslationBaseKey}.service.description.service_based_on_template_no_targets`,
      {
        targets: formatListWithAnds(locale, targets),
      }
    );
  }

  if (serviceId) {
    const [domain, serviceName] = serviceId.split(".", 2);
    const descriptionPlaceholders =
      services[domain]?.[serviceName]?.description_placeholders;
    const service =
      localize(
        `component.${domain}.services.${serviceName}.name`,
        descriptionPlaceholders
      ) || services[domain]?.[serviceName]?.name;

    if (service && shouldShowDomainPrefix(domain, manifests)) {
      return `${domainToName(localize, domain)}: ${service}`;
    }
    return service || serviceId;
  }
  return localize(`${actionTranslationBaseKey}.service.description.service`);
};

export const describeAction = <T extends ActionType>(
  action: ActionTypes[T],
  entityRegistry: EntityRegistryEntry[],
  localize: LocalizeFunc,
  locale: FrontendLocaleData,
  hassConfig: HassConfig,
  states: HassEntityStates,
  entities: HomeAssistant["entities"],
  services: HassServices,
  formatters: HomeAssistantFormatters,
  actionType?: T,
  options?: DescribeOptions,
  manifests?: DomainManifestLookup
): string => {
  try {
    const description = tryDescribeAction(
      action,
      entityRegistry,
      localize,
      locale,
      hassConfig,
      states,
      entities,
      services,
      formatters,
      actionType,
      options,
      manifests
    );
    if (typeof description !== "string") {
      throw new Error(String(description));
    }
    return description;
  } catch (error: any) {
    // eslint-disable-next-line no-console
    console.error(error);
    return localize(
      "ui.panel.config.automation.editor.actions.describe_error",
      { error: error?.message || String(error) }
    );
  }
};

const tryDescribeAction = <T extends ActionType>(
  action: ActionTypes[T],
  entityRegistry: EntityRegistryEntry[],
  localize: LocalizeFunc,
  locale: FrontendLocaleData,
  hassConfig: HassConfig,
  states: HassEntityStates,
  entities: HomeAssistant["entities"],
  services: HassServices,
  formatters: HomeAssistantFormatters,
  actionType?: T,
  options?: DescribeOptions,
  manifests?: DomainManifestLookup
): string => {
  if (action.alias && !options?.ignoreAlias) {
    return action.alias;
  }
  if (!actionType) {
    actionType = getActionType(action) as T;
  }

  // Configs that were not migrated, like the one in a trace, can still use
  // the legacy `scene` shorthand for the scene.turn_on action.
  if (actionType === "unknown" && "scene" in action) {
    action = { action: "scene.turn_on" } as ActionTypes[T];
    actionType = "service" as T;
  }

  if (actionType === "service") {
    return describeServiceAction(
      action as ActionTypes["service"],
      localize,
      locale,
      services,
      manifests
    );
  }

  if (actionType === "delay") {
    const config = action as DelayAction;

    let duration: string;
    if (typeof config.delay === "number") {
      duration = localize(
        `${actionTranslationBaseKey}.delay.description.duration_string`,
        {
          string: describeDuration(locale, config.delay)!,
        }
      );
    } else if (typeof config.delay === "string") {
      duration = isTemplate(config.delay)
        ? localize(
            `${actionTranslationBaseKey}.delay.description.duration_template`
          )
        : localize(
            `${actionTranslationBaseKey}.delay.description.duration_string`,
            {
              // A zero delay such as "00:00:00" describes to nothing
              string:
                describeDuration(locale, config.delay) ||
                config.delay ||
                localize(
                  `${actionTranslationBaseKey}.delay.description.duration_unknown`
                ),
            }
          );
    } else if (hasTemplate(config.delay)) {
      duration = localize(
        `${actionTranslationBaseKey}.delay.description.duration_template`
      );
    } else if (config.delay) {
      duration = localize(
        `${actionTranslationBaseKey}.delay.description.duration_string`,
        {
          string: formatNumericDuration(locale, config.delay),
        }
      );
    } else {
      duration = localize(
        `${actionTranslationBaseKey}.delay.description.duration_string`,
        {
          string: localize(
            `${actionTranslationBaseKey}.delay.description.duration_unknown`
          ),
        }
      );
    }

    return localize(`${actionTranslationBaseKey}.delay.description.full`, {
      duration: duration,
    });
  }

  if (actionType === "wait_for_trigger") {
    const config = action as WaitForTriggerAction;
    const triggers = ensureArray(config.wait_for_trigger);
    if (!triggers || triggers.length === 0) {
      return localize(
        `${actionTranslationBaseKey}.wait_for_trigger.description.wait_for_a_trigger`
      );
    }
    return localize(
      `${actionTranslationBaseKey}.wait_for_trigger.description.wait_for_triggers`,
      { count: triggers.length }
    );
  }

  if (actionType === "variables") {
    const config = action as VariablesAction;
    return localize(`${actionTranslationBaseKey}.variables.description.full`, {
      names: formatListWithAnds(locale, Object.keys(config.variables)),
    });
  }

  if (actionType === "fire_event") {
    const config = action as EventAction;
    if (isTemplate(config.event)) {
      return localize(`${actionTranslationBaseKey}.event.description.full`, {
        name: localize(
          `${actionTranslationBaseKey}.event.description.template`
        ),
      });
    }
    return localize(`${actionTranslationBaseKey}.event.description.full`, {
      name: config.event,
    });
  }

  if (actionType === "wait_template") {
    return localize(
      `${actionTranslationBaseKey}.wait_template.description.full`
    );
  }

  if (actionType === "stop") {
    const config = action as StopAction;
    return localize(`${actionTranslationBaseKey}.stop.description.full`, {
      hasReason: config.stop ? "true" : "false",
      reason: config.stop,
    });
  }

  if (actionType === "if") {
    const config = action as IfAction;

    if (config.else !== undefined) {
      return localize(`${actionTranslationBaseKey}.if.description.if_else`);
    }

    return localize(`${actionTranslationBaseKey}.if.description.if`);
  }

  if (actionType === "choose") {
    const config = action as ChooseAction;
    if (config.choose) {
      const numActions =
        ensureArray(config.choose).length + (config.default ? 1 : 0);
      return localize(`${actionTranslationBaseKey}.choose.description.full`, {
        number: numActions,
      });
    }
    return localize(`${actionTranslationBaseKey}.choose.description.no_action`);
  }

  if (actionType === "repeat") {
    const config = action as RepeatAction;

    let chosenAction = "";
    if ("count" in config.repeat) {
      const count = config.repeat.count;
      chosenAction = localize(
        `${actionTranslationBaseKey}.repeat.description.count`,
        { count: count }
      );
    } else if ("while" in config.repeat) {
      const conditions = ensureArray(config.repeat.while);
      chosenAction = localize(
        `${actionTranslationBaseKey}.repeat.description.while_count`,
        { count: conditions.length }
      );
    } else if ("until" in config.repeat) {
      const conditions = ensureArray(config.repeat.until);
      chosenAction = localize(
        `${actionTranslationBaseKey}.repeat.description.until_count`,
        { count: conditions.length }
      );
    } else if ("for_each" in config.repeat) {
      const items = ensureArray(config.repeat.for_each).map((item) =>
        JSON.stringify(item)
      );
      chosenAction = localize(
        `${actionTranslationBaseKey}.repeat.description.for_each`,
        { items: formatListWithAnds(locale, items) }
      );
    }
    return localize(`${actionTranslationBaseKey}.repeat.description.full`, {
      chosenAction: chosenAction,
    });
  }

  if (actionType === "check_condition") {
    return localize(
      `${actionTranslationBaseKey}.check_condition.description.full`,
      {
        condition: describeCondition(
          action as Condition,
          entityRegistry,
          localize,
          locale,
          hassConfig,
          states,
          entities,
          formatters,
          options
        ),
      }
    );
  }

  if (actionType === "device_action") {
    const config = action as DeviceAction;
    if (!config.device_id) {
      return localize(
        `${actionTranslationBaseKey}.device_id.description.no_device`
      );
    }
    const localized = localizeDeviceAutomationAction(
      localize,
      states,
      formatters.formatEntityName,
      entityRegistry,
      config
    );
    if (localized) {
      return localized;
    }
    const stateObj = config.entity_id ? states[config.entity_id] : undefined;
    if (config.type) {
      return `${config.type} ${
        stateObj ? formatters.formatEntityName(stateObj) : config.entity_id
      }`;
    }
    return localize(
      `${actionTranslationBaseKey}.device_id.description.no_device`
    );
  }

  if (actionType === "sequence") {
    const config = action as SequenceAction;
    const numActions = ensureArray(config.sequence ?? []).length;
    return localize(`${actionTranslationBaseKey}.sequence.description.full`, {
      number: numActions,
    });
  }

  if (actionType === "parallel") {
    const config = action as ParallelAction;
    const numActions = ensureArray(config.parallel).length;
    return localize(`${actionTranslationBaseKey}.parallel.description.full`, {
      number: numActions,
    });
  }

  if (actionType === "set_conversation_response") {
    const config = action as SetConversationResponseAction;
    if (isTemplate(config.set_conversation_response)) {
      return localize(
        `${actionTranslationBaseKey}.set_conversation_response.description.template`
      );
    }
    return localize(
      `${actionTranslationBaseKey}.set_conversation_response.description.full`,
      { response: config.set_conversation_response }
    );
  }

  return actionType;
};
