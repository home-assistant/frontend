import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import {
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
import type { SankeyCardConfig } from "../../cards/types";
import { METERED_RESOURCES } from "../../../../data/energy-resources";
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
      literal("power-sankey"),
      literal("water-sankey"),
      literal("gas-sankey"),
      literal("energy-sankey"),
      literal("water-flow-sankey"),
      literal("gas-flow-sankey"),
      literal("heat-sankey"),
      literal("heat-flow-sankey"),
      literal("energy-resource-sankey"),
      literal("energy-resource-flow-sankey"),
    ]),
    resource: optional(enums(METERED_RESOURCES.map(({ key }) => key))),
    title: optional(string()),
    collection_key: optional(string()),
    layout: optional(
      union([literal("auto"), literal("vertical"), literal("horizontal")])
    ),
    group_by_floor: optional(boolean()),
    group_by_area: optional(boolean()),
    max_devices: optional(number()),
    show_values: optional(boolean()),
    show_untracked: optional(boolean()),
    combine_sources: optional(boolean()),
  })
);

@customElement("hui-energy-sankey-card-editor")
export class HuiEnergySankeyCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: SankeyCardConfig;

  public setConfig(config: SankeyCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  private _schema = memoizeOne((type: string) => {
    const schema: HaFormSchema[] = [
      { name: "title", selector: { text: {} } },
      {
        name: "",
        type: "grid",
        schema: [
          {
            name: "layout",
            required: false,
            selector: {
              select: {
                translation_key: "layout",
                options: ["auto", "vertical", "horizontal"],
              },
            },
          },
          {
            name: "",
            type: "grid",
            schema: [
              {
                name: "group_by_floor",
                required: false,
                selector: { boolean: {} },
              },
              {
                name: "group_by_area",
                required: false,
                selector: { boolean: {} },
              },
              {
                name: "show_values",
                required: false,
                selector: { boolean: {} },
              },
              {
                name: "show_untracked",
                required: false,
                default: true,
                selector: { boolean: {} },
              },
              {
                name: "combine_sources",
                required: false,
                default: type === "energy-sankey" || type === "power-sankey",
                selector: { boolean: {} },
              },
            ],
          },
          {
            name: "max_devices",
            required: false,
            selector: { number: { min: 1, mode: "box" } },
          },
          energyCollectionKeySchema,
        ],
      },
    ];
    return schema;
  });

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.energy-sankey")
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const schema = this._schema(this._config.type);

    const translations = this._translations(this._localize);

    const data = collectionKeyToFormData(this._config);

    return html` <ha-form
      .data=${data}
      .schema=${schema}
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
    "hui-energy-sankey-card-editor": HuiEnergySankeyCardEditor;
  }
}
