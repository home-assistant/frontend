import { css, html, LitElement, nothing } from "lit";
import { customElement, property, queryAll, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { ensureArray } from "../../../../../common/array/ensure-array";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { isTemplate } from "../../../../../common/string/has-template";
import { waitTemplateShowsSlots } from "../../../../../data/action";
import type { Action, WaitAction } from "../../../../../data/script";
import "../ha-automation-action";
import type HaAutomationAction from "../ha-automation-action";
import type { ActionElement } from "../ha-automation-action-row";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-form/ha-form";
import { AutomationFieldErrorsController } from "../../automation-field-errors";
import type {
  HaFormSchema,
  SchemaUnion,
} from "../../../../../components/ha-form/types";
import type { TimeoutType } from "../../types";

@customElement("ha-automation-action-wait_template")
export class HaWaitAction extends LitElement implements ActionElement {
  private readonly _fieldErrors = new AutomationFieldErrorsController(this, {
    inlineFields: ["wait_template", "timeout", "continue_on_timeout"],
  });

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: false }) public action!: WaitAction;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, attribute: "sidebar" }) public inSidebar = false;

  @property({ type: Boolean, attribute: "indent" }) public indent = false;

  @queryAll("ha-automation-action")
  private _actionElements?: HaAutomationAction[];

  public static get defaultConfig(): WaitAction {
    return { wait_template: "" };
  }

  private _schema = memoizeOne(
    (timeoutType: TimeoutType, timeoutSet: boolean) =>
      [
        {
          name: "wait_template",
          selector: { template: {} },
        },
        {
          name: "timeout",
          required: false,
          selector:
            timeoutType === "string_template"
              ? { template: {} }
              : timeoutType === "object_template"
                ? { object: {} }
                : { duration: { enable_millisecond: true } },
        },
        {
          name: "continue_on_timeout",
          selector: { boolean: {} },
          default: timeoutSet,
          disabled: !timeoutSet,
        },
      ] as const satisfies readonly HaFormSchema[]
  );

  protected render() {
    const timeout = this.action.timeout;
    const timeoutType: TimeoutType =
      typeof timeout === "string" && isTemplate(timeout)
        ? "string_template"
        : typeof timeout === "object" &&
            timeout !== null &&
            Object.values(timeout).some(
              (v) => typeof v === "string" && isTemplate(v)
            )
          ? "object_template"
          : "duration";
    const hasTimeout = this._hasTimeout(this.action);
    const branchesAllowed =
      hasTimeout && this.action.continue_on_timeout !== false;

    return html`
      ${
        this.inSidebar || (!this.inSidebar && !this.indent)
          ? html`
              <ha-form
                .error=${this._fieldErrors.fields}
                .computeError=${this._fieldErrors.formError(
                  this._computeLabelCallback
                )}
                .data=${this.action}
                .schema=${this._schema(timeoutType, timeout !== undefined)}
                .disabled=${this.disabled}
                .computeLabel=${this._computeLabelCallback}
                @value-changed=${this._formValueChanged}
              ></ha-form>
            `
          : nothing
      }
      ${
        (this.indent || (!this.inSidebar && !this.indent)) &&
        waitTemplateShowsSlots(this.action)
          ? html`
              ${
                !branchesAllowed
                  ? html`<ha-alert alert-type="warning">
                      ${this._localize(
                        "ui.panel.config.automation.editor.actions.type.wait_template.branches_need_timeout"
                      )}
                    </ha-alert>`
                  : nothing
              }
              <h4>
                ${this._localize(
                  "ui.panel.config.automation.editor.actions.type.wait_template.on_complete"
                )}:
              </h4>
              <ha-automation-action
                path-key="on_complete"
                .actions=${ensureArray(this.action.on_complete ?? [])}
                .disabled=${this.disabled}
                @value-changed=${this._onCompleteChanged}
                .narrow=${this.narrow}
                .optionsInSidebar=${this.indent}
              ></ha-automation-action>
              <h4>
                ${this._localize(
                  "ui.panel.config.automation.editor.actions.type.wait_template.on_timeout"
                )}:
              </h4>
              <ha-automation-action
                path-key="on_timeout"
                .actions=${ensureArray(this.action.on_timeout ?? [])}
                .disabled=${this.disabled}
                @value-changed=${this._onTimeoutChanged}
                .narrow=${this.narrow}
                .optionsInSidebar=${this.indent}
              ></ha-automation-action>
            `
          : nothing
      }
    `;
  }

  private _hasTimeout(action: WaitAction): boolean {
    return (
      action.timeout !== undefined &&
      action.timeout !== null &&
      action.timeout !== ""
    );
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<ReturnType<typeof this._schema>>
  ): string =>
    this._localize(
      `ui.panel.config.automation.editor.actions.type.wait_template.${
        schema.name === "continue_on_timeout" ? "continue_timeout" : schema.name
      }`
    );

  private _formValueChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    const value = { ...ev.detail.value };
    if (value.timeout === undefined) {
      delete value.continue_on_timeout;
    }
    fireEvent(this, "value-changed", { value });
  }

  private _onCompleteChanged(ev: CustomEvent) {
    this._branchChanged(ev, "on_complete");
  }

  private _onTimeoutChanged(ev: CustomEvent) {
    this._branchChanged(ev, "on_timeout");
  }

  private _branchChanged(ev: CustomEvent, key: "on_complete" | "on_timeout") {
    ev.stopPropagation();
    const actions = ev.detail.value as Action[];
    const newValue: WaitAction = {
      ...this.action,
      [key]: actions,
    };
    if (actions.length === 0) {
      delete newValue[key];
    }
    fireEvent(this, "value-changed", { value: newValue });
  }

  public expandAll() {
    this._actionElements?.forEach((element) => element.expandAll?.());
  }

  public collapseAll() {
    this._actionElements?.forEach((element) => element.collapseAll?.());
  }

  static styles = css`
    ha-alert {
      display: block;
      margin-top: var(--ha-space-4);
    }
    h4 {
      color: var(--secondary-text-color);
      margin-bottom: 8px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-action-wait_template": HaWaitAction;
  }
}
