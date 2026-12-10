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

export type EntityContentItem =
  | { type: "name"; name: EntityNameType }
  | { type: "state"; state?: EntityContentStateVariant }
  | { type: "attribute"; attribute: string }
  | { type: "text"; text: string }
  | { type: "entity_id" };

export type EntityContentValueItem = Exclude<
  EntityContentItem,
  { type: "text" }
>;

export type EntityContent = false | string | EntityContentItem[];

export type EntityContentDefault = "name" | "state";

interface EntityContentPart<T> {
  item: EntityContentItem;
  value: T;
}

const NAME_TYPES = new Set<string>(ENTITY_NAME_TYPES);

const DEFAULT_STATE_CONTENT: EntityContentItem[] = [{ type: "state" }];

const DEFAULT_STATE_CONTENT_DOMAINS: Record<string, EntityContentItem[]> = {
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

export const getDefaultStateContentItems = (
  domain: string
): EntityContentItem[] =>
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

export const isEntityContentItemSupported = (
  item: EntityContentItem,
  domain: string
): boolean => {
  if (item.type !== "state" || !item.state) {
    return true;
  }
  return isStateVariantSupported(item.state, domain);
};

const countsAsAttribute = (
  item: EntityContentItem,
  domain: string
): boolean => {
  if (item.type === "attribute") {
    return true;
  }
  return !isEntityContentItemSupported(item, domain);
};

const showsState = (item: EntityContentItem, domain: string): boolean => {
  if (item.type !== "state") {
    return false;
  }
  if (!item.state) {
    return true;
  }
  const variantDomain = ENTITY_CONTENT_STATE_VARIANT_DOMAINS[item.state];
  return variantDomain === domain;
};

export const resolveEntityContentParts = <T>(
  stateObj: HassEntityState,
  items: EntityContentItem[],
  computeValue: (item: EntityContentItem) => T | undefined
): EntityContentPart<T>[] => {
  const domain = computeStateDomain(stateObj);
  const parts = items.map((item) => ({ item, value: computeValue(item) }));

  const attributeParts = parts.filter((part) =>
    countsAsAttribute(part.item, domain)
  );
  const attributesAreEmpty =
    attributeParts.length > 0 &&
    attributeParts.every((part) => part.value === undefined);
  const stateIsShown = items.some((item) => showsState(item, domain));

  if (attributesAreEmpty && !stateIsShown) {
    const stateItem: EntityContentItem = { type: "state" };
    const firstAttributeIndex = parts.indexOf(attributeParts[0]);
    parts[firstAttributeIndex] = {
      item: stateItem,
      value: computeValue(stateItem),
    };
  }

  return parts.filter(
    (part): part is EntityContentPart<T> => part.value !== undefined
  );
};

export const removeEmptyEntityContentItems = (
  items: EntityContentItem[]
): EntityContentItem[] => {
  const filledItems = items.filter(Boolean);
  if (filledItems.length === items.length) {
    return items;
  }
  return filledItems;
};

export const entityNameItemToContentItem = (
  item: EntityNameItem
): EntityContentItem => {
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
  return ensureArray(name).map(entityNameItemToContentItem);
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
  const items = removeEmptyEntityContentItems(content);
  const nameItems: EntityNameItem[] = [];
  items.forEach((item) => {
    if (item.type === "name" && NAME_TYPES.has(item.name)) {
      nameItems.push({ type: item.name });
    }
    if (item.type === "text") {
      nameItems.push({ type: "text", text: item.text });
    }
  });
  if (!nameItems.length || nameItems.length !== items.length) {
    return undefined;
  }
  return nameItems;
};
