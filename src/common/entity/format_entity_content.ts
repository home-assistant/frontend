import type { HassEntityState } from "home-assistant-js-websocket";
import { STRINGS_SEPARATOR_DOT } from "../const";
import {
  resolveEntityContentParts,
  type EntityContentPart,
  type EntityContentValuePart,
} from "./entity_content";

const SIGNS_WITHOUT_SPACE_AFTER = "([{«“‘";

const SIGNS_WITHOUT_SPACE_BEFORE = ",.:;!?%)]}»”’";

const SIGN_OR_SPACE = /[\p{P}\p{S}\s]/u;

const INVISIBLE_ENDING = /[\p{M}\u200D]+$/u;

const lastCharacterOfText = (part: EntityContentPart): string => {
  if (part.type !== "text") {
    return "";
  }
  const visibleText = part.text.replace(INVISIBLE_ENDING, "");
  const characters = Array.from(visibleText);
  return characters[characters.length - 1] ?? "";
};

const firstCharacterOfText = (part: EntityContentPart): string => {
  if (part.type !== "text") {
    return "";
  }
  return Array.from(part.text)[0] ?? "";
};

const isOneOf = (character: string, signs: string): boolean =>
  character !== "" && signs.includes(character);

const joinsLikeName = (part: EntityContentPart): boolean =>
  part.type === "name" || part.type === "text";

const computeSeparator = (
  previous: EntityContentPart,
  next: EntityContentPart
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
  parts: EntityContentPart[],
  computeValue: (part: EntityContentValuePart) => T | undefined
): (T | string)[] => {
  const computePartValue = (part: EntityContentPart) => {
    if (part.type === "text") {
      return part.text.trim() || undefined;
    }
    return computeValue(part);
  };
  const resolvedParts = resolveEntityContentParts(
    stateObj,
    parts,
    computePartValue
  );

  const line: (T | string)[] = [];
  resolvedParts.forEach((resolved, index) => {
    if (index > 0) {
      line.push(computeSeparator(resolvedParts[index - 1].part, resolved.part));
    }
    line.push(resolved.value);
  });
  return line;
};
