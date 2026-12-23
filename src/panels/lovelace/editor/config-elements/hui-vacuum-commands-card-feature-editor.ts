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
import { editorTranslations } from "../editor-translations";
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
  private _stateObj?: HassEntityState | null;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: VacuumCommandsCardFeatureConfig;

  public setConfig(config: VacuumCommandsCardFeatureConfig): void {
    this._config = config;
  }

  private _schema = memoizeOne((stateObj: HassEntityState | undefined) =>
    customizableListSchema({
      field: "commands",
      translationKey: "commands",
      options: VACUUM_COMMANDS.filter(
        (command) => stateObj && supportsVacuumCommand(stateObj, command)
      ),
    })
  );

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.vacuum-commands"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data = customizableListData(this._config, "commands");
    const schema = this._schema(this._stateObj ?? undefined);

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${data}
        .schema=${schema}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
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
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-vacuum-commands-card-feature-editor": HuiVacuumCommandsCardFeatureEditor;
  }
}
