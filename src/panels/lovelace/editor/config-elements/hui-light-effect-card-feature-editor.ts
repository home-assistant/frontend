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
import type {
  HaFormSchema,
  SchemaUnion,
} from "../../../../components/ha-form/types";
import type { LightEntity } from "../../../../data/light";
import type { ValueChangedEvent } from "../../../../types";
import type {
  LightEffectCardFeatureConfig,
  LovelaceCardFeatureContext,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import {
  customizableListData,
  processCustomizableListValue,
} from "./customizable-list-feature";

const SCHEMA = [
  { name: "customize", selector: { boolean: {} } },
  {
    name: "effects",
    visible: { field: "customize", value: true },
    selector: {
      state: { attribute: "effect", multiple: true, reorder: true },
    },
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-light-effect-card-feature-editor")
export class HuiLightEffectCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: LightEntity;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _config?: LightEffectCardFeatureConfig;

  public setConfig(config: LightEffectCardFeatureConfig): void {
    this._config = config;
  }

  private _formContext = memoizeOne((entityId: string | undefined) => ({
    filter_entity: entityId,
  }));

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data = customizableListData(this._config, "effects");

    return html`
      <ha-form
        .data=${data}
        .schema=${SCHEMA}
        .context=${this._formContext(this.context?.entity_id)}
        .computeLabel=${this._computeLabelCallback}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(
    ev: ValueChangedEvent<LightEffectCardFeatureConfig>
  ): void {
    const defaults = this._stateObj?.attributes.effect_list ?? [];
    const config = processCustomizableListValue<LightEffectCardFeatureConfig>(
      ev.detail.value,
      "effects",
      defaults
    );
    fireEvent(this, "config-changed", { config });
  }

  private _computeLabelCallback = (schema: SchemaUnion<typeof SCHEMA>) =>
    this._localize(
      `ui.panel.lovelace.editor.features.types.light-effect.${schema.name}`
    );
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-light-effect-card-feature-editor": HuiLightEffectCardFeatureEditor;
  }
}
