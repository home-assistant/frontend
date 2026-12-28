import type { HassEntityState } from "home-assistant-js-websocket";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import { UNAVAILABLE, UNKNOWN } from "../../../../data/entity/entity";
import type {
  LovelaceCardFeatureContext,
  SelectOptionsCardFeatureConfig,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";

type SelectOptionsCardFeatureData = SelectOptionsCardFeatureConfig & {
  customize_options: boolean;
};

type SelectOptionsStyle = "dropdown" | "buttons";

// Buttons render `ha-control-select` segments; `feature_style_buttons` is the number stepper.
const SELECT_OPTIONS_STYLE_IMAGES: Record<SelectOptionsStyle, string> = {
  dropdown: "dropdown",
  buttons: "segments",
};

const SCHEMA = [
  {
    name: "style",
    selector: {
      select: {
        multiple: false,
        mode: "box",
        translation_key: "style",
        options: (["dropdown", "buttons"] as const).map((style) => ({
          value: style,
          image: {
            src: `/static/images/form/feature_style_${SELECT_OPTIONS_STYLE_IMAGES[style]}.svg`,
            src_dark: `/static/images/form/feature_style_${SELECT_OPTIONS_STYLE_IMAGES[style]}_dark.svg`,
            flip_rtl: true,
          },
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
      state: {
        multiple: true,
        reorder: true,
        hide_states: [UNAVAILABLE, UNKNOWN],
      },
    },
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-select-options-card-feature-editor")
export class HuiSelectOptionsCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: HassEntityState | null;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _config?: SelectOptionsCardFeatureConfig;

  public setConfig(config: SelectOptionsCardFeatureConfig): void {
    this._config = config;
  }

  private _formContext = memoizeOne((entityId: string | undefined) => ({
    filter_entity: entityId,
  }));

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.select-options"
    )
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

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${data}
        .schema=${SCHEMA}
        .context=${this._formContext(this.context?.entity_id)}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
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
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-select-options-card-feature-editor": HuiSelectOptionsCardFeatureEditor;
  }
}
