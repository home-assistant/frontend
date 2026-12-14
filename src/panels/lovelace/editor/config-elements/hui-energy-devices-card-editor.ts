import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import {
  array,
  assert,
  assign,
  boolean,
  enums,
  literal,
  number,
  object,
  optional,
  string,
  union,
} from "superstruct";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type {
  EnergyCardConfig,
  EnergyDevicesDetailGraphCardConfig,
  EnergyDevicesGraphCardConfig,
  GasDevicesDetailGraphCardConfig,
  GasDevicesGraphCardConfig,
  WaterDevicesDetailGraphCardConfig,
  WaterDevicesGraphCardConfig,
} from "../../cards/types";
import { ENERGY_RESOURCES } from "../../../../data/energy-resources";
import type { LovelaceCardEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import {
  collectionKeyFromFormData,
  collectionKeyToFormData,
  energyCollectionKeySchema,
} from "./energy-collection-key-schema";

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    type: union([
      literal("energy-devices-graph"),
      literal("energy-devices-detail-graph"),
      literal("gas-devices-detail-graph"),
      literal("water-devices-detail-graph"),
      literal("gas-devices-graph"),
      literal("water-devices-graph"),
      literal("heat-devices-detail-graph"),
      literal("heat-devices-graph"),
    ]),
    title: optional(string()),
    resource: optional(enums(ENERGY_RESOURCES.map(({ key }) => key))),
    collection_key: optional(string()),
    max_devices: optional(number()),
    modes: optional(array(union([literal("bar"), literal("pie")]))),
    hide_compound_stats: optional(boolean()),
    expand_legend: optional(boolean()),
  })
);

const SCHEMA = [
  { name: "title", selector: { text: {} } },
  {
    name: "",
    type: "grid",
    schema: [
      {
        name: "modes",
        required: false,
        visible: {
          field: "type",
          operator: "in",
          value: [
            "energy-devices-graph",
            "gas-devices-graph",
            "water-devices-graph",
            "heat-devices-graph",
          ],
        },
        selector: {
          select: {
            multiple: true,
            mode: "list",
            translation_key: "modes",
            options: ["bar", "pie"],
          },
        },
      },
      {
        name: "hide_compound_stats",
        required: false,
        visible: {
          field: "type",
          operator: "in",
          value: [
            "energy-devices-graph",
            "gas-devices-graph",
            "water-devices-graph",
            "heat-devices-graph",
          ],
        },
        selector: { boolean: {} },
      },
      {
        name: "expand_legend",
        required: false,
        selector: { boolean: {} },
      },
      {
        name: "max_devices",
        required: false,
        selector: { number: { min: 1, mode: "box" } },
      },
      energyCollectionKeySchema,
    ],
  },
] as const satisfies readonly HaFormSchema[];

type EnergyDevicesCardConfig =
  | EnergyCardConfig
  | EnergyDevicesGraphCardConfig
  | EnergyDevicesDetailGraphCardConfig
  | GasDevicesDetailGraphCardConfig
  | WaterDevicesDetailGraphCardConfig
  | GasDevicesGraphCardConfig
  | WaterDevicesGraphCardConfig;
@customElement("hui-energy-devices-card-editor")
export class HuiEnergyDevicesCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: EnergyDevicesCardConfig;

  public setConfig(config: EnergyDevicesCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.card.energy-devices-graph"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const translations = this._translations(this._localize);

    const data = collectionKeyToFormData(this._config);

    return html` <ha-form
      .data=${data}
      .schema=${SCHEMA}
      .computeLabel=${translations.computeLabel}
      .computeHelper=${translations.computeHelper}
      .localizeValue=${translations.localizeValue}
      @value-changed=${this._valueChanged}
    ></ha-form>`;
  }

  private _valueChanged(ev: CustomEvent): void {
    fireEvent(this, "config-changed", {
      config: collectionKeyFromFormData(ev.detail.value),
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-energy-devices-card-editor": HuiEnergyDevicesCardEditor;
  }
}
