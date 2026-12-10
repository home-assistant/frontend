import type { HassEntityState } from "home-assistant-js-websocket";
import { STRINGS_SEPARATOR_DOT } from "../const";
import {
  resolveEntityContentParts,
  type EntityContentItem,
  type EntityContentValueItem,
} from "./entity_content";

const SIGNS_WITHOUT_SPACE_AFTER = "([{«“‘";

const SIGNS_WITHOUT_SPACE_BEFORE = ",.:;!?%)]}»”’";

const SIGN_OR_SPACE = /[\p{P}\p{S}\s]/u;

const lastCharacterOfText = (item: EntityContentItem): string => {
  if (item.type !== "text") {
    return "";
  }
  return item.text.slice(-1);
};

const firstCharacterOfText = (item: EntityContentItem): string => {
  if (item.type !== "text") {
    return "";
  }
  return item.text.slice(0, 1);
};

const isOneOf = (character: string, signs: string): boolean =>
  character !== "" && signs.includes(character);

const joinsLikeName = (item: EntityContentItem): boolean =>
  item.type === "name" || item.type === "text";

const computeSeparator = (
  previous: EntityContentItem,
  next: EntityContentItem
): string => {
  const before = lastCharacterOfText(previous);
  const after = firstCharacterOfText(next);

  if (
    isOneOf(before, SIGNS_WITHOUT_SPACE_AFTER) ||
    isOneOf(after, SIGNS_WITHOUT_SPACE_BEFORE)
  ) {
    return "";
  }
  if (SIGN_OR_SPACE.test(before) || SIGN_OR_SPACE.test(after)) {
    return " ";
  }
  if (joinsLikeName(previous) && joinsLikeName(next)) {
    return " ";
  }
  return STRINGS_SEPARATOR_DOT;
};

export const formatEntityContent = <T>(
  stateObj: HassEntityState,
  items: EntityContentItem[],
  computeValue: (item: EntityContentValueItem) => T | undefined
): (T | string)[] => {
  const computeItemValue = (item: EntityContentItem) => {
    if (item.type === "text") {
      return item.text.trim() || undefined;
    }
    return computeValue(item);
  };
  const parts = resolveEntityContentParts(stateObj, items, computeItemValue);

  const line: (T | string)[] = [];
  parts.forEach((part, index) => {
    if (index > 0) {
      line.push(computeSeparator(parts[index - 1].item, part.item));
    }
    line.push(part.value);
  });
  return line;
};
