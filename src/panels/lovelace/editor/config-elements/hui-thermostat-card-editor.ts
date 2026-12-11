import { mdiListBox } from "@mdi/js";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  any,
  array,
  assert,
  assign,
  boolean,
  object,
  optional,
  string,
} from "superstruct";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import { computeDomain } from "../../../../common/entity/compute_domain";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { HomeAssistant } from "../../../../types";
import type { ThermostatCardConfig } from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { entityNameStruct } from "../structs/entity-name-struct";
import { configElementStyle } from "./config-elements-style";
import type { FeatureType } from "./hui-card-features-editor";

const COMPATIBLE_FEATURES_TYPES: Record<string, FeatureType[]> = {
  climate: [
    "climate-hvac-modes",
    "climate-preset-modes",
    "climate-fan-modes",
    "climate-swing-modes",
    "climate-swing-horizontal-modes",
  ],
  water_heater: ["water-heater-operation-modes"],
};

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    entity: optional(string()),
    name: optional(entityNameStruct),
    theme: optional(string()),
    show_current_as_primary: optional(boolean()),
    features: optional(array(any())),
  })
);

@customElement("hui-thermostat-card-editor")
export class HuiThermostatCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @property({ attribute: false }) public hass?: HomeAssistant;

  @state() private _config?: ThermostatCardConfig;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  public setConfig(config: ThermostatCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  private _schema = memoizeOne(
    (domain: string) =>
      [
        {
          name: "entity",
          selector: { entity: { domain: ["climate", "water_heater"] } },
        },
        {
          name: "name",
          selector: {
            entity_name: {},
          },
          context: { entity: "entity" },
        },
        {
          type: "grid",
          name: "",
          schema: [{ name: "theme", selector: { theme: {} } }],
        },
        ...(domain === "climate"
          ? [
              {
                name: "show_current_as_primary",
                selector: {
                  boolean: {},
                },
              },
            ]
          : []),
        {
          name: "features",
          type: "expandable",
          flatten: true,
          iconPath: mdiListBox,
          schema: [
            {
              name: "features",
              selector: {
                ui_card_features: { types: COMPATIBLE_FEATURES_TYPES[domain] },
              },
              context: { entity_id: "entity" },
            },
          ],
        },
      ] as const satisfies readonly HaFormSchema[]
  );

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.thermostat")
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const entityId = this._config.entity;
    const domain = computeDomain(entityId);
    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .hass=${this.hass}
        .data=${this._config}
        .schema=${this._schema(domain)}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    const config = { ...ev.detail.value } as ThermostatCardConfig;

    if (!config.features) {
      delete config.features;
    }

    fireEvent(this, "config-changed", { config });
  }

  static get styles() {
    return [
      configElementStyle,
      css`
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
    "hui-thermostat-card-editor": HuiThermostatCardEditor;
  }
}
