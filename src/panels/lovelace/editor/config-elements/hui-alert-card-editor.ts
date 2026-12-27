import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { assert, assign, boolean, object, optional, string } from "superstruct";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import { ALERT_DOMAINS } from "../../../../common/entity/alert_active";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { ValueChangedEvent } from "../../../../types";
import type { AlertCardConfig } from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { entityNameStruct } from "../structs/entity-name-struct";
import { alertCardContentSchema, alertSchema } from "./alert-schema";
import {
  tileContentConfigFromForm,
  tileContentFormData,
} from "./content-schema";
import { entityInteractionsSchema } from "./interactions-schema";

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    entity: optional(string()),
    name: optional(entityNameStruct),
    icon: optional(string()),
    alert_color: optional(string()),
    clear_color: optional(string()),
    pulse: optional(boolean()),
    hide_state: optional(boolean()),
    vertical: optional(boolean()),
    tap_action: optional(actionConfigStruct),
    hold_action: optional(actionConfigStruct),
    double_tap_action: optional(actionConfigStruct),
  })
);

const SCHEMA = [
  {
    name: "entity",
    required: true,
    selector: { entity: { filter: { domain: ALERT_DOMAINS } } },
  },
  alertSchema(),
  alertCardContentSchema,
  entityInteractionsSchema(),
] as const satisfies readonly HaFormSchema[];

@customElement("hui-alert-card-editor")
export class HuiAlertCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _config?: AlertCardConfig;

  public setConfig(config: AlertCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.alert")
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${tileContentFormData(this._config)}
        .schema=${SCHEMA}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: ValueChangedEvent<AlertCardConfig>): void {
    ev.stopPropagation();

    const config = tileContentConfigFromForm(ev.detail.value);

    fireEvent(this, "config-changed", { config });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-alert-card-editor": HuiAlertCardEditor;
  }
}
