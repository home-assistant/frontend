import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import type { TemplateCondition } from "../../../../../data/automation";
import type { SchemaUnion } from "../../../../../components/ha-form/types";
import "../../../../../components/ha-form/ha-form";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { AutomationFieldErrorsController } from "../../automation-field-errors";

const SCHEMA = [
  { name: "value_template", required: true, selector: { template: {} } },
] as const;

@customElement("ha-automation-condition-template")
export class HaTemplateCondition extends LitElement {
  private readonly _fieldErrors = new AutomationFieldErrorsController(this, {
    inlineFields: ["value_template"],
  });

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: false }) public condition!: TemplateCondition;

  @property({ type: Boolean }) public disabled = false;

  public static get defaultConfig(): TemplateCondition {
    return { condition: "template", value_template: "" };
  }

  protected render() {
    return html`
      <ha-form
        .error=${this._fieldErrors.fields}
        .computeError=${this._fieldErrors.formError(this._computeLabelCallback)}
        .data=${this.condition}
        .schema=${SCHEMA}
        @value-changed=${this._valueChanged}
        .computeLabel=${this._computeLabelCallback}
        .disabled=${this.disabled}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    const newCondition = ev.detail.value;
    fireEvent(this, "value-changed", { value: newCondition });
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<typeof SCHEMA>
  ): string =>
    this._localize(
      `ui.panel.config.automation.editor.conditions.type.template.${schema.name}`
    );
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-condition-template": HaTemplateCondition;
  }
}
