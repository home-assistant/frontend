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
import type { SchemaUnion } from "../../../../components/ha-form/types";
import "../../../../components/ha-form/ha-form";
import {
  supportsVacuumCommand,
  VACUUM_DEFAULT_COMMANDS,
} from "../../card-features/hui-vacuum-commands-card-feature";
import type {
  LovelaceCardFeatureContext,
  VacuumCommandsCardFeatureConfig,
} from "../../card-features/types";
import { VACUUM_COMMANDS } from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import {
  customizableListData,
  customizableListSchema,
  processCustomizableListValue,
} from "./customizable-list-feature";

@customElement("hui-vacuum-commands-card-feature-editor")
export class HuiVacuumCommandsCardFeatureEditor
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

  @state() private _config?: VacuumCommandsCardFeatureConfig;

  public setConfig(config: VacuumCommandsCardFeatureConfig): void {
    this._config = config;
  }

  private _schema = memoizeOne(
    (localize: LocalizeFunc, stateObj: HassEntityState | undefined) =>
      customizableListSchema({
        field: "commands",
        options: VACUUM_COMMANDS.filter(
          (command) => stateObj && supportsVacuumCommand(stateObj, command)
        ).map((command) => ({
          value: command,
          label: localize(
            `ui.panel.lovelace.editor.features.types.vacuum-commands.commands_list.${command}`
          ),
        })),
      })
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data = customizableListData(this._config, "commands");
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
    const stateObj = this._stateObj;
    const defaults = VACUUM_DEFAULT_COMMANDS.filter(
      (command) => stateObj && supportsVacuumCommand(stateObj, command)
    );
    const config =
      processCustomizableListValue<VacuumCommandsCardFeatureConfig>(
        ev.detail.value,
        "commands",
        defaults
      );
    fireEvent(this, "config-changed", { config });
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<ReturnType<typeof this._schema>>
  ) =>
    this._localize(
      `ui.panel.lovelace.editor.features.types.vacuum-commands.${schema.name}`
    );
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-vacuum-commands-card-feature-editor": HuiVacuumCommandsCardFeatureEditor;
  }
}
