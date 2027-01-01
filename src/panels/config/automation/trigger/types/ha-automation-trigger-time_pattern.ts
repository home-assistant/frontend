import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { fireEvent } from "../../../../../common/dom/fire_event";
import "../../../../../components/ha-form/ha-form";
import type { SchemaUnion } from "../../../../../components/ha-form/types";
import type { TimePatternTrigger } from "../../../../../data/automation";
import type { TriggerElement } from "../ha-automation-trigger-row";
import { AutomationFieldErrorsController } from "../../automation-field-errors";

const SCHEMA = [
  { name: "hours", selector: { text: {} } },
  { name: "minutes", selector: { text: {} } },
  { name: "seconds", selector: { text: {} } },
] as const;

@customElement("ha-automation-trigger-time_pattern")
export class HaTimePatternTrigger extends LitElement implements TriggerElement {
  private readonly _fieldErrors = new AutomationFieldErrorsController(this, {
    inlineFields: ["hours", "minutes", "seconds"],
  });

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: false }) public trigger!: TimePatternTrigger;

  @property({ type: Boolean }) public disabled = false;

  public static get defaultConfig(): TimePatternTrigger {
    return { trigger: "time_pattern" };
  }

  protected render() {
    return html`
      <ha-form
        .error=${this._fieldErrors.fields}
        .computeError=${this._fieldErrors.formError(this._computeLabelCallback)}
        .schema=${SCHEMA}
        .data=${this.trigger}
        .disabled=${this.disabled}
        .computeLabel=${this._computeLabelCallback}
        .computeHelper=${this._computeHelperCallback}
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
    schema: SchemaUnion<typeof SCHEMA>
  ): string =>
    this._localize(
      `ui.panel.config.automation.editor.triggers.type.time_pattern.${schema.name}`
    );

  private _computeHelperCallback = (
    _schema: SchemaUnion<typeof SCHEMA>
  ): string =>
    this._localize(
      `ui.panel.config.automation.editor.triggers.type.time_pattern.help`
    );
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-trigger-time_pattern": HaTimePatternTrigger;
  }
}
