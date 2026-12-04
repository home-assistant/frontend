import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { array, assert, assign, object, optional, string } from "superstruct";
import { consume } from "../../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import { supportsFeature } from "../../../../common/entity/supports-feature";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { SchemaUnion } from "../../../../components/ha-form/types";
import { ALARM_MODES } from "../../../../data/alarm_control_panel";
import { statesContext } from "../../../../data/context";
import {
  ALARM_MODE_STATE_MAP,
  DEFAULT_STATES,
  filterSupportedAlarmStates,
} from "../../cards/hui-alarm-panel-card";
import type {
  AlarmPanelCardConfig,
  AlarmPanelCardConfigState,
} from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { entityNameStruct } from "../structs/entity-name-struct";

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    entity: optional(string()),
    name: optional(entityNameStruct),
    states: optional(array()),
    theme: optional(string()),
  })
);

const states = Object.keys(ALARM_MODE_STATE_MAP) as AlarmPanelCardConfigState[];

@customElement("hui-alarm-panel-card-editor")
export class HuiAlarmPanelCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @state() private _config?: AlarmPanelCardConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @consume({ context: statesContext, subscribe: true })
  private _states?: ContextType<typeof statesContext>;

  public setConfig(config: AlarmPanelCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  private _schema = memoizeOne(
    (
      localize: LocalizeFunc,
      stateObj: HassEntityState | undefined,
      config_states: AlarmPanelCardConfigState[]
    ) =>
      [
        {
          name: "entity",
          required: true,
          selector: { entity: { domain: "alarm_control_panel" } },
        },
        {
          name: "name",
          selector: {
            entity_name: {},
          },
          context: { entity: "entity" },
        },
        { name: "theme", selector: { theme: {} } },
        {
          name: "states",
          selector: {
            select: {
              multiple: true,
              mode: "list",
              options: states.map((s) => ({
                value: s,
                label: localize(`ui.card.alarm_control_panel.${s}`),
                disabled:
                  !config_states.includes(s) &&
                  (!stateObj ||
                    !supportsFeature(
                      stateObj,
                      ALARM_MODES[ALARM_MODE_STATE_MAP[s]].feature || 0
                    )),
              })),
            },
          },
        },
      ] as const
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const defaultFilteredStates = filterSupportedAlarmStates(
      this._stateObj,
      DEFAULT_STATES
    );
    const config = { states: defaultFilteredStates, ...this._config };

    return html`
      <ha-form
        .data=${config}
        .schema=${this._schema(this._localize, this._stateObj, config.states)}
        .computeLabel=${this._computeLabelCallback}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    const newConfig = ev.detail.value;

    // Sort states in a consistent order
    if (newConfig.states) {
      const sortStates = states.filter((s) => newConfig.states.includes(s));
      newConfig.states = sortStates;
    }

    // When changing entities, clear any states that the new entity does not support
    if (newConfig.states && newConfig.entity !== this._config?.entity) {
      const newStateObj = this._states?.[newConfig.entity];
      if (newStateObj) {
        newConfig.states = filterSupportedAlarmStates(
          newStateObj,
          newConfig.states
        );
      }
    }

    fireEvent(this, "config-changed", { config: newConfig });
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<ReturnType<typeof this._schema>>
  ) => {
    switch (schema.name) {
      case "entity":
        return this._localize("ui.panel.lovelace.editor.card.generic.entity");
      case "name":
        return this._localize("ui.panel.lovelace.editor.card.generic.name");
      case "theme":
        return `${this._localize(
          "ui.panel.lovelace.editor.card.generic.theme"
        )} (${this._localize(
          "ui.panel.lovelace.editor.card.config.optional"
        )})`;
      default:
        // "states"
        return this._localize(
          "ui.panel.lovelace.editor.card.alarm-panel.available_states"
        );
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-alarm-panel-card-editor": HuiAlarmPanelCardEditor;
  }
}
