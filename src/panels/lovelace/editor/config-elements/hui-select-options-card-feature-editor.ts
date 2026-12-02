import type { HassEntity } from "home-assistant-js-websocket";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { FormatEntityStateFunc } from "../../../../common/translations/entity-state";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type {
  HaFormSchema,
  SchemaUnion,
} from "../../../../components/ha-form/types";
import { formattersContext } from "../../../../data/context";
import type { HomeAssistantFormatters } from "../../../../types";
import type {
  LovelaceCardFeatureContext,
  SelectOptionsCardFeatureConfig,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";

type SelectOptionsCardFeatureData = SelectOptionsCardFeatureConfig & {
  customize_options: boolean;
};

@customElement("hui-select-options-card-feature-editor")
export class HuiSelectOptionsCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: HassEntity;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<HomeAssistantFormatters, FormatEntityStateFunc>({
    transformer: (formatters) => formatters?.formatEntityState,
  })
  private _formatEntityState!: FormatEntityStateFunc;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _config?: SelectOptionsCardFeatureConfig;

  public setConfig(config: SelectOptionsCardFeatureConfig): void {
    this._config = config;
  }

  private _schema = memoizeOne(
    (
      localize: LocalizeFunc,
      formatEntityState: FormatEntityStateFunc,
      stateObj: HassEntity | undefined
    ) =>
      [
        {
          name: "style",
          selector: {
            select: {
              multiple: false,
              mode: "list",
              options: ["dropdown", "buttons"].map((value) => ({
                value,
                label: localize(
                  `ui.panel.lovelace.editor.features.types.select-options.style_list.${value}`
                ),
              })),
            },
          },
        },
        {
          name: "customize_options",
          selector: {
            boolean: {},
          },
        },
        {
          name: "options",
          visible: { field: "customize_options", value: true },
          selector: {
            select: {
              multiple: true,
              reorder: true,
              options:
                stateObj?.attributes.options?.map((option) => ({
                  value: option,
                  label: formatEntityState(stateObj, option),
                })) || [],
            },
          },
        },
      ] as const satisfies readonly HaFormSchema[]
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data: SelectOptionsCardFeatureData = {
      style: "dropdown",
      ...this._config,
      customize_options: this._config.options !== undefined,
    };

    const schema = this._schema(
      this._localize,
      this._formatEntityState,
      this._stateObj
    );

    return html`
      <ha-form
        .data=${data}
        .schema=${schema}
        .computeLabel=${this._computeLabelCallback}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    const { customize_options, ...config } = ev.detail
      .value as SelectOptionsCardFeatureData;

    if (customize_options && !config.options) {
      config.options = this._stateObj?.attributes.options || [];
    }
    if (!customize_options && config.options) {
      delete config.options;
    }

    fireEvent(this, "config-changed", { config: config });
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<ReturnType<typeof this._schema>>
  ) => {
    switch (schema.name) {
      case "options":
      case "customize_options":
      case "style":
        return this._localize(
          `ui.panel.lovelace.editor.features.types.select-options.${schema.name}`
        );
      default:
        return "";
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-select-options-card-feature-editor": HuiSelectOptionsCardFeatureEditor;
  }
}
