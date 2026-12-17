import { describe, expect, it } from "vitest";
import type { EntityContentPart } from "../../../src/common/entity/entity_content";
import { formatEntityContent } from "../../../src/common/entity/format_entity_content";
import { mockStateObj } from "./context/context-mock";

const LIGHT = mockStateObj({ entity_id: "light.bar_lamp" });

const VALUES: Record<string, string> = {
  entity: "Bar lamp",
  device: "Hue Go",
  area: "Living room",
  state: "On",
  last_changed: "5 minutes ago",
  brightness: "68 %",
  color_temp: "2700 K",
  entity_id: "light.bar_lamp",
};

const ENTITY: EntityContentPart = { type: "name", name: "entity" };
const DEVICE: EntityContentPart = { type: "name", name: "device" };
const AREA: EntityContentPart = { type: "name", name: "area" };
const STATE: EntityContentPart = { type: "state" };
const LAST_CHANGED: EntityContentPart = {
  type: "state",
  state: "last_changed",
};
const REMAINING_TIME: EntityContentPart = {
  type: "state",
  state: "remaining_time",
};
const BRIGHTNESS: EntityContentPart = {
  type: "attribute",
  attribute: "brightness",
};
const COLOR_TEMP: EntityContentPart = {
  type: "attribute",
  attribute: "color_temp",
};
const ENTITY_ID: EntityContentPart = { type: "entity_id" };

const text = (value: string): EntityContentPart => ({
  type: "text",
  text: value,
});

const valueKey = (part: EntityContentPart): string => {
  if (part.type === "name") {
    return part.name;
  }
  if (part.type === "attribute") {
    return part.attribute;
  }
  if (part.type === "state") {
    return part.state ?? "state";
  }
  return part.type;
};

const format = (parts: EntityContentPart[], empty: string[] = []): string => {
  const line = formatEntityContent(LIGHT, parts, (part) => {
    const key = valueKey(part);
    if (empty.includes(key)) {
      return undefined;
    }
    return VALUES[key];
  });
  return line.join("");
};

describe("formatEntityContent", () => {
  describe("names and texts are joined with a space", () => {
    it.each<[string, EntityContentPart[]]>([
      ["Bar lamp", [ENTITY]],
      ["Living room Bar lamp", [AREA, ENTITY]],
      ["Living room Hue Go Bar lamp", [AREA, DEVICE, ENTITY]],
      ["Front left", [text("Front left")]],
      ["Living room lamp", [AREA, text("lamp")]],
      ["My Bar lamp", [text("My"), ENTITY]],
      ["Front left lamp", [text("Front left"), text("lamp")]],
    ])("%s", (expected, parts) => {
      expect(format(parts)).toBe(expected);
    });
  });

  describe("values are joined with a dot", () => {
    it.each<[string, EntityContentPart[]]>([
      ["On", [STATE]],
      ["On · 68 %", [STATE, BRIGHTNESS]],
      ["68 % · 2700 K", [BRIGHTNESS, COLOR_TEMP]],
      ["On · 5 minutes ago", [STATE, LAST_CHANGED]],
      ["Living room · On", [AREA, STATE]],
      ["On · Bar lamp", [STATE, ENTITY]],
      ["Living room Bar lamp · On · 68 %", [AREA, ENTITY, STATE, BRIGHTNESS]],
      ["Bar lamp · light.bar_lamp", [ENTITY, ENTITY_ID]],
      ["Front left · On", [text("Front left"), STATE]],
      ["Living room lamp · On", [AREA, text("lamp"), STATE]],
      ["On · since · 5 minutes ago", [STATE, text("since"), LAST_CHANGED]],
    ])("%s", (expected, parts) => {
      expect(format(parts)).toBe(expected);
    });
  });

  describe("a sign or a space at the edge of a text replaces the dot with a space", () => {
    it.each<[string, EntityContentPart[]]>([
      ["Temp: On", [text("Temp:"), STATE]],
      ["On - 68 %", [STATE, text("-"), BRIGHTNESS]],
      ["On · Living room", [STATE, text("·"), AREA]],
      ["On | 68 %", [STATE, text("|"), BRIGHTNESS]],
      ["On since 5 minutes ago", [STATE, text(" since "), LAST_CHANGED]],
      ["Front left On", [text("Front left "), STATE]],
      ["Living room : On", [AREA, text(" :"), STATE]],
      ["68 % (max) 2700 K", [BRIGHTNESS, text("(max)"), COLOR_TEMP]],
      [":Temp · On", [text(":Temp"), STATE]],
      ["On · since:", [STATE, text("since:")]],
      ["🌡 On", [text("🌡"), STATE]],
      ["On 🌡", [STATE, text("🌡")]],
      ["☀️ On", [text("☀️"), STATE]],
    ])("%s", (expected, parts) => {
      expect(format(parts)).toBe(expected);
    });
  });

  describe("nothing is added inside brackets or before a closing sign", () => {
    it.each<[string, EntityContentPart[]]>([
      ["On (68 %)", [STATE, text("("), BRIGHTNESS, text(")")]],
      ["Bar lamp [On]", [ENTITY, text("["), STATE, text("]")]],
      ["« Bar lamp »", [text("« "), ENTITY, text(" »")]],
      ["«Bar lamp»", [text("«"), ENTITY, text("»")]],
      ["On, since 5 minutes ago", [STATE, text(", since "), LAST_CHANGED]],
      ["Living room: On", [AREA, text(":"), STATE]],
      ["On!", [STATE, text("!")]],
      ["On. 68 %", [STATE, text("."), BRIGHTNESS]],
    ])("%s", (expected, parts) => {
      expect(format(parts)).toBe(expected);
    });
  });

  describe("spaces around a text are not printed twice", () => {
    it.each<[string, EntityContentPart[]]>([
      ["On since 5 minutes ago", [STATE, text("  since  "), LAST_CHANGED]],
      ["On", [text("   "), STATE]],
      ["Living room · On", [AREA, text(""), STATE]],
    ])("%s", (expected, parts) => {
      expect(format(parts)).toBe(expected);
    });
  });

  describe("an empty value is left out", () => {
    it.each<[string, EntityContentPart[], string[]]>([
      ["Bar lamp", [AREA, ENTITY], ["area"]],
      ["", [AREA], ["area"]],
      ["On", [AREA, STATE], ["area"]],
      ["2700 K", [BRIGHTNESS, COLOR_TEMP], ["brightness"]],
      ["On · 2700 K", [STATE, BRIGHTNESS, COLOR_TEMP], ["brightness"]],
    ])("%s", (expected, parts, empty) => {
      expect(format(parts, empty)).toBe(expected);
    });
  });

  describe("the state replaces the first attribute when no attribute has a value", () => {
    it.each<[string, EntityContentPart[], string[]]>([
      ["On", [BRIGHTNESS], ["brightness"]],
      ["On", [BRIGHTNESS, COLOR_TEMP], ["brightness", "color_temp"]],
      ["Living room · On", [AREA, BRIGHTNESS], ["brightness"]],
      ["On · Bar lamp", [BRIGHTNESS, ENTITY], ["brightness"]],
      ["5 minutes ago · On", [LAST_CHANGED, BRIGHTNESS], ["brightness"]],
      ["Temp: On", [text("Temp:"), BRIGHTNESS], ["brightness"]],
      ["(On)", [text("("), BRIGHTNESS, text(")")], ["brightness"]],
      ["On", [REMAINING_TIME], ["remaining_time"]],
      ["On", [STATE, BRIGHTNESS], ["brightness"]],
      ["On", [BRIGHTNESS, STATE], ["brightness"]],
    ])("%s", (expected, parts, empty) => {
      expect(format(parts, empty)).toBe(expected);
    });
  });
});
