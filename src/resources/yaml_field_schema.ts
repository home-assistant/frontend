import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../common/translations/localize";
import type { Selector } from "../data/selector";

/**
 * The keys of one YAML mapping and their scalar values, as far as the YAML
 * editor can read them while the user types. Field schemas use it to pick the
 * keys of a mapping that depend on its content, such as the `trigger` key of a
 * trigger.
 */
export interface YamlMappingView {
  /** The keys present in the mapping, in document order. */
  readonly keys: readonly string[];
  /**
   * The value of a key when it is a scalar or a list of scalars, without
   * quotes. Undefined when the key is missing or holds a mapping.
   */
  value(key: string): string | string[] | undefined;
}

/**
 * Describes a YAML field for editor assistance: completions, hover tooltips
 * and linting in `ha-code-editor`.
 *
 * It maps closely to the fields of trigger, condition and service
 * descriptions, so those can be forwarded with little conversion. It is
 * separate from superstruct structs, which validate at runtime, and from
 * `ha-form` schemas, which drive form UI.
 */
export interface YamlFieldSchema {
  /** Description that is already translated, such as one from the backend. */
  description?: string;
  /**
   * Translation key of the description. Takes precedence over `description`
   * when it resolves to a translation.
   */
  descriptionKey?: LocalizeKeys;
  /** Selector that drives value completions and the type shown on hover. */
  selector?: Selector;
  /** Whether the field must be present. */
  required?: boolean;
  /**
   * Whether the field is accepted but not offered as a completion, such as
   * `service`, which `action` replaced.
   */
  legacy?: boolean;
  /**
   * Whether the options of the selector also match in another case or with
   * spaces.
   */
  ignoreCase?: boolean;
  /** Example value shown on hover. */
  example?: unknown;
  /** Default value shown on hover. */
  default?: unknown;
  /**
   * Keys of the mapping this field holds, or of each mapping in the list it
   * holds.
   */
  fields?: YamlFieldSchemaMap;
  /**
   * Like `fields`, for mappings whose keys depend on their own content, such
   * as the triggers, conditions or actions of a list. Takes precedence over
   * `fields` when it returns a map.
   */
  resolveFields?: (mapping: YamlMappingView) => YamlFieldSchemaMap | undefined;
}

/**
 * A map of YAML key to field schema.
 *
 * Keys are the YAML keys valid at this mapping level. See
 * `allowUnknownFields()` for levels where that set is not known up front.
 */
export type YamlFieldSchemaMap = Record<string, YamlFieldSchema>;

// A WeakSet rather than a property, so spreading a marked map into a new one
// doesn't carry the mark along without the caller asking for it.
const OPEN_MAPS = new WeakSet<YamlFieldSchemaMap>();

/**
 * Mark a `YamlFieldSchemaMap` so the linter does not warn about keys it does
 * not list. Use it where the full set of valid keys is not known, such as
 * device triggers that take integration-specific fields. Returns the same
 * object.
 */
export const allowUnknownFields = (
  map: YamlFieldSchemaMap
): YamlFieldSchemaMap => {
  OPEN_MAPS.add(map);
  return map;
};

/** Whether the map was marked with `allowUnknownFields()`. */
export const hasAllowUnknownFields = (map: YamlFieldSchemaMap): boolean =>
  OPEN_MAPS.has(map);

/** The translated description of a field, if it has one. */
export const describeYamlField = (
  field: YamlFieldSchema,
  localize?: LocalizeFunc
): string | undefined =>
  (field.descriptionKey && localize?.(field.descriptionKey)) ||
  field.description ||
  undefined;

/** The keys a field's mapping value can hold, given that mapping's content. */
export const yamlFieldsFor = (
  field: YamlFieldSchema | undefined,
  mapping: YamlMappingView
): YamlFieldSchemaMap | undefined =>
  field?.resolveFields?.(mapping) ?? field?.fields;

/** The type of a selector, such as `entity` for `{ entity: {} }`. */
export const selectorType = (selector?: Selector): string | undefined =>
  selector ? Object.keys(selector)[0] : undefined;
