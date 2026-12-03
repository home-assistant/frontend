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
import type {
  HaFormSchema,
  SchemaUnion,
} from "../../../../components/ha-form/types";
import { supportedAlarmModes } from "../../../../data/alarm_control_panel";
import type {
  AlarmModesCardFeatureConfig,
  LovelaceCardFeatureContext,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";

type AlarmModesCardFeatureData = AlarmModesCardFeatureConfig & {
  customize_modes: boolean;
};

@customElement("hui-alarm-modes-card-feature-editor")
export class HuiAlarmModesCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: HassEntityState;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: AlarmModesCardFeatureConfig;

  public setConfig(config: AlarmModesCardFeatureConfig): void {
    this._config = config;
  }

  private _schema = memoizeOne(
    (localize: LocalizeFunc, stateObj: HassEntityState | undefined) =>
      [
        {
          name: "customize_modes",
          selector: {
            boolean: {},
          },
        },
        {
          name: "modes",
          visible: { field: "customize_modes", value: true },
          selector: {
            select: {
              multiple: true,
              reorder: true,
              options: stateObj
                ? supportedAlarmModes(stateObj).map((mode) => ({
                    value: mode,
                    label: `${localize(
                      `ui.panel.lovelace.editor.features.types.alarm-modes.modes_list.${mode}`
                    )}`,
                  }))
                : [],
            },
          },
        },
      ] as const satisfies readonly HaFormSchema[]
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data: AlarmModesCardFeatureData = {
      ...this._config,
      customize_modes: this._config.modes !== undefined,
    };

    const schema = this._schema(this._localize, this._stateObj);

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
    const { customize_modes, ...config } = ev.detail
      .value as AlarmModesCardFeatureData;

    if (customize_modes && !config.modes) {
      config.modes = this._stateObj
        ? supportedAlarmModes(this._stateObj).reverse()
        : [];
    }
    if (!customize_modes && config.modes) {
      delete config.modes;
    }

    fireEvent(this, "config-changed", { config: config });
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<ReturnType<typeof this._schema>>
  ) => {
    switch (schema.name) {
      case "modes":
      case "customize_modes":
        return this._localize(
          `ui.panel.lovelace.editor.features.types.alarm-modes.${schema.name}`
        );
      default:
        return "";
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-alarm-modes-card-feature-editor": HuiAlarmModesCardFeatureEditor;
  }
}
