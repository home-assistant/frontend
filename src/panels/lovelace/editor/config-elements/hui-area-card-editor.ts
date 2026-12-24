import type { HassEntityStates } from "home-assistant-js-websocket";
import {
  any,
  array,
  assert,
  assign,
  boolean,
  enums,
  object,
  optional,
  string,
} from "superstruct";
import { generateEntityFilter } from "../../../../common/entity/entity_filter";
import { caseInsensitiveStringCompare } from "../../../../common/string/compare";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { SelectOption } from "../../../../data/selector";
import { SENSOR_NUMERIC_DEVICE_CLASSES } from "../../../../data/sensor_entity_constants";
import type { HomeAssistant, HomeAssistantRegistries } from "../../../../types";
import { migrateAreaCardConfig } from "../../cards/area/area-card-helpers";
import {
  DEVICE_CLASSES,
  SUM_DEVICE_CLASSES,
  type AreaCardFeatureContext,
} from "../../cards/hui-area-card";
import type { AreaCardConfig } from "../../cards/types";
import type {
  LovelaceConfigEditor,
  LovelaceConfigEditorActions,
  LovelaceConfigEditorSchema,
} from "../../types";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { getSupportedFeaturesType } from "./hui-card-features-editor";

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    area: optional(string()),
    name: optional(string()),
    color: optional(string()),
    navigation_path: optional(string()),
    show_camera: optional(boolean()),
    display_type: optional(enums(["compact", "icon", "picture", "camera"])),
    vertical: optional(boolean()),
    camera_view: optional(string()),
    alert_classes: optional(array(string())),
    sensor_classes: optional(array(string())),
    features: optional(array(any())),
    features_position: optional(enums(["bottom", "inline"])),
    aspect_ratio: optional(string()),
    exclude_entities: optional(array(string())),
    tap_action: optional(actionConfigStruct),
    image_tap_action: optional(actionConfigStruct),
  })
);

// The area card has no entity, so its card action can't show more info.
const AREA_ACTIONS = ["navigate", "url", "perform-action", "none"] as const;

export interface AreaCardFormData extends AreaCardConfig {
  content_layout: "horizontal" | "vertical";
}

// The registries are null until they arrive from the backend.
type LoadingRegistries = {
  [K in keyof HomeAssistantRegistries]: HomeAssistantRegistries[K] | null;
};

const registriesLoaded = (
  registries: LoadingRegistries
): registries is HomeAssistantRegistries =>
  Boolean(
    registries.entities &&
    registries.devices &&
    registries.areas &&
    registries.floors
  );

const areaDeviceClasses = (
  registries: LoadingRegistries,
  states: HassEntityStates | null,
  domain: "sensor" | "binary_sensor",
  area: string | undefined,
  excludeEntities: string[] | undefined
): string[] => {
  // The editor can open before the states and registries arrive. The options
  // then only hold the classes already picked, until a schema dependency
  // changes.
  if (!area || !states || !registriesLoaded(registries)) {
    return [];
  }

  const filter = generateEntityFilter(
    states,
    registries.entities,
    registries.devices,
    registries.areas,
    registries.floors,
    {
      domain,
      area,
      device_class:
        domain === "sensor" ? SENSOR_NUMERIC_DEVICE_CLASSES : undefined,
      entity_category: "none",
    }
  );

  const classes = Object.keys(registries.entities)
    .filter((id) => filter(id) && !excludeEntities?.includes(id))
    .map((id) => states[id]?.attributes.device_class)
    .filter((c): c is string => Boolean(c));

  return [...new Set(classes)];
};

const buildClassOptions = (
  localize: LocalizeFunc,
  language: string,
  domain: "sensor" | "binary_sensor",
  possibleClasses: string[],
  currentClasses: string[]
): SelectOption[] => {
  const options = [...new Set([...possibleClasses, ...currentClasses])].map(
    (deviceClass) => {
      const labelSuffix =
        domain === "sensor"
          ? ` (${
              SUM_DEVICE_CLASSES.includes(deviceClass)
                ? localize("ui.panel.lovelace.editor.card.area.sum")
                : localize("ui.panel.lovelace.editor.card.area.median")
            })`
          : "";
      return {
        value: deviceClass,
        label: `${
          localize(
            `component.${domain}.entity_component.${deviceClass}.name`
          ) || deviceClass
        }${labelSuffix}`,
      };
    }
  );
  options.sort((a, b) =>
    caseInsensitiveStringCompare(a.label, b.label, language)
  );

  return options;
};

const classesSchema = (name: string, options: SelectOption[]) =>
  ({
    name,
    selector: {
      select: {
        reorder: true,
        multiple: true,
        custom_value: true,
        options,
      },
    },
  }) as const satisfies HaFormSchema;

export class AreaCardEditor implements LovelaceConfigEditor<
  AreaCardConfig,
  AreaCardFormData
> {
  public configKeyOrder = Object.keys(cardConfigStruct.schema);

  // alert_classes and sensor_classes are listed because their options include
  // the classes already picked.
  public schemaDependencies = [
    "area",
    "exclude_entities",
    "display_type",
    "content_layout",
    "alert_classes",
    "sensor_classes",
  ];

  public assertConfig(config: AreaCardConfig): void {
    assert(config, cardConfigStruct);
  }

  public normalizeConfig(config: AreaCardConfig): AreaCardConfig {
    return migrateAreaCardConfig(config);
  }

  public configToData(config: AreaCardConfig): AreaCardFormData {
    const { vertical, ...rest } = config;
    const displayType = config.display_type ?? "picture";
    // Only the compact type has a vertical layout.
    const verticalLayout = Boolean(vertical) && displayType === "compact";

    const data: AreaCardFormData = {
      camera_view: "auto",
      alert_classes: DEVICE_CLASSES.binary_sensor,
      sensor_classes: DEVICE_CLASSES.sensor,
      ...rest,
      display_type: displayType,
      content_layout: verticalLayout ? "vertical" : "horizontal",
    };

    if (!data.features?.length) {
      delete data.features;
    }

    // Features always sit at the bottom in a vertical layout.
    if (!data.features_position || verticalLayout) {
      data.features_position = "bottom";
    }

    return data;
  }

  public dataToConfig(data: AreaCardFormData): AreaCardConfig {
    const { content_layout, ...rest } = data;
    const config: AreaCardConfig = { ...rest };

    // Only the compact type has a vertical layout, and the card turns
    // `vertical` off for the other types, so it is only written in compact.
    if (content_layout === "vertical" && config.display_type === "compact") {
      config.vertical = true;
    }

    if (!config.features) {
      delete config.features;
    }

    if (config.display_type !== "camera") {
      delete config.camera_view;
    }

    // There is no image in compact, and no entity to show more info for
    // outside the camera type.
    if (
      config.image_tap_action &&
      (config.display_type === "compact" ||
        (config.display_type !== "camera" &&
          config.image_tap_action.action === "more-info"))
    ) {
      delete config.image_tap_action;
    }

    return config;
  }

  public getSchema(
    data: AreaCardFormData,
    hass: HomeAssistant
  ): LovelaceConfigEditorSchema {
    const { localize, locale } = hass;
    // The states are null until they arrive from the backend.
    const states: HassEntityStates | null = hass.states;
    const registries: LoadingRegistries = {
      entities: hass.entities,
      devices: hass.devices,
      areas: hass.areas,
      floors: hass.floors,
    };

    const alertOptions = buildClassOptions(
      localize,
      locale.language,
      "binary_sensor",
      areaDeviceClasses(
        registries,
        states,
        "binary_sensor",
        data.area,
        data.exclude_entities
      ),
      data.alert_classes ?? DEVICE_CLASSES.binary_sensor
    );
    const sensorOptions = buildClassOptions(
      localize,
      locale.language,
      "sensor",
      areaDeviceClasses(
        registries,
        states,
        "sensor",
        data.area,
        data.exclude_entities
      ),
      data.sensor_classes ?? DEVICE_CLASSES.sensor
    );

    // Feature support reads the states and registries. Until they arrive, the
    // features position is offered whenever there are features.
    const featureContext: AreaCardFeatureContext = {
      area_id: data.area,
      exclude_entities: data.exclude_entities,
    };
    const hasCompatibleFeatures =
      !states ||
      !registriesLoaded(registries) ||
      getSupportedFeaturesType(hass, featureContext).length > 0;

    const compact = data.display_type === "compact";
    const vertical = compact && data.content_layout === "vertical";

    const structureFields: HaFormSchema[] = [];
    if (compact) {
      structureFields.push({
        name: "content_layout",
        required: true,
        selector: {
          select: {
            mode: "dropdown",
            translation_key: "content_layout",
            options: ["horizontal", "vertical"],
          },
        },
      });
    }
    if (hasCompatibleFeatures) {
      structureFields.push({
        name: "features_position",
        required: true,
        visible: { field: "features", operator: "exists" },
        selector: {
          select: {
            mode: "box",
            translation_key: "features_position",
            options: ["bottom", "inline"].map((value) => ({
              value,
              image: {
                src: `/static/images/form/tile_features_position_${value}.svg`,
                src_dark: `/static/images/form/tile_features_position_${value}_dark.svg`,
                flip_rtl: true,
              },
              disabled: vertical && value === "inline",
            })),
          },
        },
      });
    }

    const appearance: HaFormSchema[] = [
      {
        name: "display",
        type: "expandable",
        expanded: true,
        flatten: true,
        schema: [
          {
            name: "display_type",
            required: true,
            selector: {
              select: {
                mode: "dropdown",
                translation_key: "display_type",
                options: ["compact", "icon", "picture", "camera"],
              },
            },
          },
          {
            name: "camera_view",
            visible: { field: "display_type", value: "camera" },
            selector: {
              select: {
                translation_key: "camera_view",
                options: ["auto", "live"],
                mode: "dropdown",
              },
            },
          },
          { name: "color", selector: { ui_color: {} } },
        ],
      },
    ];

    // ha-form shows an expandable even when all its fields are hidden, so
    // outside compact the group is hidden with the features position.
    if (structureFields.length) {
      appearance.push({
        name: "structure",
        type: "expandable",
        expanded: true,
        flatten: true,
        visible: compact
          ? undefined
          : { field: "features", operator: "exists" },
        schema: structureFields,
      });
    }

    return {
      tabs: [
        {
          name: "essentials",
          schema: [
            { name: "area", selector: { area: {} } },
            { name: "name", selector: { text: {} } },
            classesSchema("alert_classes", alertOptions),
            classesSchema("sensor_classes", sensorOptions),
            {
              name: "features",
              selector: { ui_card_features: {} },
              context: {
                area_id: "area",
                exclude_entities: "exclude_entities",
              },
            },
          ],
        },
        { name: "appearance", schema: appearance },
      ],
    };
  }

  public getActions(data: AreaCardFormData): LovelaceConfigEditorActions {
    const actions: LovelaceConfigEditorActions = {
      tap_action: { default: "none", actions: [...AREA_ACTIONS] },
    };

    // The compact type has no image to tap.
    if (data.display_type !== "compact") {
      const camera = data.display_type === "camera";
      actions.image_tap_action = {
        default: camera ? "more-info" : "none",
        actions: camera ? ["more-info", ...AREA_ACTIONS] : [...AREA_ACTIONS],
      };
    }

    return actions;
  }
}
