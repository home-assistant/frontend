import type { ContextType } from "@lit/context";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { useAmPm } from "../../common/datetime/use_am_pm";
import { fireEvent } from "../../common/dom/fire_event";
import { internationalizationContext } from "../../data/context";
import type { UiClockTimeFormatSelector } from "../../data/selector";
import type { FrontendLocaleData } from "../../data/translation";
import { TimeFormat } from "../../data/translation";
import "../ha-select";
import type { HaSelectOption, HaSelectSelectEvent } from "../ha-select";

type ClockTimeFormatOption = TimeFormat | "auto";

const CLOCK_TIME_FORMAT_OPTIONS: ClockTimeFormatOption[] = [
  "auto",
  ...Object.values(TimeFormat),
];

// 9:30 PM or 21:30, to show what each format looks like
const EXAMPLE_TIME = new Date(2000, 0, 1, 21, 30);

const formatExample = (locale: FrontendLocaleData, timeFormat?: TimeFormat) => {
  const formatLocale = timeFormat
    ? { ...locale, time_format: timeFormat }
    : locale;

  return new Intl.DateTimeFormat(
    formatLocale.time_format === TimeFormat.system
      ? undefined
      : locale.language,
    {
      hour: "numeric",
      minute: "2-digit",
      hourCycle: useAmPm(formatLocale) ? "h12" : "h23",
    }
  ).format(EXAMPLE_TIME);
};

@customElement("ha-selector-ui_clock_time_format")
export class HaSelectorUiClockTimeFormat extends LitElement {
  @property({ attribute: false }) public selector!: UiClockTimeFormatSelector;

  @property() public value?: TimeFormat;

  @property() public label?: string;

  @property() public helper?: string;

  @property({ type: Boolean }) public disabled = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  private _options = memoizeOne(
    (i18n: ContextType<typeof internationalizationContext>): HaSelectOption[] =>
      CLOCK_TIME_FORMAT_OPTIONS.map((value) => ({
        value,
        label:
          value === "auto"
            ? i18n.localize("ui.components.clock-time-format-picker.auto")
            : i18n.localize(
                `ui.components.clock-time-format-picker.formats.${value}`
              ),
        secondary: formatExample(
          i18n.locale,
          value === "auto" ? undefined : value
        ),
      }))
  );

  protected render() {
    return html`
      <ha-select
        .label=${this.label}
        .helper=${this.helper}
        .value=${this.value ?? "auto"}
        .options=${this._options(this._i18n)}
        .disabled=${this.disabled}
        @selected=${this._selected}
      ></ha-select>
    `;
  }

  private _selected(ev: HaSelectSelectEvent<ClockTimeFormatOption>): void {
    ev.stopPropagation();

    const value = ev.detail.value;

    fireEvent(this, "value-changed", {
      value: value === "auto" ? undefined : value,
    });
  }

  static styles = css`
    ha-select {
      display: block;
      width: 100%;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-selector-ui_clock_time_format": HaSelectorUiClockTimeFormat;
  }
}
