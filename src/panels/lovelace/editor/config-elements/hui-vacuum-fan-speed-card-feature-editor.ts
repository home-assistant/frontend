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
import type { FormatEntityAttributeValueFunc } from "../../../../common/translations/entity-state";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { SchemaUnion } from "../../../../components/ha-form/types";
import { formattersContext } from "../../../../data/context";
import type { VacuumEntity } from "../../../../data/vacuum";
import type {
  HomeAssistantFormatters,
  ValueChangedEvent,
} from "../../../../types";
import type {
  LovelaceCardFeatureContext,
  VacuumFanSpeedCardFeatureConfig,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import {
  customizableListData,
  customizableListSchema,
  processCustomizableListValue,
} from "./customizable-list-feature";

@customElement("hui-vacuum-fan-speed-card-feature-editor")
export class HuiVacuumFanSpeedCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: VacuumEntity;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<HomeAssistantFormatters, FormatEntityAttributeValueFunc>({
    transformer: (formatters) => formatters?.formatEntityAttributeValue,
  })
  private _formatEntityAttributeValue!: FormatEntityAttributeValueFunc;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _config?: VacuumFanSpeedCardFeatureConfig;

  public setConfig(config: VacuumFanSpeedCardFeatureConfig): void {
    this._config = config;
  }

  private _schema = memoizeOne(
    (
      formatEntityAttributeValue: FormatEntityAttributeValueFunc,
      stateObj: VacuumEntity | undefined
    ) =>
      customizableListSchema({
        field: "fan_speeds",
        options:
          stateObj?.attributes.fan_speed_list?.map((speed) => ({
            value: speed,
            label: formatEntityAttributeValue(stateObj, "fan_speed", speed),
          })) ?? [],
      })
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data = customizableListData(this._config, "fan_speeds");
    const schema = this._schema(
      this._formatEntityAttributeValue,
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

  private _computeLabelCallback = (
    schema: SchemaUnion<ReturnType<typeof this._schema>>
  ) =>
    this._localize(
      `ui.panel.lovelace.editor.features.types.vacuum-fan-speed.${schema.name}`
    );
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-vacuum-fan-speed-card-feature-editor": HuiVacuumFanSpeedCardFeatureEditor;
  }
}
