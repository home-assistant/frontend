import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  assert,
  assign,
  boolean,
  literal,
  object,
  optional,
  string,
  union,
} from "superstruct";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { EnergyDateSelectorCardConfig } from "../../cards/types";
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
    disable_compare: optional(boolean()),
    show_combine_sources: optional(boolean()),
    collection_key: optional(string()),
    vertical_opening_direction: optional(
      union([literal("auto"), literal("up"), literal("down")])
    ),
    opening_direction: optional(
      union([
        literal("auto"),
        literal("right"),
        literal("left"),
        literal("center"),
      ])
    ),
  })
);

const SCHEMA = [
  {
    name: "",
    type: "grid",
    schema: [
      {
        name: "vertical_opening_direction",
        required: false,
        selector: {
          select: {
            translation_key: "vertical_opening_direction",
            options: ["auto", "up", "down"],
          },
        },
      },
      {
        name: "opening_direction",
        required: false,
        selector: {
          select: {
            translation_key: "opening_direction",
            options: ["auto", "right", "left", "center"],
          },
        },
      },
      {
        name: "disable_compare",
        required: false,
        selector: { boolean: {} },
      },
      {
        name: "show_combine_sources",
        required: false,
        selector: { boolean: {} },
      },
      energyCollectionKeySchema,
    ],
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-energy-date-selection-card-editor")
export class HuiEnergyDateSelectionCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: EnergyDateSelectorCardConfig;

  public setConfig(config: EnergyDateSelectorCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.card.energy-date-selection"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data = collectionKeyToFormData(this._config);

    const translations = this._translations(this._localize);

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
    "hui-energy-date-selection-card-editor": HuiEnergyDateSelectionCardEditor;
  }
}
