import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import { dump } from "js-yaml";
import checkValidDate from "../../common/datetime/check_valid_date";
import { formatDateTimeWithSeconds } from "../../common/datetime/format_date_time";
import { computeAreaName } from "../../common/entity/compute_area_name";
import { computeDeviceNameDisplay } from "../../common/entity/compute_device_name";
import { computeDomain } from "../../common/entity/compute_domain";
import { computeStateDomain } from "../../common/entity/compute_state_domain";
import { getEntityAreaId } from "../../common/entity/context/get_entity_context";
import { getFeatures } from "../../common/entity/get_domain_features";
import { getValueAttribute } from "../../common/entity/get_states";
import { supportsFeature } from "../../common/entity/supports-feature";
import { stringCompare } from "../../common/string/compare";
import { titleCase } from "../../common/string/title-case";
import type { LocalizeFunc } from "../../common/translations/localize";
import {
  createQueryString,
  type QueryParamConfig,
} from "../../common/url/query-params";
import type {
  HomeAssistantFormatters,
  HomeAssistantRegistries,
} from "../../types";
import type { FrontendLocaleData } from "../translation";

/** One attribute value, as Home Assistant sends it. */
export type EntityAttributeValue = HassEntityState["attributes"][string];

export interface EntityDetailItem {
  /** `entity_id`, `state`, `device`, `area`, `last_changed`, `last_updated`, or an attribute name. */
  key: string;
  /** The translated label. */
  label: string;
  /** The label as stored, such as `color_temp_kelvin`. */
  rawLabel: string;
  /**
   * The translated value. Undefined for attributes that are rendered with
   * `ha-attribute-value`.
   */
  value?: string;
  /** The value as stored. */
  rawValue: string;
  /** Where the value links to: a device, an area or History. */
  href?: string;
}

export interface EntityDetails {
  entity: EntityDetailItem[];
  attributes: EntityDetailItem[];
  yaml: {
    entity_id: string;
    state: string;
    last_changed: string;
    last_updated: string;
    attributes: HassEntityState["attributes"];
  };
}

const historyQueryParamConfig = {
  list: ["entity_id"],
  date: ["start_date"],
} as const satisfies QueryParamConfig;

const HOUR = 60 * 60 * 1000;

/**
 * History for an entity from an hour before a timestamp. Undefined when the
 * timestamp can't be parsed.
 */
const historyUrl = (
  entityId: string,
  timestamp: string
): string | undefined => {
  const date = new Date(timestamp);

  if (!checkValidDate(date)) {
    return undefined;
  }

  return `/history?${createQueryString(
    {
      entity_id: [entityId],
      start_date: new Date(date.getTime() - HOUR),
    },
    historyQueryParamConfig
  )}`;
};

const formatTimestamp = (
  value: string,
  locale: FrontendLocaleData,
  config: HassConfig
): string => {
  const date = new Date(value);

  return checkValidDate(date)
    ? formatDateTimeWithSeconds(date, locale, config)
    : value;
};

const rawStructuredCache = new WeakMap<object, string>();

/**
 * An attribute value as stored: lists of plain values joined with commas,
 * objects and lists of objects as YAML.
 */
export const formatRawAttributeValue = (
  value: EntityAttributeValue
): string => {
  if (value === null || value === undefined) {
    return String(value);
  }

  if (
    (Array.isArray(value) && value.some((item) => item instanceof Object)) ||
    (!Array.isArray(value) && value instanceof Object)
  ) {
    let text = rawStructuredCache.get(value);

    if (text === undefined) {
      text = dump(value).trimEnd();
      rawStructuredCache.set(value, text);
    }

    return text;
  }

  return Array.isArray(value)
    ? value.map((item) => String(item)).join(", ")
    : String(value);
};

/**
 * An attribute value as `ha-attribute-value` shows it as text: option lists
 * go through the state or attribute translations, everything else through the
 * attribute formatter.
 */
export const formatDisplayAttributeValue = (
  stateObj: HassEntityState,
  name: string,
  formatters: HomeAssistantFormatters
): string => {
  const value = stateObj.attributes[name];

  if (Array.isArray(value)) {
    const valueAttribute = getValueAttribute(
      computeStateDomain(stateObj),
      name
    );

    if (valueAttribute) {
      return value
        .map((option) =>
          valueAttribute === "_"
            ? formatters.formatEntityState(stateObj, option)
            : formatters.formatEntityAttributeValue(
                stateObj,
                valueAttribute,
                option
              )
        )
        .join(", ");
    }
  }

  return formatters.formatEntityAttributeValue(stateObj, name);
};

/** The supported features an entity has, spelled out. */
export const formatSupportedFeatures = (
  stateObj: HassEntityState,
  localize: LocalizeFunc
): string | undefined => {
  if (stateObj.attributes.supported_features === undefined) {
    return undefined;
  }

  const featureEnum = getFeatures(computeDomain(stateObj.entity_id));

  if (!featureEnum) {
    return undefined;
  }

  return (
    Object.entries(featureEnum)
      .filter(
        (entry): entry is [string, number] => typeof entry[1] === "number"
      )
      .map(([key, value]) =>
        supportsFeature(stateObj, value)
          ? titleCase(key.replaceAll("_", " ").toLowerCase())
          : undefined
      )
      .filter(Boolean)
      .join(", ") || localize("ui.common.none")
  );
};

/**
 * Everything the entity details show for one entity, translated and as
 * stored, so every screen that shows them reads the same data.
 */
export const computeEntityDetails = (
  stateObj: HassEntityState,
  formatters: HomeAssistantFormatters,
  localize: LocalizeFunc,
  locale: FrontendLocaleData,
  config: HassConfig,
  registries: Pick<HomeAssistantRegistries, "entities" | "devices" | "areas">
): EntityDetails => {
  const entityId = stateObj.entity_id;

  const entry = registries.entities[entityId];

  const device = entry?.device_id
    ? registries.devices[entry.device_id]
    : undefined;

  const areaId = getEntityAreaId(
    entityId,
    registries.entities,
    registries.devices
  );

  const area = areaId ? registries.areas[areaId] : undefined;

  const deviceName = device
    ? computeDeviceNameDisplay(device, localize)
    : undefined;

  const areaName = area ? computeAreaName(area) : undefined;

  const entity: EntityDetailItem[] = [
    {
      key: "entity_id",
      label: localize("ui.dialogs.more_info_control.entity_id"),
      rawLabel: "entity_id",
      value: entityId,
      rawValue: entityId,
    },
    {
      key: "state",
      label: localize("ui.dialogs.more_info_control.state"),
      rawLabel: "state",
      value: formatters.formatEntityState(stateObj),
      rawValue: stateObj.state,
    },
    {
      key: "device",
      label: localize("ui.components.entity_details.device"),
      rawLabel: "device_id",
      value: deviceName,
      rawValue: device?.id ?? "",
      href: device ? `/config/devices/device/${device.id}` : undefined,
    },
    {
      key: "area",
      label: localize("ui.components.entity_details.area"),
      rawLabel: "area_id",
      value: areaName,
      rawValue: areaId ?? "",
      href: areaId ? `/config/areas/area/${areaId}` : undefined,
    },
    {
      key: "last_changed",
      label: localize("ui.dialogs.more_info_control.last_changed"),
      rawLabel: "last_changed",
      value: formatTimestamp(stateObj.last_changed, locale, config),
      rawValue: stateObj.last_changed,
      href: historyUrl(entityId, stateObj.last_changed),
    },
    {
      key: "last_updated",
      label: localize("ui.dialogs.more_info_control.last_updated"),
      rawLabel: "last_updated",
      value: formatTimestamp(stateObj.last_updated, locale, config),
      rawValue: stateObj.last_updated,
      href: historyUrl(entityId, stateObj.last_updated),
    },
  ];

  const attributes = Object.keys(stateObj.attributes)
    .map((name): EntityDetailItem => ({
      key: name,
      label: formatters.formatEntityAttributeName(stateObj, name),
      rawLabel: name,
      value:
        name === "supported_features"
          ? formatSupportedFeatures(stateObj, localize)
          : undefined,
      // Read on demand: structured values are serialised to YAML
      get rawValue() {
        return formatRawAttributeValue(stateObj.attributes[name]);
      },
    }))
    .sort((a, b) => stringCompare(a.label, b.label, locale.language));

  return {
    entity,
    attributes,
    yaml: {
      entity_id: entityId,
      state: stateObj.state,
      last_changed: stateObj.last_changed,
      last_updated: stateObj.last_updated,
      attributes: stateObj.attributes,
    },
  };
};
