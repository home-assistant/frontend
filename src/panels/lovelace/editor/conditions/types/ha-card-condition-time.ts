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
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { WEEKDAYS_SHORT } from "../../../../../common/datetime/weekday";
import type { TimeCondition } from "../../../common/validate-condition";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { HaFormSchema } from "../../../../../components/ha-form/types";
import "../../../../../components/ha-form/ha-form";
import { editorTranslations } from "../../editor-translations";

const timeConditionStruct = object({
  condition: literal("time"),
  after: optional(string()),
  before: optional(string()),
  weekdays: optional(array(enums(WEEKDAYS_SHORT))),
});

const SCHEMA = [
  { name: "after", selector: { time: { no_second: true } } },
  { name: "before", selector: { time: { no_second: true } } },
  {
    name: "weekdays",
    selector: {
      select: {
        mode: "list",
        multiple: true,
        translation_key: "weekdays",
        options: WEEKDAYS_SHORT,
      },
    },
  },
] as const satisfies HaFormSchema[];

@customElement("ha-card-condition-time")
export class HaCardConditionTime extends LitElement {
  @property({ attribute: false }) public condition!: TimeCondition;

  @property({ type: Boolean }) public disabled = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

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

  protected render() {
    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${this.condition}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        .schema=${SCHEMA}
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
