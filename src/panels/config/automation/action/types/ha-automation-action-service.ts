import type { ContextType } from "@lit/context";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { assert } from "superstruct";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { consume } from "../../../../../common/decorators/consume";
import { servicesContext } from "../../../../../data/context";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { hasTemplate } from "../../../../../common/string/has-template";
import "../../../../../components/ha-checkbox";
import "../../../../../components/ha-service-control";
import "../../../../../components/input/ha-input";
import type { HaInput } from "../../../../../components/input/ha-input";
import type { ServiceAction } from "../../../../../data/script";
import { serviceActionStruct } from "../../../../../data/script";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import type { HomeAssistant } from "../../../../../types";
import { errorMessage, targetErrorText } from "../../automation-errors";
import { AutomationFieldErrorsController } from "../../automation-field-errors";
import type { ActionElement } from "../ha-automation-action-row";

@customElement("ha-automation-action-service")
export class HaServiceAction extends LitElement implements ActionElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @property({ attribute: false }) public action!: ServiceAction;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public narrow = false;

  @state() private _action?: ServiceAction;

  @state() private _responseChecked = false;

  private readonly _fieldErrors = new AutomationFieldErrorsController(this, {
    inlineFields: ["target", "data"],
  });

  public static get defaultConfig(): ServiceAction {
    return { action: "", data: {} };
  }

  public static checkUiSupport(
    localize: LocalizeFunc,
    action: ServiceAction
  ): Error | undefined {
    try {
      assert(action, serviceActionStruct);
    } catch (err: any) {
      return err;
    }
    if (
      action &&
      Object.entries(action).some(
        ([key, val]) => !["data", "target"].includes(key) && hasTemplate(val)
      )
    ) {
      return Error(localize("ui.errors.config.no_template_editor_support"));
    }
    return undefined;
  }

  protected willUpdate(changedProperties: PropertyValues<this>) {
    if (!changedProperties.has("action")) {
      return;
    }
    const err = HaServiceAction.checkUiSupport(this._localize, this.action);
    if (err) {
      fireEvent(this, "ui-mode-not-available", err);
      return;
    }
    if (this.action.entity_id) {
      this._action = {
        ...this.action,
        data: { ...this.action.data, entity_id: this.action.entity_id },
      };
      delete this._action.entity_id;
    } else {
      this._action = this.action;
    }
  }

  protected render() {
    if (!this._action) {
      return nothing;
    }
    const [domain, service] = this._action.action
      ? this._action.action.split(".", 2)
      : [undefined, undefined];

    const targetError = this._fieldErrors.fieldError("target");
    const dataError = this._fieldErrors.ownFieldError("data");

    const optionalResponse =
      domain && service
        ? !!this._services[domain]?.[service]?.response?.optional
        : false;

    return html`
      <ha-service-control
        .narrow=${this.narrow}
        .hass=${this.hass}
        .value=${this._action}
        .disabled=${this.disabled}
        .hidePicker=${!!this._action.metadata}
        .targetError=${
          targetError ? targetErrorText(this._localize, targetError) : undefined
        }
        .dataErrors=${this._fieldErrors.nestedFieldErrors("data")}
        .dataError=${
          dataError ? errorMessage(this._localize, dataError) : undefined
        }
        @value-changed=${this._actionChanged}
      ></ha-service-control>
      ${
        domain && service && this._services[domain]?.[service]?.response
          ? html`<ha-settings-row .narrow=${this.narrow}>
              ${
                optionalResponse
                  ? html`<ha-checkbox
                      .accessibleLabel=${this._localize(
                        "ui.panel.config.automation.editor.actions.type.service.response_variable"
                      )}
                      .checked=${
                        !!this._action.response_variable ||
                        this._responseChecked
                      }
                      .disabled=${this.disabled}
                      @change=${this._responseCheckboxChanged}
                      slot="prefix"
                    ></ha-checkbox>`
                  : html`<div slot="prefix" class="checkbox-spacer"></div>`
              }
              <span
                slot="heading"
                class=${optionalResponse ? "clickable" : ""}
                @click=${optionalResponse ? this._toggleCheckbox : undefined}
                >${this._localize(
                  "ui.panel.config.automation.editor.actions.type.service.response_variable"
                )}</span
              >
              <span
                slot="description"
                class=${optionalResponse ? "clickable" : ""}
                @click=${optionalResponse ? this._toggleCheckbox : undefined}
              >
                ${
                  optionalResponse
                    ? this._localize(
                        "ui.panel.config.automation.editor.actions.type.service.has_optional_response"
                      )
                    : this._localize(
                        "ui.panel.config.automation.editor.actions.type.service.has_response"
                      )
                }
              </span>
              <ha-input
                .value=${this._action.response_variable || ""}
                .required=${!optionalResponse}
                .disabled=${
                  this.disabled ||
                  (optionalResponse &&
                    !this._action.response_variable &&
                    !this._responseChecked)
                }
                @change=${this._responseVariableChanged}
              ></ha-input>
            </ha-settings-row>`
          : nothing
      }
    `;
  }

  private _actionChanged(ev) {
    if (ev.detail.value === this._action) {
      ev.stopPropagation();
    }
    const value = { ...this.action, ...ev.detail.value };
    if ("response_variable" in this.action) {
      const [domain, service] = this._action!.action
        ? this._action!.action.split(".", 2)
        : [undefined, undefined];
      if (
        domain &&
        service &&
        this._services[domain]?.[service] &&
        !("response" in this._services[domain][service])
      ) {
        delete value.response_variable;
        this._responseChecked = false;
      }
    }

    fireEvent(this, "value-changed", { value });
  }

  private _responseVariableChanged(ev: InputEvent) {
    const value = {
      ...this.action,
      response_variable: (ev.target as HaInput).value,
    };
    if (!(ev.target as HaInput).value) {
      delete value.response_variable;
    }
    fireEvent(this, "value-changed", { value });
  }

  private _toggleCheckbox(ev: Event) {
    const checkbox = (
      ev.currentTarget as HTMLElement
    )?.parentElement?.querySelector("ha-checkbox");
    checkbox?.click();
  }

  private _responseCheckboxChanged(ev) {
    this._responseChecked = ev.target.checked;
    if (!this._responseChecked) {
      const value = { ...this.action };
      delete value.response_variable;
      fireEvent(this, "value-changed", { value });
    }
  }

  static styles = css`
    ha-service-control {
      display: block;
      margin: 0 -16px;
    }
    ha-settings-row {
      margin: 0 -16px;
      padding: var(--service-control-padding, 0 16px);
    }
    ha-settings-row {
      --settings-row-content-width: 100%;
      --settings-row-prefix-display: contents;
      border-top: var(
        --service-control-items-border-top,
        1px solid var(--divider-color)
      );
    }
    .checkbox-spacer {
      width: 32px;
    }
    .clickable {
      cursor: pointer;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-action-service": HaServiceAction;
  }
}
