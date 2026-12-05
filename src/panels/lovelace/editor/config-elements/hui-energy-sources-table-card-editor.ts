import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import {
  array,
  assert,
  assign,
  boolean,
  literal,
  object,
  optional,
  string,
  union,
} from "superstruct";
import memoizeOne from "memoize-one";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { HomeAssistant } from "../../../../types";
import type { EnergySourcesTableCardConfig } from "../../cards/types";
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
    type: literal("energy-sources-table"),
    title: optional(string()),
    collection_key: optional(string()),
    types: optional(
      array(
        union([
          literal("grid"),
          literal("solar"),
          literal("battery"),
          literal("home"),
          literal("gas"),
          literal("heat"),
          literal("water"),
        ])
      )
    ),
    show_only_totals: optional(boolean()),
    combine_sources: optional(boolean()),
  })
);

const SCHEMA = [
  { name: "title", selector: { text: {} } },
  {
    name: "",
    type: "grid",
    schema: [
      {
        name: "types",
        required: false,
        selector: {
          select: {
            multiple: true,
            mode: "list",
            translation_key: "types",
            options: [
              "grid",
              "solar",
              "battery",
              "home",
              "gas",
              "heat",
              "water",
            ],
          },
        },
      },
      {
        name: "show_only_totals",
        required: false,
        selector: { boolean: {} },
      },
      {
        name: "combine_sources",
        required: false,
        selector: { boolean: {} },
      },
      energyCollectionKeySchema,
    ],
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-energy-sources-table-card-editor")
export class HuiEnergySourcesTableCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @property({ attribute: false }) public hass?: HomeAssistant;

  @state() private _config?: EnergySourcesTableCardConfig;

  public setConfig(config: EnergySourcesTableCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.card.energy-sources-table"
    )
  );

  protected render() {
    if (!this.hass || !this._config) {
      return nothing;
    }

    const translations = this._translations(this.hass.localize);

    const data = collectionKeyToFormData(this._config);

    return html` <ha-form
      .hass=${this.hass}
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
    "hui-energy-sources-table-card-editor": HuiEnergySourcesTableCardEditor;
  }
}
