import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import {
  literal,
  array,
  object,
  optional,
  string,
  assert,
  enums,
} from "superstruct";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { firstWeekdayIndex } from "../../../../../common/datetime/first_weekday";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { WEEKDAYS_SHORT } from "../../../../../common/datetime/weekday";
import type { TimeCondition } from "../../../common/validate-condition";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { HaFormSchema } from "../../../../../components/ha-form/types";
import "../../../../../components/ha-form/ha-form";
import { internationalizationContext } from "../../../../../data/context";
import type { FrontendLocaleData } from "../../../../../data/translation";
import { editorTranslations } from "../../editor-translations";

const timeConditionStruct = object({
  condition: literal("time"),
  after: optional(string()),
  before: optional(string()),
  weekdays: optional(array(enums(WEEKDAYS_SHORT))),
});

@customElement("ha-card-condition-time")
export class HaCardConditionTime extends LitElement {
  @property({ attribute: false }) public condition!: TimeCondition;

  @property({ type: Boolean }) public disabled = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({
    context: internationalizationContext,
    subscribe: true,
    transform: ({ locale }) => locale,
  })
  private _locale!: FrontendLocaleData;

  public static get defaultConfig(): TimeCondition {
    return { condition: "time", after: "08:00", before: "17:00" };
  }

  protected static validateUIConfig(condition: TimeCondition) {
    return assert(condition, timeConditionStruct);
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.condition-editor.condition.time"
    )
  );

  private _schema = memoizeOne(
    (firstDay: number) =>
      [
        { name: "after", selector: { time: { no_second: true } } },
        { name: "before", selector: { time: { no_second: true } } },
        {
          name: "weekdays",
          selector: {
            select: {
              mode: "list",
              multiple: true,
              translation_key: "weekdays",
              options: [
                ...WEEKDAYS_SHORT.slice(firstDay),
                ...WEEKDAYS_SHORT.slice(0, firstDay),
              ],
            },
          },
        },
      ] as const satisfies HaFormSchema[]
  );

  protected render() {
    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${this.condition}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        .schema=${this._schema(firstWeekdayIndex(this._locale))}
        .disabled=${this.disabled}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent) {
    ev.stopPropagation();
    const data = ev.detail.value as TimeCondition;
    fireEvent(this, "value-changed", { value: data });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-card-condition-time": HaCardConditionTime;
  }
}
