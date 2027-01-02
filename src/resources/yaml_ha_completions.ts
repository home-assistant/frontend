/**
 * Field-aware completions, hover tooltips and lint diagnostics for YAML
 * documents described by a `YamlFieldSchema`, such as triggers, conditions,
 * actions, automations and scripts.
 *
 * Everything works on a `YamlOutline` of the document, so completions, hover
 * and lint agree on which field a key or value belongs to.
 *
 * The module is free of Lit and Home Assistant runtime state so it can live in
 * the same lazy chunk as CodeMirror.
 */

import type {
  Completion,
  CompletionContext,
  CompletionResult,
} from "@codemirror/autocomplete";
import { snippetCompletion } from "@codemirror/autocomplete";
import type { Diagnostic } from "@codemirror/lint";
import type { EditorState, Text } from "@codemirror/state";
import type { EditorView, Tooltip } from "@codemirror/view";
import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import { load, YAML11_SCHEMA } from "js-yaml";
import memoizeOne from "memoize-one";
import { ensureArray } from "../common/array/ensure-array";
import { computeDomain } from "../common/entity/compute_domain";
import { getStates } from "../common/entity/get_states";
import type { LocalizeFunc } from "../common/translations/localize";
import type {
  AttributeSelector,
  EntitySelector,
  EntitySelectorFilter,
  Selector,
  SelectSelector,
  StateSelector,
} from "../data/selector";
import "../components/ha-code-editor-yaml-hover";
import type { HassArgHoverContext, JinjaArgType } from "./jinja_ha_completions";
import { buildArgTooltipDom } from "./jinja_ha_completions";
import type {
  YamlFieldSchema,
  YamlFieldSchemaMap,
  YamlMappingView,
} from "./yaml_field_schema";
import {
  describeYamlField,
  hasAllowUnknownFields,
  selectorType,
  yamlFieldsFor,
} from "./yaml_field_schema";
import type {
  YamlOutline,
  YamlOutlineEntry,
  YamlOutlineMapping,
  YamlOutlineToken,
} from "./yaml_outline";
import {
  parseYamlOutline,
  splitYamlFlowSequence,
  stripYamlComment,
  unquoteYamlScalar,
} from "./yaml_outline";

// ---------------------------------------------------------------------------
// Outline and schema resolution
// ---------------------------------------------------------------------------

const fullOutlines = new WeakMap<Text, YamlOutline>();

/** The outline of a document, parsed once per document version. */
const outlineOf = (doc: Text): YamlOutline => {
  let outline = fullOutlines.get(doc);
  if (!outline) {
    outline = parseYamlOutline(doc.toJSON());
    fullOutlines.set(doc, outline);
  }
  return outline;
};

// The completion source and the entity completions in ha-code-editor both ask
// for the outline at the cursor on the same keystroke.
const cursorOutlineOf = memoizeOne(
  (doc: Text, line: number, col: number): YamlOutline =>
    parseYamlOutline(doc.toJSON(), { line, col })
);

const cursorOutline = (state: EditorState, pos: number): YamlOutline => {
  const line = state.doc.lineAt(pos);
  return cursorOutlineOf(state.doc, line.number - 1, pos - line.from);
};

const fieldOf = (
  map: YamlFieldSchemaMap | undefined,
  key: string
): YamlFieldSchema | undefined =>
  map && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;

/** The value of a key or item as a scalar or list of scalars. */
const tokenValue = (token: YamlOutlineToken): string | string[] | undefined => {
  if (token.child?.kind === "sequence") {
    return token.child.items
      .filter((item) => !item.child && item.value)
      .map((item) => unquoteYamlScalar(stripYamlComment(item.value)));
  }
  if (token.child) {
    return undefined;
  }
  const value = stripYamlComment(token.value);
  if (!value) {
    return undefined;
  }
  if (value.startsWith("[")) {
    return splitYamlFlowSequence(value).map((part) =>
      unquoteYamlScalar(part.text)
    );
  }
  return unquoteYamlScalar(value);
};

/**
 * Resolves which field schema applies to each mapping and value of one
 * outline. Results are cached for the lifetime of the resolver.
 */
class YamlSchemaResolver {
  private _views = new Map<YamlOutlineMapping, YamlMappingView>();

  private _fields = new Map<
    YamlOutlineMapping,
    YamlFieldSchemaMap | undefined
  >();

  constructor(private _root: YamlFieldSchema) {}

  public view(mapping?: YamlOutlineMapping): YamlMappingView {
    if (!mapping) {
      return { keys: [], value: () => undefined };
    }
    let view = this._views.get(mapping);
    if (!view) {
      const entries = mapping.entries.filter((entry) => !entry.partial);
      view = {
        keys: entries.map((entry) => entry.key),
        value: (key) => {
          const entry = entries.find((e) => e.key === key);
          return entry ? tokenValue(entry) : undefined;
        },
      };
      this._views.set(mapping, view);
    }
    return view;
  }

  /** The field that describes the value of a key or item. */
  public fieldOfToken(
    token: YamlOutlineToken | undefined
  ): YamlFieldSchema | undefined {
    if (!token) {
      return this._root;
    }
    if (token.kind === "entry") {
      return fieldOf(this.fieldsOf(token.parent), token.key);
    }
    // The items of a list share the field of the key holding the list.
    return this.fieldOfToken(token.parent.owner);
  }

  /** The keys a mapping can hold. */
  public fieldsOf(mapping: YamlOutlineMapping): YamlFieldSchemaMap | undefined {
    if (this._fields.has(mapping)) {
      return this._fields.get(mapping);
    }
    const fields = yamlFieldsFor(
      this.fieldOfToken(mapping.owner),
      this.view(mapping)
    );
    this._fields.set(mapping, fields);
    return fields;
  }
}

/** Whether a field holds a list of mappings. */
const holdsMappingList = (field: YamlFieldSchema): boolean => {
  const type = selectorType(field.selector);
  if (type === "action" || type === "condition" || type === "trigger") {
    return true;
  }
  return (
    type === "object" &&
    !!(field.selector as { object?: { multiple?: boolean } | null }).object
      ?.multiple
  );
};

/** Whether a field holds a mapping or a list of mappings. */
const holdsMappings = (field: YamlFieldSchema): boolean =>
  !!field.fields || !!field.resolveFields || holdsMappingList(field);

// ---------------------------------------------------------------------------
// Value completions driven by the selector
// ---------------------------------------------------------------------------

export interface HaYamlCompletionContext {
  /** Schema of the document. Completions are off without one. */
  schema?: YamlFieldSchema;
  /** Localize callback for descriptions and labels. */
  localize?: LocalizeFunc;
  /** Language for the possible states of an entity. */
  language?: string;
  /** Entity states, for entity filters and for state and attribute values. */
  states?: HassEntityStates;
  /** Completions for entity IDs, with the entity ID as `apply`. */
  entityCompletions?: () => Completion[];
  /** Completions for device IDs. */
  deviceCompletions?: () => Completion[];
  /** Completions for area IDs. */
  areaCompletions?: () => Completion[];
  /** Completions for floor IDs. */
  floorCompletions?: () => Completion[];
  /** Completions for label IDs. */
  labelCompletions?: () => Completion[];
  formatEntityState?: (stateObj: HassEntityState, state?: string) => string;
  formatEntityAttributeName?: (
    stateObj: HassEntityState,
    attribute: string
  ) => string;
}

const BOOLEAN_COMPLETIONS: Completion[] = [
  { label: "true", type: "keyword" },
  { label: "false", type: "keyword" },
];

const matchesEntityFilter = (
  filter: EntitySelectorFilter,
  entityId: string,
  stateObj: HassEntityState | undefined
): boolean => {
  if (
    filter.domain &&
    !ensureArray(filter.domain).includes(computeDomain(entityId))
  ) {
    return false;
  }
  if (filter.device_class) {
    const deviceClass = stateObj?.attributes.device_class;
    if (
      typeof deviceClass !== "string" ||
      !ensureArray(filter.device_class).includes(deviceClass)
    ) {
      return false;
    }
  }
  return true;
};

const entityCompletionsFor = (
  config: EntitySelector["entity"],
  ctx: HaYamlCompletionContext
): Completion[] => {
  const completions = ctx.entityCompletions?.() ?? [];
  if (!config) {
    return completions;
  }
  // Older selectors put the filter on the selector itself.
  const legacy = config as EntitySelectorFilter;
  const filters: EntitySelectorFilter[] = [
    ...ensureArray(config.filter ?? []),
    ...(legacy.domain || legacy.device_class
      ? [{ domain: legacy.domain, device_class: legacy.device_class }]
      : []),
  ];
  const include = config.include_entities;
  const exclude = config.exclude_entities;
  if (!filters.length && !include && !exclude) {
    return completions;
  }
  return completions.filter((completion) => {
    const entityId = completion.apply as string;
    if (include && !include.includes(entityId)) return false;
    if (exclude?.includes(entityId)) return false;
    return (
      !filters.length ||
      filters.some((filter) =>
        matchesEntityFilter(filter, entityId, ctx.states?.[entityId])
      )
    );
  });
};

/** The first entity of the mapping the value belongs to. */
const siblingEntity = (
  siblings: YamlMappingView,
  ctx: HaYamlCompletionContext
): HassEntityState | undefined => {
  const entityIds = siblings.value("entity_id");
  const entityId = Array.isArray(entityIds) ? entityIds[0] : entityIds;
  return entityId ? ctx.states?.[entityId] : undefined;
};

const stateCompletionsFor = (
  config: StateSelector["state"],
  siblings: YamlMappingView,
  ctx: HaYamlCompletionContext
): Completion[] | null => {
  const stateObj = siblingEntity(siblings, ctx);
  if (!stateObj || !ctx.states) return null;
  const attribute = siblings.value("attribute");
  const attributeName = typeof attribute === "string" ? attribute : undefined;
  const hidden = config?.hide_states;
  return getStates(ctx.states, ctx.language ?? "en", stateObj, attributeName)
    .filter((state) => !hidden?.includes(state))
    .map((state) => {
      const formatted = attributeName
        ? undefined
        : ctx.formatEntityState?.(stateObj, state);
      return {
        label: state,
        type: "enum",
        detail: formatted && formatted !== state ? formatted : undefined,
      };
    });
};

const attributeCompletionsFor = (
  config: AttributeSelector["attribute"],
  siblings: YamlMappingView,
  ctx: HaYamlCompletionContext
): Completion[] | null => {
  const stateObj = siblingEntity(siblings, ctx);
  if (!stateObj) return null;
  const hidden = config?.hide_attributes;
  return Object.keys(stateObj.attributes)
    .filter((attribute) => !hidden?.includes(attribute))
    .map((attribute) => {
      const name = ctx.formatEntityAttributeName?.(stateObj, attribute);
      return {
        label: attribute,
        type: "property",
        detail: name && name !== attribute ? name : undefined,
      };
    });
};

const templateCompletions = (
  ctx: HaYamlCompletionContext,
  quoted: boolean
): Completion[] => {
  // A plain YAML value can't start with "{", so wrap the template in quotes
  // unless the user already typed one.
  const q = quoted ? "" : '"';
  return [
    snippetCompletion(`${q}{{ \${} }}${q}`, {
      label: `${q}{{ }}${q}`,
      type: "text",
      detail: ctx.localize?.("ui.components.yaml-editor.schema.jinja_template"),
    }),
    snippetCompletion(`${q}{% \${} %}${q}`, {
      label: `${q}{% %}${q}`,
      type: "text",
      detail: ctx.localize?.("ui.components.yaml-editor.schema.jinja_block"),
    }),
  ];
};

const selectOptions = (
  selector: SelectSelector
): { value: string; label?: string; description?: string }[] =>
  (selector.select?.options ?? []).map((option) =>
    typeof option === "string" ? { value: option } : option
  );

/**
 * A string as a YAML scalar, quoted when YAML would read it as something else:
 * a plain `on` is a boolean, and the state `21` a number.
 */
const yamlString = (value: string): string => {
  // IDs such as `light.turn_on` are never anything but a string.
  if (/^[a-z]\w*\.\w+$/i.test(value)) return value;
  try {
    // In a flow sequence, where fewer characters can go without quotes.
    const loaded = load(`[${value}]`, { schema: YAML11_SCHEMA });
    if (Array.isArray(loaded) && loaded.length === 1 && loaded[0] === value) {
      return value;
    }
  } catch (_err) {
    // Not valid without quotes.
  }
  return JSON.stringify(value);
};

const quoteCompletion = (completion: Completion): Completion => {
  const value = completion.apply ?? completion.label;
  if (typeof value !== "string") return completion;
  const text = yamlString(value);
  return text === value ? completion : { ...completion, apply: text };
};

/** Completions for a selector whose values are strings, not quoted yet. */
const stringCompletions = (
  selector: Selector,
  siblings: YamlMappingView,
  ctx: HaYamlCompletionContext
): Completion[] | null => {
  if ("select" in selector) {
    return selectOptions(selector as SelectSelector).map((option) => ({
      label: option.value,
      type: "enum",
      detail:
        option.label && option.label !== option.value
          ? option.label
          : undefined,
      info: option.description,
    }));
  }
  if ("entity" in selector) {
    return entityCompletionsFor((selector as EntitySelector).entity, ctx);
  }
  if ("device" in selector) {
    return ctx.deviceCompletions?.() ?? null;
  }
  if ("area" in selector) {
    return ctx.areaCompletions?.() ?? null;
  }
  if ("floor" in selector) {
    return ctx.floorCompletions?.() ?? null;
  }
  if ("label" in selector) {
    return ctx.labelCompletions?.() ?? null;
  }
  if ("state" in selector) {
    return stateCompletionsFor(
      (selector as StateSelector).state,
      siblings,
      ctx
    );
  }
  if ("attribute" in selector) {
    return attributeCompletionsFor(
      (selector as AttributeSelector).attribute,
      siblings,
      ctx
    );
  }
  return null;
};

const valueCompletions = (
  field: YamlFieldSchema,
  siblings: YamlMappingView,
  ctx: HaYamlCompletionContext,
  quoted: boolean
): Completion[] | null => {
  const { selector } = field;
  if (!selector) return null;

  if ("boolean" in selector) {
    return quoted ? null : BOOLEAN_COMPLETIONS;
  }
  if ("template" in selector) {
    return templateCompletions(ctx, quoted);
  }
  const completions = stringCompletions(selector, siblings, ctx);
  return quoted || !completions
    ? completions
    : completions.map(quoteCompletion);
};

// ---------------------------------------------------------------------------
// Completion source
// ---------------------------------------------------------------------------

const KEY_VALID_FOR = /^[\w-]*$/;
const VALUE_VALID_FOR = /^[^\s,[\]{}#"']*$/;

interface ValueTarget {
  from: number;
  typed: string;
  /** The quote the value is in. */
  quote?: string;
  /** Whether the value is an item of a flow sequence. */
  inFlow?: boolean;
}

/**
 * Where the value being typed starts, inside quotes or after the last comma
 * of a flow sequence. Undefined when the cursor is somewhere no value
 * completion fits, such as in a template or a comment.
 */
const valueTarget = (value: string, from: number): ValueTarget | undefined => {
  if (value.startsWith("[")) {
    const separator = Math.max(value.lastIndexOf("["), value.lastIndexOf(","));
    if (value.includes("]", separator)) return undefined;
    const after = value.slice(separator + 1);
    const start = after.length - after.trimStart().length;
    const target = valueTarget(after.trimStart(), from + separator + 1 + start);
    return target && { ...target, inFlow: true };
  }
  if (value.startsWith('"') || value.startsWith("'")) {
    const typed = value.slice(1);
    if (typed.includes(value[0]) || /^[{]/.test(typed)) return undefined;
    return { from: from + 1, typed, quote: value[0] };
  }
  if (/^[{|>&*!#]/.test(value) || /\s#/.test(value)) {
    return undefined;
  }
  return { from, typed: value };
};

/**
 * How much of the text after the cursor belongs to the value being typed.
 * Undefined when another value starts there.
 */
const valueRest = (target: ValueTarget, after: string): number | undefined => {
  if (target.quote) {
    const end = after.indexOf(target.quote);
    return end === -1 ? after.trimEnd().length : end;
  }
  const rest = target.inFlow
    ? /^[^,\]]*/.exec(after)![0].trimEnd()
    : stripYamlComment(after);
  return /^\s*["'[{|>&*!]/.test(rest) ? undefined : rest.length;
};

const indentation = (col: number) => " ".repeat(col);

/** The text inserted for a key, ready for its value. */
const keyApply = (key: string, field: YamlFieldSchema, col: number) => {
  if (holdsMappingList(field)) {
    return `${key}:\n${indentation(col + 2)}- `;
  }
  if (holdsMappings(field)) {
    return `${key}:\n${indentation(col + 2)}`;
  }
  return `${key}: `;
};

const keyCompletions = (
  fields: YamlFieldSchemaMap,
  used: Set<string>,
  col: number,
  ctx: HaYamlCompletionContext,
  replacesKey: boolean
): Completion[] => {
  const required = ctx.localize?.("ui.components.yaml-editor.schema.required");
  return Object.entries(fields)
    .filter(([key, field]) => !used.has(key) && !field.legacy)
    .map(([key, field]) => ({
      label: key,
      // Picking a "yaml-key" opens the completions for its value.
      type: replacesKey ? "property" : "yaml-key",
      detail: field.required ? required : undefined,
      info: describeYamlField(field, ctx.localize),
      // When the key already has a colon after the cursor, only the name is
      // replaced.
      apply: replacesKey ? key : keyApply(key, field, col),
      boost: field.required ? 10 : 0,
    }));
};

interface YamlCursorField {
  resolver: YamlSchemaResolver;
  outline: YamlOutline;
  token: YamlOutlineToken;
}

const cursorField = (
  state: EditorState,
  pos: number,
  schema: YamlFieldSchema
): YamlCursorField | undefined => {
  const outline = cursorOutline(state, pos);
  const token = outline.cursorToken;
  if (!token) return undefined;
  return { resolver: new YamlSchemaResolver(schema), outline, token };
};

// Selectors this source completes values for.
const COMPLETED_SELECTORS = new Set([
  "area",
  "attribute",
  "boolean",
  "device",
  "entity",
  "floor",
  "label",
  "select",
  "state",
  "template",
]);

/**
 * Whether the schema knows which values fit at the cursor. Lets other
 * completion sources stay out of the way only where this one knows better.
 */
export const yamlSchemaCompletesValue = (
  state: EditorState,
  pos: number,
  schema: YamlFieldSchema
): boolean => {
  const cursor = cursorField(state, pos, schema);
  if (!cursor) return false;
  const { token, resolver } = cursor;
  if (token.kind === "entry" && token.partial) return false;
  // Flow mappings are not outlined, so their keys are not known.
  if (token.value.startsWith("{")) return false;
  const type = selectorType(resolver.fieldOfToken(token)?.selector);
  return !!type && COMPLETED_SELECTORS.has(type);
};

const keyResult = (
  context: CompletionContext,
  fields: YamlFieldSchemaMap | undefined,
  used: Set<string>,
  col: number,
  from: number,
  ctx: HaYamlCompletionContext
): CompletionResult | null => {
  if (!fields) return null;
  const line = context.state.doc.lineAt(context.pos);
  const after = line.text.slice(context.pos - line.from);
  // Typing in the middle of an existing key, such as `ent|ity_id: x`.
  const rest = /^[\w-]*(?=[ \t]*:(?:[ \t]|$))/.exec(after);
  const options = keyCompletions(fields, used, col, ctx, !!rest);
  if (!options.length) return null;
  return {
    from,
    to: rest ? context.pos + rest[0].length : undefined,
    options,
    validFor: KEY_VALID_FOR,
  };
};

const valueResult = (
  context: CompletionContext,
  field: YamlFieldSchema | undefined,
  siblings: YamlMappingView,
  value: string,
  valueFrom: number,
  ctx: HaYamlCompletionContext
): CompletionResult | null => {
  if (!field) return null;
  const target = valueTarget(value, valueFrom);
  if (!target) return null;
  const line = context.state.doc.lineAt(context.pos);
  const rest = valueRest(target, line.text.slice(context.pos - line.from));
  if (rest === undefined) return null;
  const options = valueCompletions(field, siblings, ctx, !!target.quote);
  if (!options?.length) return null;
  return {
    from: target.from,
    to: rest ? context.pos + rest : undefined,
    options,
    validFor: VALUE_VALID_FOR,
  };
};

/**
 * Returns a CodeMirror completion source for field-aware YAML completions:
 * keys at the cursor's level and values driven by the field's selector.
 *
 * `getContext` is called on every request, so a schema or registry that
 * changes after the editor was created is picked up.
 */
export const haYamlCompletionSource =
  (getContext: () => HaYamlCompletionContext) =>
  (context: CompletionContext): CompletionResult | null => {
    const ctx = getContext();
    if (!ctx.schema) return null;
    const cursor = cursorField(context.state, context.pos, ctx.schema);
    if (!cursor) return null;
    const { token, resolver } = cursor;

    if (token.kind === "entry") {
      const mapping = token.parent;
      if (token.partial) {
        // Next to the dashes of a list, a key would not be part of the list.
        const { owner } = mapping;
        if ((owner ? owner.child : cursor.outline.root) !== mapping) {
          return null;
        }
        const used = new Set(
          mapping.entries.filter((e) => e !== token).map((e) => e.key)
        );
        return keyResult(
          context,
          resolver.fieldsOf(mapping),
          used,
          token.keyFrom - context.state.doc.lineAt(token.keyFrom).from,
          token.keyFrom,
          ctx
        );
      }
      if (!token.separated) return null;
      return valueResult(
        context,
        resolver.fieldOfToken(token),
        resolver.view(mapping),
        token.value,
        token.valueFrom,
        ctx
      );
    }

    // A list item: the start of a mapping in a list of mappings, or a value.
    if (token.valueFrom === token.dashFrom + 1) return null;
    const field = resolver.fieldOfToken(token);
    if (!field) return null;
    const owner = token.parent.owner;
    const siblings = resolver.view(
      owner?.kind === "entry" ? owner.parent : undefined
    );
    if (holdsMappings(field) && /^[\w-]*$/.test(token.value)) {
      const line = context.state.doc.lineAt(token.valueFrom);
      const col = token.valueFrom - line.from;
      // The other keys of the item, when its first key is being typed.
      const view = resolver.view(
        token.child?.kind === "mapping" && token.child.col === col
          ? token.child
          : undefined
      );
      return keyResult(
        context,
        yamlFieldsFor(field, view),
        new Set(view.keys),
        col,
        token.valueFrom,
        ctx
      );
    }
    return valueResult(
      context,
      field,
      siblings,
      token.value,
      token.valueFrom,
      ctx
    );
  };

// ---------------------------------------------------------------------------
// Hover tooltip source
// ---------------------------------------------------------------------------

/**
 * Selector types whose values are Home Assistant IDs, mapped to the Jinja
 * argument type that renders a tooltip for them.
 */
const SELECTOR_ARG_TYPES: Record<string, JinjaArgType | undefined> = {
  entity: "entity_id",
  device: "device_id",
  area: "area_id",
  floor: "floor_id",
  label: "label_id",
};

export interface HaYamlHoverContext {
  /** Schema of the document. */
  schema: YamlFieldSchema;
  /** Localize callback for descriptions and labels. */
  localize?: LocalizeFunc;
  /** Home Assistant data for tooltips on entity, device and area values. */
  hassContext?: HassArgHoverContext;
}

const tokenAt = (
  outline: YamlOutline,
  pos: number
): { token: YamlOutlineToken; onKey: boolean } | undefined => {
  for (const token of outline.tokens) {
    if (
      token.kind === "entry" &&
      token.keyFrom < token.keyTo &&
      pos >= token.keyFrom &&
      pos <= token.keyTo
    ) {
      return { token, onKey: true };
    }
    if (token.value && pos >= token.valueFrom && pos <= token.valueTo) {
      return { token, onKey: false };
    }
  }
  return undefined;
};

/** The scalar under the cursor in a value, which may be a flow sequence. */
const scalarAt = (
  token: YamlOutlineToken,
  pos: number
): { text: string; from: number; to: number } | undefined => {
  const value = stripYamlComment(token.value);
  if (!value || pos > token.valueFrom + value.length) return undefined;
  if (!value.startsWith("[")) {
    return {
      text: unquoteYamlScalar(value),
      from: token.valueFrom,
      to: token.valueFrom + value.length,
    };
  }
  const part = splitYamlFlowSequence(value).find(
    ({ text, offset }) =>
      pos >= token.valueFrom + offset &&
      pos <= token.valueFrom + offset + text.length
  );
  return part
    ? {
        text: unquoteYamlScalar(part.text),
        from: token.valueFrom + part.offset,
        to: token.valueFrom + part.offset + part.text.length,
      }
    : undefined;
};

/**
 * A `hoverTooltip` source: the description of a key, or details of the
 * entity, device, area, floor or label a value refers to.
 */
export const haYamlHoverSource = (
  view: EditorView,
  pos: number,
  ctx: HaYamlHoverContext
): Tooltip | null => {
  const outline = outlineOf(view.state.doc);
  const hit = tokenAt(outline, pos);
  if (!hit) return null;
  const resolver = new YamlSchemaResolver(ctx.schema);
  const field = resolver.fieldOfToken(hit.token);
  if (!field) return null;

  if (hit.onKey) {
    const entry = hit.token as YamlOutlineEntry;
    return {
      pos: entry.keyFrom,
      end: entry.keyTo,
      above: true,
      create: () => {
        const dom = document.createElement("ha-code-editor-yaml-hover");
        dom.fieldName = entry.key;
        dom.fieldSchema = field;
        dom.localize = ctx.localize;
        return { dom };
      },
    };
  }

  const argType = SELECTOR_ARG_TYPES[selectorType(field.selector) ?? ""];
  if (!argType || !ctx.hassContext) return null;
  const scalar = scalarAt(hit.token, pos);
  if (!scalar) return null;
  const dom = buildArgTooltipDom(argType, scalar.text, ctx.hassContext);
  if (!dom) return null;
  return {
    pos: scalar.from,
    end: scalar.to,
    above: true,
    create: () => ({ dom }),
  };
};

// ---------------------------------------------------------------------------
// Linting
// ---------------------------------------------------------------------------

const looseOption = (value: string) => value.toLowerCase().replace(/\s/g, "");

/** Values that only say what they are elsewhere, such as in a block scalar. */
const isTemplateOrAlias = (value: string) =>
  value.includes("{{") || value.includes("{%") || /^[*!&|>]/.test(value);

/**
 * Produces lint diagnostics for a YAML document, at every mapping level the
 * schema describes:
 *   - keys the schema doesn't know, unless the level was marked with
 *     `allowUnknownFields()`
 *   - required keys that are missing
 *   - values that are not one of the options of a select
 *
 * All are warnings: Home Assistant decides what is valid, not the schema.
 */
export const haYamlLintSource = (
  view: EditorView,
  schema: YamlFieldSchema,
  localize?: LocalizeFunc
): Diagnostic[] => {
  const outline = outlineOf(view.state.doc);
  if (!outline.root) return [];
  const resolver = new YamlSchemaResolver(schema);
  const diagnostics: Diagnostic[] = [];

  const lintValue = (token: YamlOutlineToken, field: YamlFieldSchema) => {
    const selector = field.selector as SelectSelector | undefined;
    if (!selector?.select || selector.select.custom_value) return;
    const options = selectOptions(selector).map((option) => option.value);
    if (!options.length) return;
    const isOption = (text: string) =>
      options.includes(text) ||
      (field.ignoreCase &&
        options.some((option) => looseOption(option) === looseOption(text)));
    const value = stripYamlComment(token.value);
    const scalars = value.startsWith("[")
      ? splitYamlFlowSequence(value)
      : value
        ? [{ text: value, offset: 0 }]
        : [];
    for (const scalar of scalars) {
      const text = unquoteYamlScalar(scalar.text);
      if (isTemplateOrAlias(scalar.text) || isOption(text)) continue;
      diagnostics.push({
        from: token.valueFrom + scalar.offset,
        to: token.valueFrom + scalar.offset + scalar.text.length,
        severity: "warning",
        message:
          localize?.("ui.components.yaml-editor.schema.unknown_value", {
            value: text,
            options: options.join(", "),
          }) ||
          `Unknown value "${text}". Expected one of: ${options.join(", ")}`,
      });
    }
  };

  const lintToken = (token: YamlOutlineToken) => {
    if (token.child?.kind === "mapping") {
      lintMapping(token.child);
    } else if (token.child?.kind === "sequence") {
      token.child.items.forEach(lintToken);
    } else {
      const field = resolver.fieldOfToken(token);
      if (field) lintValue(token, field);
    }
  };

  const lintMapping = (mapping: YamlOutlineMapping) => {
    const fields = resolver.fieldsOf(mapping);
    if (!fields || !mapping.entries.length) return;
    // A merge key brings in keys from elsewhere, so the type of the mapping
    // and the keys it holds aren't known.
    const merged = mapping.entries.some((entry) => entry.key === "<<");
    const open = merged || hasAllowUnknownFields(fields);
    const present = new Set<string>();

    for (const entry of mapping.entries) {
      present.add(entry.key);
      if (fieldOf(fields, entry.key)) {
        lintToken(entry);
      } else if (!open) {
        diagnostics.push({
          from: entry.keyFrom,
          to: entry.keyTo,
          severity: "warning",
          message:
            localize?.("ui.components.yaml-editor.schema.unknown_field", {
              field: entry.key,
            }) || `Unknown field "${entry.key}"`,
        });
      }
    }

    if (merged) return;

    // Point missing keys at the key or list item holding the mapping, or at
    // its first key for the document itself.
    const owner = mapping.owner;
    const anchor =
      owner?.kind === "entry"
        ? { from: owner.keyFrom, to: owner.keyTo }
        : owner?.kind === "item"
          ? { from: owner.dashFrom, to: owner.dashFrom + 1 }
          : { from: mapping.entries[0].keyFrom, to: mapping.entries[0].keyTo };
    for (const [key, field] of Object.entries(fields)) {
      if (field.required && !present.has(key)) {
        diagnostics.push({
          ...anchor,
          severity: "warning",
          message:
            localize?.("ui.components.yaml-editor.schema.missing_field", {
              field: key,
            }) || `Required field "${key}" is missing`,
        });
      }
    }
  };

  if (outline.root.kind === "mapping") {
    lintMapping(outline.root);
  } else {
    outline.root.items.forEach(lintToken);
  }
  return diagnostics;
};
