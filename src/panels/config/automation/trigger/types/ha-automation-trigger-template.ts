import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import type { TemplateTrigger } from "../../../../../data/automation";
import type { HomeAssistant } from "../../../../../types";
import "../../../../../components/ha-form/ha-form";
import { AutomationFieldErrorsController } from "../../automation-field-errors";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { SchemaUnion } from "../../../../../components/ha-form/types";

const SCHEMA = [
  { name: "value_template", required: true, selector: { template: {} } },
  {
    name: "for",
    selector: {
      choose: {
        translation_key:
          "ui.panel.config.automation.editor.triggers.type.template.for_type",
        choices: {
          duration: { selector: { duration: {} } },
          template: { selector: { template: {} } },
        },
      },
    },
  },
] as const;

@customElement("ha-automation-trigger-template")
export class HaTemplateTrigger extends LitElement {
  private readonly _fieldErrors = new AutomationFieldErrorsController(this, {
    inlineFields: ["value_template", "for"],
  });

  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: false }) public trigger!: TemplateTrigger;

  @property({ type: Boolean }) public disabled = false;

  public static get defaultConfig(): TemplateTrigger {
    return { trigger: "template", value_template: "" };
  }

  private _unwrapForValue(
    forValue: Record<string, unknown> | undefined
  ): TemplateTrigger["for"] {
    if (!forValue || !forValue.active_choice) {
      return forValue as TemplateTrigger["for"];
    }
    if (forValue.active_choice === "template") {
      return forValue.template as string;
    }
    return forValue.duration as TemplateTrigger["for"];
  }

  protected render() {
    const data = {
      ...this.trigger,
    };

    return html`
      <ha-form
        .error=${this._fieldErrors.fields}
        .computeError=${this._fieldErrors.formError(this._computeLabelCallback)}
        .hass=${this.hass}
        .data=${data}
        .schema=${SCHEMA}
        .localizeValue=${this._localize}
        @value-changed=${this._valueChanged}
        .computeLabel=${this._computeLabelCallback}
        .disabled=${this.disabled}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    const newTrigger = ev.detail.value;

    newTrigger.for = this._unwrapForValue(newTrigger.for);

    if (
      newTrigger.for &&
      typeof newTrigger.for === "object" &&
      Object.values(newTrigger.for).every((value) => value === 0)
    ) {
      delete newTrigger.for;
    }

    fireEvent(this, "value-changed", { value: newTrigger });
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<typeof SCHEMA>
  ): string =>
    this._localize(
      `ui.panel.config.automation.editor.triggers.type.template.${schema.name}`
    );
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-trigger-template": HaTemplateTrigger;
  }
}
