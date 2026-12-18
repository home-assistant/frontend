import type { ContextType } from "@lit/context";
import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../common/decorators/consume";
import { internationalizationContext } from "../../../../../data/context";
import { ensureArray } from "../../../../../common/array/ensure-array";
import {
  sortWeekdays,
  weekdaysFromFirst,
} from "../../../../../common/datetime/sort_weekdays";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-form/ha-form";
import type { SchemaUnion } from "../../../../../components/ha-form/types";
import type { TimeCondition } from "../../../../../data/automation";
import type { FrontendLocaleData } from "../../../../../data/translation";
import type { ConditionElement } from "../ha-automation-condition-row";
import { AutomationFieldErrorsController } from "../../automation-field-errors";

@customElement("ha-automation-condition-time")
export class HaTimeCondition extends LitElement implements ConditionElement {
  private readonly _fieldErrors = new AutomationFieldErrorsController(this, {
    inlineFields: ["after", "before", "weekday"],
  });

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @property({ attribute: false }) public condition!: TimeCondition;

  @state() private _inputModeBefore?: boolean;

  @state() private _inputModeAfter?: boolean;

  @property({ type: Boolean }) public disabled = false;

  public static get defaultConfig(): TimeCondition {
    return { condition: "time" };
  }

  private _schema = memoizeOne(
    (
      localize: LocalizeFunc,
      locale: FrontendLocaleData,
      inputModeAfter?: boolean,
      inputModeBefore?: boolean
    ) => {
      const sortedDays = weekdaysFromFirst(locale);
      return [
        {
          name: "mode_after",
          type: "select",
          required: true,
          options: [
            [
              "value",
              localize(
                "ui.panel.config.automation.editor.conditions.type.time.type_value"
              ),
            ],
            [
              "input",
              localize(
                "ui.panel.config.automation.editor.conditions.type.time.type_input"
              ),
            ],
          ],
        },
        {
          name: "after",
          selector: inputModeAfter
            ? {
                entity: {
                  filter: [
                    { domain: "input_datetime" },
                    { domain: "time" },
                    { domain: "sensor", device_class: "timestamp" },
                  ],
                },
              }
            : { time: {} },
        },
        {
          name: "mode_before",
          type: "select",
          required: true,
          options: [
            [
              "value",
              localize(
                "ui.panel.config.automation.editor.conditions.type.time.type_value"
              ),
            ],
            [
              "input",
              localize(
                "ui.panel.config.automation.editor.conditions.type.time.type_input"
              ),
            ],
          ],
        },
        {
          name: "before",
          selector: inputModeBefore
            ? {
                entity: {
                  filter: [
                    { domain: "input_datetime" },
                    { domain: "time" },
                    { domain: "sensor", device_class: "timestamp" },
                  ],
                },
              }
            : { time: {} },
        },
        {
          type: "multi_select",
          name: "weekday",
          options: sortedDays.map(
            (day) =>
              [
                day,
                localize(
                  `ui.panel.config.automation.editor.conditions.type.time.weekdays.${day}`
                ),
              ] as const
          ),
        },
      ] as const;
    }
  );

  protected render() {
    const inputModeBefore =
      this._inputModeBefore ??
      (this.condition.before?.startsWith("input_datetime.") ||
        this.condition.before?.startsWith("time.") ||
        this.condition.before?.startsWith("sensor."));
    const inputModeAfter =
      this._inputModeAfter ??
      (this.condition.after?.startsWith("input_datetime.") ||
        this.condition.after?.startsWith("time.") ||
        this.condition.after?.startsWith("sensor."));

    const schema = this._schema(
      this._i18n.localize,
      this._i18n.locale,
      inputModeAfter,
      inputModeBefore
    );

    const data = {
      mode_before: inputModeBefore ? "input" : "value",
      mode_after: inputModeAfter ? "input" : "value",
      ...this.condition,
    };

    return html`
      <ha-form
        .error=${this._fieldErrors.fields}
        .computeError=${this._fieldErrors.formError(this._computeLabelCallback)}
        .data=${data}
        .schema=${schema}
        .disabled=${this.disabled}
        @value-changed=${this._valueChanged}
        .computeLabel=${this._computeLabelCallback}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    const newValue = ev.detail.value;

    this._inputModeAfter = newValue.mode_after === "input";
    this._inputModeBefore = newValue.mode_before === "input";

    delete newValue.mode_after;
    delete newValue.mode_before;

    if (newValue.weekday) {
      newValue.weekday = sortWeekdays(
        this._i18n.locale,
        ensureArray(newValue.weekday)
      );
    }

    Object.keys(newValue).forEach((key) =>
      newValue[key] === undefined ||
      newValue[key] === "" ||
      (Array.isArray(newValue[key]) && newValue[key].length === 0)
        ? delete newValue[key]
        : {}
    );

    fireEvent(this, "value-changed", { value: newValue });
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<ReturnType<typeof this._schema>>
  ): string =>
    this._i18n.localize(
      `ui.panel.config.automation.editor.conditions.type.time.${schema.name}`
    );
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-automation-condition-time": HaTimeCondition;
  }
}
