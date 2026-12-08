import type { PropertyValues } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { hasTemplate } from "../../../../../common/string/has-template";
import type { HaDurationData } from "../../../../../components/ha-duration-input";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-duration-input";
import type { DelayAction } from "../../../../../data/script";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import type { ActionElement } from "../ha-automation-action-row";
import { createDurationData } from "../../../../../common/datetime/create_duration_data";
import { errorMessage } from "../../automation-errors";
import { AutomationFieldErrorsController } from "../../automation-field-errors";

@customElement("ha-automation-action-delay")
export class HaDelayAction extends LitElement implements ActionElement {
  private readonly _fieldErrors = new AutomationFieldErrorsController(this, {
    inlineFields: ["delay"],
  });

  @property({ type: Boolean }) public disabled = false;

  @property({ attribute: false }) public action!: DelayAction;

  @state() private _timeData?: HaDurationData;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  public static get defaultConfig(): DelayAction {
    return { delay: "" };
  }

  public static checkUiSupport(
    localize: LocalizeFunc,
    action: DelayAction
  ): Error | undefined {
    // Check for templates in action. If found, revert to YAML mode.
    if (hasTemplate(action)) {
      return Error(localize("ui.errors.config.no_template_editor_support"));
    }
    return undefined;
  }

  public willUpdate(changedProperties: PropertyValues<this>) {
    if (!changedProperties.has("action")) {
      return;
    }
    const err = this.action
      ? HaDelayAction.checkUiSupport(this._localize, this.action)
      : undefined;
    if (err) {
      fireEvent(this, "ui-mode-not-available", err);
      return;
    }

    this._timeData = createDurationData(this.action.delay);
  }

  protected render() {
    const label = this._localize(
      "ui.panel.config.automation.editor.actions.type.delay.delay"
    );
    const error = this._fieldErrors.fieldError("delay");
    return html`${
        error
          ? html`<ha-alert own-margin alert-type="error">
              ${errorMessage(this._localize, error, label)}
            </ha-alert>`
          : nothing
      }
      <ha-duration-input
        .label=${label}
        .disabled=${this.disabled}
        .data=${this._timeData}
        enable-millisecond
        required
        @value-changed=${this._valueChanged}
      ></ha-duration-input>`;
  }

  private _valueChanged(ev: CustomEvent) {
    ev.stopPropagation();
    const value = ev.detail.value;
    if (!value) {
      return;
    }
    fireEvent(this, "value-changed", {
      value: { ...this.action, delay: value },
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-action-delay": HaDelayAction;
  }
}
