import { mdiListBox } from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import { LitElement, css, html, nothing } from "lit";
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
  union,
} from "superstruct";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { orderProperties } from "../../../../common/util/order-properties";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { HomeAssistant } from "../../../../types";
import type { LovelaceCardFeatureContext } from "../../card-features/types";
import type { TileCardConfig } from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { entityNameStruct } from "../structs/entity-name-struct";
import { editorTranslations } from "../editor-translations";
import { configElementStyle } from "./config-elements-style";
import {
  tileContentConfigFromForm,
  tileContentFormData,
  tileContentSchema,
} from "./content-schema";
import { getSupportedFeaturesType } from "./hui-card-features-editor";
import { tileInteractionsSchema } from "./interactions-schema";
import {
  stateContentHasDate,
  stateContentHasTimestamp,
} from "../../../../state-display/state-display";
import { timeFormatConfigStruct } from "../../components/types";

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    entity: optional(string()),
    name: optional(entityNameStruct),
    icon: optional(string()),
    color: optional(string()),
    show_entity_picture: optional(boolean()),
    hide_state: optional(boolean()),
    state_content: optional(union([string(), array(string())])),
    vertical: optional(boolean()),
    tap_action: optional(actionConfigStruct),
    hold_action: optional(actionConfigStruct),
    double_tap_action: optional(actionConfigStruct),
    icon_tap_action: optional(actionConfigStruct),
    icon_hold_action: optional(actionConfigStruct),
    icon_double_tap_action: optional(actionConfigStruct),
    features: optional(array(any())),
    features_position: optional(enums(["bottom", "inline"])),
    time_format: optional(timeFormatConfigStruct),
  })
);

export const fieldOrder = Object.keys(cardConfigStruct.schema);

@customElement("hui-tile-card-editor")
export class HuiTileCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @property({ attribute: false }) public hass?: HomeAssistant;

  @state() private _config?: TileCardConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState;

  @state() @consumeLocalize() private _localize?: LocalizeFunc;

  public setConfig(config: TileCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  private _featureContext = memoizeOne(
    (entityId?: string): LovelaceCardFeatureContext => ({
      entity_id: entityId,
    })
  );

  private _schema = memoizeOne(
    (
      entityId: string | undefined,
      showTimeFormat: boolean,
      dateOnly: boolean,
      vertical: boolean,
      hasCompatibleFeatures: boolean
    ) =>
      [
        { name: "entity", selector: { entity: {} } },
        tileContentSchema(showTimeFormat, dateOnly),
        tileInteractionsSchema(entityId),
        {
          name: "features",
          type: "expandable",
          flatten: true,
          iconPath: mdiListBox,
          schema: [
            {
              name: "features",
              selector: { ui_card_features: {} },
              context: { entity_id: "entity" },
            },
            {
              name: "features_position",
              required: true,
              visible: hasCompatibleFeatures && {
                field: "features",
                operator: "exists",
              },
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
          ],
        },
      ] as const satisfies readonly HaFormSchema[]
  );

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.tile")
  );

  private _hasCompatibleFeatures = memoizeOne(
    (context: LovelaceCardFeatureContext) =>
      getSupportedFeaturesType(this.hass!, context).length > 0
  );

  protected render() {
    if (!this.hass || !this._config || !this._localize) {
      return nothing;
    }

    const entityId = this._config.entity;

    const showTimeFormat =
      !this._config.hide_state &&
      stateContentHasTimestamp(
        entityId,
        this._stateObj,
        this._config.state_content
      );
    const hasDate =
      !this._config.hide_state &&
      stateContentHasDate(entityId, this._stateObj, this._config.state_content);

    const vertical = this._config.vertical ?? false;

    const hasCompatibleFeatures = this._hasCompatibleFeatures(
      this._featureContext(entityId)
    );

    const schema = this._schema(
      entityId,
      showTimeFormat || hasDate,
      hasDate && !showTimeFormat,
      vertical,
      hasCompatibleFeatures
    );

    const translations = this._translations(this._localize);

    const data = tileContentFormData(this._config);

    if (!data.features?.length) {
      delete data.features;
    }

    // Default features position to bottom and force it to bottom in vertical mode
    if (!data.features_position || vertical) {
      data.features_position = "bottom";
    }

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
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    if (!this._config) {
      return;
    }

    let config = tileContentConfigFromForm(ev.detail.value as TileCardConfig);

    if (!config.features) {
      delete config.features;
    }

    config = orderProperties(config, fieldOrder);

    fireEvent(this, "config-changed", { config });
  }

  static get styles() {
    return [
      configElementStyle,
      css`
        .container {
          display: flex;
          flex-direction: column;
        }
        ha-form {
          display: block;
          margin-bottom: 24px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-tile-card-editor": HuiTileCardEditor;
  }
}
