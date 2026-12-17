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
import type { AlertBadgeConfig } from "../../badges/types";
import { ALERT_BADGE_DEFAULT_CONFIG } from "../../badges/hui-alert-badge";
import type { LovelaceBadgeEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceBadgeConfig } from "../structs/base-badge-struct";
import { entityNameStruct } from "../structs/entity-name-struct";
import { alertBadgeContentSchema, alertSchema } from "./alert-schema";
import {
  badgeContentConfigFromForm,
  badgeContentFormData,
} from "./content-schema";
import { entityInteractionsSchema } from "./interactions-schema";

const badgeConfigStruct = assign(
  baseLovelaceBadgeConfig,
  object({
    entity: optional(string()),
    name: optional(entityNameStruct),
    icon: optional(string()),
    alert_color: optional(string()),
    clear_color: optional(string()),
    pulse: optional(boolean()),
    show_name: optional(boolean()),
    show_state: optional(boolean()),
    show_icon: optional(boolean()),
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
  alertBadgeContentSchema,
  entityInteractionsSchema(),
] as const satisfies readonly HaFormSchema[];

@customElement("hui-alert-badge-editor")
export class HuiAlertBadgeEditor
  extends LitElement
  implements LovelaceBadgeEditor
{
  @state() private _config?: AlertBadgeConfig;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  public setConfig(config: AlertBadgeConfig): void {
    assert(config, badgeConfigStruct);
    this._config = { ...ALERT_BADGE_DEFAULT_CONFIG, ...config };
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.badge.alert")
  );

  private _formData = memoizeOne(badgeContentFormData<AlertBadgeConfig>);

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${this._formData(this._config)}
        .schema=${SCHEMA}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: ValueChangedEvent<AlertBadgeConfig>): void {
    ev.stopPropagation();

    const config = badgeContentConfigFromForm(ev.detail.value);

    fireEvent(this, "config-changed", { config });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-alert-badge-editor": HuiAlertBadgeEditor;
  }
}
