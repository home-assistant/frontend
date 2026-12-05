import { mdiGestureTap, mdiListBox, mdiTextShort } from "@mdi/js";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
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
import { consume } from "../../../../common/decorators/consume";
import {
  fireEvent,
  type HASSDomEvent,
} from "../../../../common/dom/fire_event";
import { generateEntityFilter } from "../../../../common/entity/entity_filter";
import { getEntityIds } from "../../../../common/entity/get_entity_ids";
import { caseInsensitiveStringCompare } from "../../../../common/string/compare";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import {
  internationalizationContext,
  registriesContext,
  statesContext,
} from "../../../../data/context";
import type { SelectOption } from "../../../../data/selector";
import { SENSOR_NUMERIC_DEVICE_CLASSES } from "../../../../data/sensor_entity_constants";
import type {
  HomeAssistant,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../../types";
import type {
  LovelaceCardFeatureConfig,
  LovelaceCardFeatureContext,
} from "../../card-features/types";
import {
  DEVICE_CLASSES,
  SUM_DEVICE_CLASSES,
  type AreaCardFeatureContext,
} from "../../cards/hui-area-card";
import type { AreaCardConfig } from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import { actionConfigStruct } from "../structs/action-struct";
import { ACTION_RELATED_CONTEXT } from "../../components/hui-action-editor";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { editorTranslations } from "../editor-translations";
import type { EditDetailElementEvent, EditSubElementEvent } from "../types";
import { configElementStyle } from "./config-elements-style";
import { getSupportedFeaturesType } from "./hui-card-features-editor";

// Device classes rarely change, so refresh only when entity ids change
const ignoreStatesArg = (newArgs: unknown[], lastArgs: unknown[]) =>
  newArgs.every((arg, i) => i === 0 || arg === lastArgs[i]);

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

@customElement("hui-area-card-editor")
export class HuiAreaCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @property({ attribute: false }) public hass?: HomeAssistant;

  @state() private _config?: AreaCardConfig;

  @state() private _featureContext: AreaCardFeatureContext = {};

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states?: HassEntityStates;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries?: HomeAssistantRegistries;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  private _schema = memoizeOne(
    (
      camera: boolean,
      binaryClasses: SelectOption[],
      sensorClasses: SelectOption[]
    ) =>
      [
        { name: "area", selector: { area: {} } },
        {
          name: "content",
          flatten: true,
          type: "expandable",
          iconPath: mdiTextShort,
          schema: [
            {
              name: "",
              type: "grid",
              schema: [
                { name: "name", selector: { text: {} } },
                { name: "color", selector: { ui_color: {} } },
                {
                  name: "display_type",
                  required: true,
                  selector: {
                    select: {
                      translation_key: "display_type",
                      options: ["compact", "icon", "picture", "camera"],
                      mode: "dropdown",
                    },
                  },
                },
                {
                  name: "content_layout",
                  required: true,
                  visible: { field: "display_type", value: "compact" },
                  selector: {
                    select: {
                      mode: "dropdown",
                      translation_key: "content_layout",
                      options: ["horizontal", "vertical"],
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
              ],
            },
            {
              name: "alert_classes",
              selector: {
                select: {
                  reorder: true,
                  multiple: true,
                  custom_value: true,
                  options: binaryClasses,
                },
              },
            },
            {
              name: "sensor_classes",
              selector: {
                select: {
                  reorder: true,
                  multiple: true,
                  custom_value: true,
                  options: sensorClasses,
                },
              },
            },
          ],
        },
        {
          name: "interactions",
          type: "expandable",
          flatten: true,
          iconPath: mdiGestureTap,
          schema: [
            {
              name: "tap_action",
              selector: {
                ui_action: {
                  default_action: "none",
                  actions: ["navigate", "url", "perform-action", "none"],
                },
              },
              context: ACTION_RELATED_CONTEXT,
            },
            {
              name: "image_tap_action",
              visible: {
                field: "display_type",
                operator: "not_eq",
                value: "compact",
              },
              selector: {
                ui_action: {
                  default_action: camera ? "more-info" : "none",
                  actions: camera
                    ? ["more-info", "navigate", "url", "perform-action", "none"]
                    : ["navigate", "url", "perform-action", "none"],
                },
              },
              context: ACTION_RELATED_CONTEXT,
            },
          ],
        },
      ] as const satisfies readonly HaFormSchema[]
  );

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.area")
  );

  private _binaryClassesForArea = memoizeOne(
    (
      states: HassEntityStates,
      _entityIds: string[],
      registries: HomeAssistantRegistries,
      area: string | undefined,
      excludeEntities: string[] | undefined
    ): string[] => {
      if (!area) {
        return [];
      }

      const binarySensorFilter = generateEntityFilter(
        states,
        registries.entities,
        registries.devices,
        registries.areas,
        registries.floors,
        {
          domain: "binary_sensor",
          area,
          entity_category: "none",
        }
      );

      const classes = Object.keys(registries.entities)
        .filter(
          (id) => binarySensorFilter(id) && !excludeEntities?.includes(id)
        )
        .map((id) => states[id]?.attributes.device_class)
        .filter((c): c is string => Boolean(c));

      return [...new Set(classes)];
    },
    ignoreStatesArg
  );

  private _sensorClassesForArea = memoizeOne(
    (
      states: HassEntityStates,
      _entityIds: string[],
      registries: HomeAssistantRegistries,
      area: string | undefined,
      excludeEntities: string[] | undefined,
      numericDeviceClasses: string[] | undefined
    ): string[] => {
      if (!area) {
        return [];
      }

      const sensorFilter = generateEntityFilter(
        states,
        registries.entities,
        registries.devices,
        registries.areas,
        registries.floors,
        {
          domain: "sensor",
          area,
          device_class: numericDeviceClasses,
          entity_category: "none",
        }
      );

      const classes = Object.keys(registries.entities)
        .filter((id) => sensorFilter(id) && !excludeEntities?.includes(id))
        .map((id) => states[id]?.attributes.device_class)
        .filter((c): c is string => Boolean(c));

      return [...new Set(classes)];
    },
    ignoreStatesArg
  );

  private _buildBinaryOptions = memoizeOne(
    (
      localize: LocalizeFunc,
      language: string,
      possibleClasses: string[],
      currentClasses: string[]
    ): SelectOption[] =>
      this._buildOptions(
        localize,
        language,
        "binary_sensor",
        possibleClasses,
        currentClasses
      )
  );

  private _buildSensorOptions = memoizeOne(
    (
      localize: LocalizeFunc,
      language: string,
      possibleClasses: string[],
      currentClasses: string[]
    ): SelectOption[] =>
      this._buildOptions(
        localize,
        language,
        "sensor",
        possibleClasses,
        currentClasses
      )
  );

  private _buildOptions(
    localize: LocalizeFunc,
    language: string,
    domain: "sensor" | "binary_sensor",
    possibleClasses: string[],
    currentClasses: string[]
  ): SelectOption[] {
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
  }

  public setConfig(config: AreaCardConfig): void {
    assert(config, cardConfigStruct);

    const displayType =
      config.display_type || (config.show_camera ? "camera" : "picture");
    this._config = {
      ...config,
      display_type: displayType,
    };
    delete this._config.show_camera;

    this._featureContext = {
      area_id: config.area,
      exclude_entities: config.exclude_entities,
    };
  }

  private _featuresSchema = memoizeOne(
    (vertical: boolean) =>
      [
        {
          name: "features_position",
          required: true,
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
        },
      ] as const satisfies readonly HaFormSchema[]
  );

  private _hasCompatibleFeatures = memoizeOne(
    (context: LovelaceCardFeatureContext) =>
      getSupportedFeaturesType(this.hass!, context).length > 0
  );

  protected render() {
    if (
      !this.hass ||
      !this._config ||
      !this._states ||
      !this._registries?.entities ||
      !this._registries.devices ||
      !this._registries.areas ||
      !this._registries.floors
    ) {
      return nothing;
    }

    const { localize, locale } = this._i18n;

    const possibleBinaryClasses = this._binaryClassesForArea(
      this._states,
      getEntityIds(this._states),
      this._registries,
      this._config.area,
      this._config.exclude_entities
    );
    const possibleSensorClasses = this._sensorClassesForArea(
      this._states,
      getEntityIds(this._states),
      this._registries,
      this._config.area,
      this._config.exclude_entities,
      SENSOR_NUMERIC_DEVICE_CLASSES
    );
    const binarySelectOptions = this._buildBinaryOptions(
      localize,
      locale.language,
      possibleBinaryClasses,
      this._config.alert_classes || DEVICE_CLASSES.binary_sensor
    );
    const sensorSelectOptions = this._buildSensorOptions(
      localize,
      locale.language,
      possibleSensorClasses,
      this._config.sensor_classes || DEVICE_CLASSES.sensor
    );

    const displayType =
      this._config.display_type ||
      (this._config.show_camera ? "camera" : "picture");

    const schema = this._schema(
      displayType === "camera",
      binarySelectOptions,
      sensorSelectOptions
    );

    const vertical = this._config.vertical && displayType === "compact";

    const featuresSchema = this._featuresSchema(Boolean(vertical));

    const translations = this._translations(localize);

    const data = {
      camera_view: "auto",
      alert_classes: DEVICE_CLASSES.binary_sensor,
      sensor_classes: DEVICE_CLASSES.sensor,
      display_type: displayType,
      content_layout: vertical ? "vertical" : "horizontal",
      ...this._config,
    };

    // Backwards compatibility: convert navigation_path to tap_action for display
    if (data.navigation_path && !data.tap_action) {
      data.tap_action = {
        action: "navigate",
        navigation_path: data.navigation_path,
      };
    }

    // Default features position to bottom and force it to bottom in vertical mode
    if (!data.features_position || vertical) {
      data.features_position = "bottom";
    }

    const hasCompatibleFeatures = this._hasCompatibleFeatures(
      this._featureContext
    );

    return html`
      <ha-form
        .hass=${this.hass}
        .data=${data}
        .schema=${schema}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
      <ha-expansion-panel outlined>
        <ha-svg-icon slot="leading-icon" .path=${mdiListBox}></ha-svg-icon>
        <h3 slot="header">
          ${localize("ui.panel.lovelace.editor.card.generic.features")}
        </h3>
        <div class="content">
          ${
            hasCompatibleFeatures
              ? html`
                  <ha-form
                    class="features-form"
                    .data=${data}
                    .schema=${featuresSchema}
                    .computeLabel=${translations.computeLabel}
                    .computeHelper=${translations.computeHelper}
                    .localizeValue=${translations.localizeValue}
                    @value-changed=${this._valueChanged}
                  ></ha-form>
                `
              : nothing
          }
          <hui-card-features-editor
            .hass=${this.hass}
            .context=${this._featureContext}
            .features=${this._config!.features ?? []}
            @features-changed=${this._featuresChanged}
            @edit-detail-element=${this._editDetailElement}
          ></hui-card-features-editor>
        </div>
      </ha-expansion-panel>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    const newConfig = ev.detail.value as AreaCardConfig;

    const config: AreaCardConfig = {
      features: this._config!.features,
      ...newConfig,
    };

    // Clean up navigation_path if tap_action is set
    if (config.tap_action && config.navigation_path) {
      delete config.navigation_path;
    }

    if (config.display_type !== "camera") {
      delete config.camera_view;
    }

    // Clean up image_tap_action if compact display type (no image area)
    // or if it's more-info but not in camera mode (no entity to show)
    if (
      config.image_tap_action &&
      (config.display_type === "compact" ||
        (config.display_type !== "camera" &&
          config.image_tap_action.action === "more-info"))
    ) {
      delete config.image_tap_action;
    }

    // Convert content_layout to vertical
    if (config.content_layout) {
      config.vertical = config.content_layout === "vertical";
      delete config.content_layout;
    }

    fireEvent(this, "config-changed", { config });
  }

  private _featuresChanged(ev: CustomEvent) {
    ev.stopPropagation();
    if (!this._config) {
      return;
    }

    const features = ev.detail.features as LovelaceCardFeatureConfig[];
    const config: AreaCardConfig = {
      ...this._config,
      features,
    };

    if (features.length === 0) {
      delete config.features;
    }

    fireEvent(this, "config-changed", { config });
  }

  private _editDetailElement(ev: HASSDomEvent<EditDetailElementEvent>): void {
    const index = ev.detail.subElementConfig.index;
    const config = this._config!.features![index!];

    fireEvent(this, "edit-sub-element", {
      config: config,
      saveConfig: (newConfig) => this._updateFeature(index!, newConfig),
      context: this._featureContext,
      type: "feature",
    } as EditSubElementEvent<
      LovelaceCardFeatureConfig,
      LovelaceCardFeatureContext
    >);
  }

  private _updateFeature(index: number, feature: LovelaceCardFeatureConfig) {
    const features = this._config!.features!.concat();
    features[index] = feature;
    const config = { ...this._config!, features };
    fireEvent(this, "config-changed", {
      config: config,
    });
  }

  static get styles() {
    return [
      configElementStyle,
      css`
        ha-form {
          display: block;
          margin-bottom: 24px;
        }
        .features-form {
          margin-bottom: 8px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-area-card-editor": HuiAreaCardEditor;
  }
}
