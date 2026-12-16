import type { ConfigPath } from "../common/util/config-path";
import type { HomeAssistant } from "../types";

export interface ConfigValidationError {
  message: string;
  /** The path in the config as it was sent, `[]` when core does not know. */
  path: ConfigPath;
  code: string | null;
  translation_key: string | null;
  translation_domain: string | null;
  translation_placeholders: Record<string, unknown>;
}

export interface ValidConfig {
  valid: true;
  error: null;
  errors: [];
}

export interface InvalidConfig {
  valid: false;
  error: string;
  /** Paths are relative to the section. */
  errors: ConfigValidationError[];
}

type ValidKeys = "triggers" | "actions" | "conditions";

export type ValidationSectionKeys = Partial<Record<ValidKeys, string>>;

export const validateConfig = <T extends Partial<Record<ValidKeys, unknown>>>(
  callWS: HomeAssistant["callWS"],
  config: T
): Promise<Record<keyof T, ValidConfig | InvalidConfig>> =>
  callWS({
    type: "validate_config",
    ...config,
  });

/**
 * Flattens a `validate_config` result into errors with paths from the config
 * root. `sectionKeys` names the config key of a section when it differs from
 * the key it is validated under, e.g. `{ actions: "sequence" }` for scripts.
 */
export const validationResultErrors = (
  result: Partial<Record<ValidKeys, ValidConfig | InvalidConfig>>,
  sectionKeys: ValidationSectionKeys = {}
): ConfigValidationError[] =>
  (Object.keys(result) as ValidKeys[]).flatMap((key) => {
    const sectionKey = sectionKeys[key] ?? key;
    return (result[key]?.errors ?? []).map((error) => ({
      ...error,
      path: [sectionKey, ...error.path],
    }));
  });

export const validateConfigErrors = async (
  callWS: HomeAssistant["callWS"],
  config: Partial<Record<ValidKeys, unknown>>,
  sectionKeys?: ValidationSectionKeys
): Promise<ConfigValidationError[]> =>
  validationResultErrors(await validateConfig(callWS, config), sectionKeys);

export interface ConfigSaveError {
  message: string;
  errors: ConfigValidationError[];
}

/**
 * Reads the errors of a failed config save. Errors that are not about the
 * config, like a network error, only have a message.
 */
export const parseConfigSaveError = (err: unknown): ConfigSaveError => {
  const { body, error } = (err ?? {}) as { body?: unknown; error?: unknown };
  const bodyObject =
    body && typeof body === "object"
      ? (body as { message?: unknown; errors?: unknown })
      : undefined;
  const message = String(
    bodyObject?.message ||
      error ||
      (typeof body === "string" && body) ||
      (err instanceof Error && err.message) ||
      err
  );
  return {
    message,
    errors: Array.isArray(bodyObject?.errors)
      ? (bodyObject.errors as ConfigValidationError[])
      : [],
  };
};
