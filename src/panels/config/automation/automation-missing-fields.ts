import { ensureArray } from "../../../common/array/ensure-array";
import { isTemplate } from "../../../common/string/has-template";
import type { ConfigPath } from "../../../common/util/config-path";
import type { ConfigValidationError } from "../../../data/config";
import { getMissingRequiredFields } from "../../../data/service";
import type { HomeAssistant } from "../../../types";
import { isConfigObject } from "./ui-support";

// Keys of an action that hold other actions
const NESTED_ACTIONS_KEYS = [
  "sequence",
  "then",
  "else",
  "default",
  "parallel",
  "on_complete",
  "on_timeout",
] as const;

const missingFieldError = (path: ConfigPath): ConfigValidationError => ({
  message: "required key not provided",
  path,
  code: "required",
  translation_key: "required",
  translation_domain: null,
  translation_placeholders: {},
});

/**
 * The required fields without a value of the actions in `actions`, as errors
 * with their path. Core accepts such a config, as it only checks the data of
 * an action when it runs it.
 */
export const missingActionFieldErrors = (
  services: HomeAssistant["services"],
  actions: unknown,
  path: ConfigPath
): ConfigValidationError[] =>
  (ensureArray(actions) ?? []).flatMap((action, index) => {
    if (!isConfigObject(action) || action.enabled === false) {
      return [];
    }
    const actionPath = [...path, index];
    if (typeof action.action === "string") {
      return actionFieldErrors(services, action, actionPath);
    }
    const nested = NESTED_ACTIONS_KEYS.flatMap((key) =>
      missingActionFieldErrors(services, action[key], [...actionPath, key])
    );
    if (isConfigObject(action.repeat)) {
      nested.push(
        ...missingActionFieldErrors(services, action.repeat.sequence, [
          ...actionPath,
          "repeat",
          "sequence",
        ])
      );
    }
    (ensureArray(action.choose) ?? []).forEach((option, optionIndex) => {
      if (isConfigObject(option)) {
        nested.push(
          ...missingActionFieldErrors(services, option.sequence, [
            ...actionPath,
            "choose",
            optionIndex,
            "sequence",
          ])
        );
      }
    });
    return nested;
  });

// A template as a whole or in a key can turn into any key
const hasUnknownKeys = (value: unknown): boolean =>
  typeof value === "string"
    ? isTemplate(value)
    : isConfigObject(value) && Object.keys(value).some(isTemplate);

const actionFieldErrors = (
  services: HomeAssistant["services"],
  action: Record<string, unknown>,
  path: ConfigPath
): ConfigValidationError[] => {
  const [domain, name] = (action.action as string).split(".", 2);
  const service = services[domain]?.[name];
  // The fields of an unknown action or with templated data aren't known
  if (
    !service ||
    hasUnknownKeys(action.data) ||
    hasUnknownKeys(action.target) ||
    action.data_template
  ) {
    return [];
  }
  // Core merges the target into the data, so it can fill a required field
  const data = {
    ...(isConfigObject(action.target) ? action.target : {}),
    ...(action.entity_id ? { entity_id: action.entity_id } : {}),
    ...(isConfigObject(action.data) ? action.data : {}),
  };
  return getMissingRequiredFields(service.fields, data).map((key) =>
    missingFieldError([...path, "data", key])
  );
};
