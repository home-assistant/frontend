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
import type { VacuumEntity } from "../../../../data/vacuum";
import type { ValueChangedEvent } from "../../../../types";
import type {
  LovelaceCardFeatureContext,
  VacuumFanSpeedCardFeatureConfig,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import {
  customizableListData,
  customizableStateListSchema,
  processCustomizableListValue,
} from "./customizable-list-feature";

const SCHEMA = customizableStateListSchema("fan_speeds", "fan_speed");

@customElement("hui-vacuum-fan-speed-card-feature-editor")
export class HuiVacuumFanSpeedCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: VacuumEntity | null;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _config?: VacuumFanSpeedCardFeatureConfig;

  public setConfig(config: VacuumFanSpeedCardFeatureConfig): void {
    this._config = config;
  }

  private _formContext = memoizeOne((entityId: string | undefined) => ({
    filter_entity: entityId,
  }));

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.vacuum-fan-speed"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data = customizableListData(this._config, "fan_speeds");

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

  private _valueChanged(
    ev: ValueChangedEvent<VacuumFanSpeedCardFeatureConfig>
  ): void {
    const defaults = this._stateObj?.attributes.fan_speed_list ?? [];
    const config =
      processCustomizableListValue<VacuumFanSpeedCardFeatureConfig>(
        ev.detail.value,
        "fan_speeds",
        defaults
      );
    fireEvent(this, "config-changed", { config });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-vacuum-fan-speed-card-feature-editor": HuiVacuumFanSpeedCardFeatureEditor;
  }
}
