import type { HassEntityStates } from "home-assistant-js-websocket";
import { ensureArray } from "../../common/array/ensure-array";
import { THEME_COLORS } from "../../common/color/compute-color";
import { createDurationData } from "../../common/datetime/create_duration_data";
import { formatDurationLong } from "../../common/datetime/format_duration";
import { normalizeDuration } from "../../common/datetime/normalize_duration";
import { computeAreaName } from "../../common/entity/compute_area_name";
import { DEFAULT_ENTITY_NAME } from "../../common/entity/compute_entity_name_display";
import { getStates } from "../../common/entity/get_states";
import { formatListWithOrs } from "../../common/string/format-list";
import { blankBeforeUnit } from "../../common/translations/blank_before_unit";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../common/translations/localize";
import type { HomeAssistantFormatters } from "../../types";
import type { AreaRegistryEntry } from "../area/area_registry";
import type { DeviceRegistryEntry } from "../device/device_registry";
import type { FloorRegistryEntry } from "../floor_registry";
import type { Selector } from "../selector";
import { getDurationSelectorMode, getDurationSelectorUnits } from "../selector";
import type { FrontendLocaleData } from "../translation";

export interface FormatSelectorValueOptions {
  locale: FrontendLocaleData;
  localize: LocalizeFunc;
  states: HassEntityStates;
  devices: Record<string, DeviceRegistryEntry>;
  areas: Record<string, AreaRegistryEntry>;
  floors: Record<string, FloorRegistryEntry>;
  formatEntityName: HomeAssistantFormatters["formatEntityName"];
  formatEntityState?: HomeAssistantFormatters["formatEntityState"];
  formatEntityAttributeValue?: HomeAssistantFormatters["formatEntityAttributeValue"];
  translationDomain?: string;
  entityId?: string | string[];
  stateListDisjunction?: boolean;
}

export const formatSelectorValue = (
  options: FormatSelectorValueOptions,
  value: any,
  selector?: Selector
) => {
  if (value == null) {
    return "";
  }

  if (!selector) {
    return ensureArray(value).join(", ");
  }

  if ("select" in selector) {
    return ensureArray(value)
      .map((item) => {
        const text = String(item);
        const key = selector.select?.translation_key;
        const option = selector.select?.options.find((entry) =>
          typeof entry === "string" ? entry === text : entry.value === text
        );
        return (
          (key &&
            options.translationDomain &&
            options.localize(
              `component.${options.translationDomain}.selector.${key}.options.${text}`
            )) ||
          (typeof option === "object" ? (option.label ?? text) : text)
        );
      })
      .join(", ");
  }

  if ("state" in selector) {
    const entityIds = ensureArray(
      selector.state?.entity_id ?? options.entityId ?? []
    );
    const entities = entityIds.map((id) => options.states[id]);
    const attribute = selector.state?.attribute;
    const entitiesByValue = new Map<string, HassEntityStates[string]>();
    if (entities.length > 1) {
      for (const entity of entities) {
        if (!entity) continue;
        for (const state of getStates(
          options.states,
          options.locale?.language ?? "en",
          entity,
          attribute
        )) {
          if (!entitiesByValue.has(state)) {
            entitiesByValue.set(state, entity);
          }
        }
      }
    }
    const labels = ensureArray(value).map((item) => {
      const extra = selector.state?.extra_options?.find(
        (entry) => entry.value === item
      );
      if (extra) return extra.label;
      const text = String(item);
      const entity = entitiesByValue.get(text) ?? entities[0];
      if (!entity) return text;
      return attribute
        ? (options.formatEntityAttributeValue?.(entity, attribute, item) ??
            text)
        : (options.formatEntityState?.(entity, text) ?? text);
    });
    return options.stateListDisjunction
      ? formatListWithOrs(options.locale, labels)
      : labels.join(", ");
  }

  if ("text" in selector) {
    const { prefix, suffix, type } = selector.text || {};

    const texts = ensureArray(value);

    // Never reveal secret values in a read-only preview.
    if (type === "password") {
      return texts.map(() => "••••••••").join(", ");
    }

    return texts
      .map((text) => `${prefix || ""}${text}${suffix || ""}`)
      .join(", ");
  }

  if ("number" in selector) {
    const { unit_of_measurement } = selector.number || {};
    const numbers = ensureArray(value);
    return numbers
      .map((number) => {
        const num = Number(number);
        if (isNaN(num)) {
          return number;
        }
        return unit_of_measurement
          ? `${num}${blankBeforeUnit(unit_of_measurement, options.locale)}${unit_of_measurement}`
          : num.toString();
      })
      .join(", ");
  }

  if ("floor" in selector) {
    const floors = ensureArray(value);
    return floors
      .map((floorId) => {
        const floor = options.floors[floorId];
        if (!floor) {
          return floorId;
        }
        return floor.name || floorId;
      })
      .join(", ");
  }

  if ("area" in selector) {
    const areas = ensureArray(value);
    return areas
      .map((areaId) => {
        const area = options.areas[areaId];
        if (!area) {
          return areaId;
        }
        return computeAreaName(area);
      })
      .join(", ");
  }

  if ("entity" in selector) {
    const entities = ensureArray(value);
    return entities
      .map((entityId) => {
        const stateObj = options.states[entityId];
        if (!stateObj) {
          return entityId;
        }
        const name = options.formatEntityName(stateObj, DEFAULT_ENTITY_NAME);
        return name || entityId;
      })
      .join(", ");
  }

  if ("device" in selector) {
    const devices = ensureArray(value);
    return devices
      .map((deviceId) => {
        const device = options.devices[deviceId];
        if (!device) {
          return deviceId;
        }
        return device.name || deviceId;
      })
      .join(", ");
  }

  if ("media" in selector) {
    const media = ensureArray(value);
    return media
      .map((item) => item.metadata?.title || item.media_content_id)
      .join(", ");
  }

  if ("object" in selector) {
    const { fields } = selector.object ?? {};
    const items = ensureArray(value);
    return items
      .map((item) => {
        if (item == null || typeof item !== "object") {
          return String(item);
        }
        if (fields) {
          return Object.entries(fields)
            .filter(([key]) => key in item && item[key] != null)
            .map(([key, field]) =>
              formatSelectorValue(options, item[key], field.selector)
            )
            .join(" = ");
        }
        return JSON.stringify(item);
      })
      .join(", ");
  }

  if ("ui_color" in selector) {
    const color = String(value);
    const extraOption = selector.ui_color?.extra_options?.find(
      (option) => option.value === color
    );
    if (extraOption) {
      return extraOption.label;
    }
    if (color === "none" || color === "state") {
      return options.localize(`ui.components.color-picker.${color}`);
    }
    if (THEME_COLORS.has(color)) {
      return options.localize(
        `ui.components.color-picker.colors.${color}` as LocalizeKeys
      );
    }
    return color;
  }

  if ("duration" in selector) {
    const data = createDurationData(value);
    if (!data) {
      return "";
    }
    const { negative, duration } = normalizeDuration(
      data,
      getDurationSelectorUnits(selector.duration)
    );
    const formatted = formatDurationLong(options.locale, duration);
    const mode = getDurationSelectorMode(selector.duration);
    if (!formatted || mode === "positive") {
      return formatted;
    }
    const sign = negative ? "negative" : "positive";
    return options.localize(
      `ui.components.selectors.duration.summary.${mode}_${sign}`,
      { duration: formatted }
    );
  }

  return ensureArray(value)
    .map((v) =>
      v != null && typeof v === "object" ? JSON.stringify(v) : String(v)
    )
    .join(", ");
};
