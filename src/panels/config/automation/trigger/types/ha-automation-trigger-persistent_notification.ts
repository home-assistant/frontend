import memoizeOne from "memoize-one";

import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-form/ha-form";
import type { SchemaUnion } from "../../../../../components/ha-form/types";
import "../../../../../components/ha-icon-button";
import type { PersistentNotificationTrigger } from "../../../../../data/automation";
import type { TriggerElement } from "../ha-automation-trigger-row";
import { AutomationFieldErrorsController } from "../../automation-field-errors";

const DEFAULT_UPDATE_TYPES = ["added", "removed"];
const DEFAULT_NOTIFICATION_ID = "";

@customElement("ha-automation-trigger-persistent_notification")
export class HaPersistentNotificationTrigger
  extends LitElement
  implements TriggerElement
{
  private readonly _fieldErrors = new AutomationFieldErrorsController(this, {
    inlineFields: ["notification_id", "update_type"],
  });

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: false })
  public trigger!: PersistentNotificationTrigger;

  @property({ type: Boolean }) public disabled = false;

  private _schema = memoizeOne(
    (localize: LocalizeFunc) =>
      [
        {
          name: "notification_id",
          required: false,
          selector: { text: {} },
        },
        {
          name: "update_type",
          type: "multi_select",
          required: false,
          options: [
            [
              "added",
              localize(
                "ui.panel.config.automation.editor.triggers.type.persistent_notification.update_types.added"
              ),
            ],
            [
              "removed",
              localize(
                "ui.panel.config.automation.editor.triggers.type.persistent_notification.update_types.removed"
              ),
            ],
            [
              "current",
              localize(
                "ui.panel.config.automation.editor.triggers.type.persistent_notification.update_types.current"
              ),
            ],
            [
              "updated",
              localize(
                "ui.panel.config.automation.editor.triggers.type.persistent_notification.update_types.updated"
              ),
            ],
          ],
        },
      ] as const
  );

  public static get defaultConfig(): PersistentNotificationTrigger {
    return {
      trigger: "persistent_notification",
      update_type: [...DEFAULT_UPDATE_TYPES],
      notification_id: DEFAULT_NOTIFICATION_ID,
    };
  }

  protected render() {
    const schema = this._schema(this._localize);
    return html`
      <ha-form
        .error=${this._fieldErrors.fields}
        .computeError=${this._fieldErrors.formError(this._computeLabelCallback)}
        .schema=${schema}
        .data=${this.trigger}
        .disabled=${this.disabled}
        .computeLabel=${this._computeLabelCallback}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    const newTrigger = ev.detail.value;
    fireEvent(this, "value-changed", { value: newTrigger });
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<ReturnType<typeof this._schema>>
  ): string =>
    this._localize(
      `ui.panel.config.automation.editor.triggers.type.persistent_notification.${schema.name}`
    );
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-trigger-persistent_notification": HaPersistentNotificationTrigger;
  }
}
