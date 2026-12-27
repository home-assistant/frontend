import type { HassEntityState } from "home-assistant-js-websocket";
import { ensureArray } from "../array/ensure-array";
import { computeStateDomain } from "./compute_state_domain";
import {
  ENTITY_NAME_TYPES,
  type EntityNameItem,
  type EntityNameType,
} from "./entity_name_config";

export const ENTITY_CONTENT_TYPES = [
  "name",
  "state",
  "attribute",
  "text",
] as const;

export type EntityContentType = (typeof ENTITY_CONTENT_TYPES)[number];

export const ENTITY_CONTENT_STATE_VARIANTS = [
  "last_changed",
  "last_updated",
  "remaining_time",
  "install_status",
] as const;

export type EntityContentStateVariant =
  (typeof ENTITY_CONTENT_STATE_VARIANTS)[number];

const ENTITY_CONTENT_STATE_VARIANT_DOMAINS: Partial<
  Record<EntityContentStateVariant, string>
> = {
  remaining_time: "timer",
  install_status: "update",
};

export type EntityContentPart =
  | { type: "name"; name: EntityNameType }
  | { type: "state"; state?: EntityContentStateVariant }
  | { type: "attribute"; attribute: string }
  | { type: "text"; text: string }
  | { type: "entity_id" };

export type EntityContentValuePart = Exclude<
  EntityContentPart,
  { type: "text" }
>;

export type EntityContent = false | string | EntityContentPart[];

export type EntityContentDefault = "name" | "state";

interface ResolvedEntityContentPart<T> {
  part: EntityContentPart;
  value: T;
}

const NAME_TYPES = new Set<string>(ENTITY_NAME_TYPES);

export const DEFAULT_NAME_PARTS: EntityContentPart[] = [
  { type: "name", name: "device" },
  { type: "name", name: "entity" },
];

const DEFAULT_STATE_CONTENT: EntityContentPart[] = [{ type: "state" }];

const DEFAULT_STATE_CONTENT_DOMAINS: Record<string, EntityContentPart[]> = {
  climate: [
    { type: "state" },
    { type: "attribute", attribute: "current_temperature" },
  ],
  cover: [
    { type: "state" },
    { type: "attribute", attribute: "current_position" },
  ],
  fan: [{ type: "attribute", attribute: "percentage" }],
  humidifier: [
    { type: "state" },
    { type: "attribute", attribute: "current_humidity" },
  ],
  light: [{ type: "attribute", attribute: "brightness" }],
  timer: [{ type: "state", state: "remaining_time" }],
  update: [{ type: "state", state: "install_status" }],
  valve: [
    { type: "state" },
    { type: "attribute", attribute: "current_position" },
  ],
};

export const getDefaultStateContentParts = (
  domain: string
): EntityContentPart[] =>
  DEFAULT_STATE_CONTENT_DOMAINS[domain] ?? DEFAULT_STATE_CONTENT;

export const isEmptyEntityContent = (content?: EntityContent): boolean => {
  if (content === false || content === "") {
    return true;
  }
  return Array.isArray(content) && content.length === 0;
};

const isStateVariantSupported = (
  variant: EntityContentStateVariant,
  domain: string
): boolean => {
  const variantDomain = ENTITY_CONTENT_STATE_VARIANT_DOMAINS[variant];
  return !variantDomain || variantDomain === domain;
};

export const isEntityContentPartSupported = (
  part: EntityContentPart,
  domain: string
): boolean => {
  if (part.type !== "state" || !part.state) {
    return true;
  }
  return isStateVariantSupported(part.state, domain);
};

const countsAsAttribute = (
  part: EntityContentPart,
  domain: string
): boolean => {
  if (part.type === "attribute") {
    return true;
  }
  return !isEntityContentPartSupported(part, domain);
};

const showsState = (part: EntityContentPart, domain: string): boolean => {
  if (part.type !== "state") {
    return false;
  }
  if (!part.state) {
    return true;
  }
  const variantDomain = ENTITY_CONTENT_STATE_VARIANT_DOMAINS[part.state];
  return variantDomain === domain;
};

export const resolveEntityContentParts = <T>(
  stateObj: HassEntityState,
  parts: EntityContentPart[],
  computeValue: (part: EntityContentPart) => T | undefined
): ResolvedEntityContentPart<T>[] => {
  const domain = computeStateDomain(stateObj);
  const resolvedParts = parts.map((part) => ({
    part,
    value: computeValue(part),
  }));

  const resolvedAttributes = resolvedParts.filter((resolved) =>
    countsAsAttribute(resolved.part, domain)
  );
  const attributesAreEmpty =
    resolvedAttributes.length > 0 &&
    resolvedAttributes.every((resolved) => resolved.value === undefined);
  const stateIsShown = parts.some((part) => showsState(part, domain));

  if (attributesAreEmpty && !stateIsShown) {
    const statePart: EntityContentPart = { type: "state" };
    const firstAttributeIndex = resolvedParts.indexOf(resolvedAttributes[0]);
    resolvedParts[firstAttributeIndex] = {
      part: statePart,
      value: computeValue(statePart),
    };
  }

  return resolvedParts.filter(
    (resolved): resolved is ResolvedEntityContentPart<T> =>
      resolved.value !== undefined
  );
};

export const removeEmptyEntityContentParts = (
  parts: EntityContentPart[]
): EntityContentPart[] => {
  const filledParts = parts.filter(Boolean);
  if (filledParts.length === parts.length) {
    return parts;
  }
  return filledParts;
};

export const entityContentToParts = (
  content: EntityContent | undefined,
  defaultParts: EntityContentPart[]
): EntityContentPart[] => {
  if (content === undefined) {
    return defaultParts;
  }
  if (!Array.isArray(content)) {
    return [];
  }
  return removeEmptyEntityContentParts(content);
};

export const entityNameItemToContentPart = (
  item: EntityNameItem
): EntityContentPart => {
  if (item.type === "text") {
    return { type: "text", text: item.text };
  }
  return { type: "name", name: item.type };
};

export const entityNameToContent = (
  name?: string | EntityNameItem | EntityNameItem[]
): EntityContent | undefined => {
  if (name == null) {
    return undefined;
  }
  if (typeof name === "string") {
    return name;
  }
  return ensureArray(name).map(entityNameItemToContentPart);
};

export const entityContentToEntityName = (
  content?: EntityContent
): string | EntityNameItem[] | undefined => {
  if (!content) {
    return undefined;
  }
  if (typeof content === "string") {
    return content;
  }
  const parts = removeEmptyEntityContentParts(content);
  const nameItems: EntityNameItem[] = [];
  parts.forEach((part) => {
    if (part.type === "name" && NAME_TYPES.has(part.name)) {
      nameItems.push({ type: part.name });
    }
    if (part.type === "text") {
      nameItems.push({ type: "text", text: part.text });
    }
  });
  if (!nameItems.length || nameItems.length !== parts.length) {
    return undefined;
  }
  return nameItems;
};
