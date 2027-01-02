import { css, html, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { live } from "lit/directives/live.js";
import {
  SegmentedFieldBase,
  type SegmentPart,
} from "../../../utils/field/segmented-field-base";
import type {
  NumberSegment,
  SegmentValues,
} from "../../../utils/field/segments";
import { resolveLocale } from "../../../utils/field/locale";
import { hasTimePicker } from "./native-picker";
import {
  formatTime,
  getTimeFormat,
  parsePastedTime,
  parseTime,
  type TimeFormat,
  toHour12,
  toHour24,
} from "./time-format";
import type {
  HacInputTimeHourFormat,
  HacInputTimeSeconds,
  HacInputTimeTranslations,
} from "./types";

/** Tag name of the element. */
export const TAG_NAME = "hac-input-time";

/**
 * For a time of day, with a segment each for hours, minutes, optional seconds
 * and AM or PM. It takes part in forms like a native input, with its `name`,
 * `value` and validation.
 *
 * - `value` is always in 24 hours, like `14:30` or `14:30:15`, whatever the
 *   field shows. It has seconds with `seconds="always"`, or with
 *   `seconds="auto"` when they aren't 0.
 * - While only some segments are filled in, `value` is empty. Leaving the
 *   field like that shows the error `translations.badInput`. AM or PM is
 *   never picked for people, because the wrong one is easy to miss.
 * - `hour-format` picks 12 or 24 hours. By default, the language decides, as
 *   it does for the words for AM and PM and where they go.
 * - The language is `locale`, else the `lang` of the page. Set `locale` when
 *   the language can change while the field shows.
 * - Always set `label`, also with `hide-label`: it names the group of
 *   segments for screen readers.
 * - Errors show like in `hac-input`: once someone changed the time and left
 *   the field, or tried to submit the form.
 *
 * Typing moves on to the next segment by itself, `:` does too. The arrow keys
 * change a segment or move between them, and a whole time can be pasted into
 * any of them. AM and PM switch with a press, Space, Enter or the up and down
 * arrow keys, or with A and P from any segment.
 *
 * On phones and tablets, a tap opens the time picker of the device instead, except
 * while the field shows seconds, which not every picker has. The field still
 * shows the time in its own format, but the picker follows the settings of the
 * device. There, `change` fires whenever the picker reports a time.
 *
 * @element hac-input-time
 *
 * @summary
 * Field for a time of day, in 12 or 24 hours, with its label above the box,
 * help text behind an (i), and a hint or error below.
 *
 * @slot label - The label, when it needs more than text. Overrides `label`.
 * @slot description - Help text with links for the (i). Overrides `description`.
 * @slot hint - The hint, when it needs more than text. Overrides `hint`.
 * @slot start - Content before the time, like an icon.
 * @slot end - Content after the time, like a button.
 *
 * @csspart form-control - The whole field.
 * @csspart label-row - The row with the label, "Optional" and the (i).
 * @csspart form-control-label - The `label` element.
 * @csspart optional - The "Optional" marker.
 * @csspart description-button - The `hac-info-button` that opens the description.
 * @csspart input-wrapper - The box around the segments.
 * @csspart segments - The row of segments.
 * @csspart segment - A single segment, like the hours.
 * @csspart text - The whole value as one text, in a readonly field or with the
 *   picker of a phone or tablet.
 * @csspart clear-button - The clear button.
 * @csspart hint - The hint.
 * @csspart error - The error.
 *
 * @cssprop {<length>} [--hac-field-min-height=44px] - Minimum height of the box. The buttons in it are 8px smaller.
 * @cssprop {<length>} [--hac-field-border-radius=16px] - Corner radius of the box.
 * @cssprop {<color>} --hac-field-background - Background of the box.
 * @cssprop {<color>} --hac-field-border-color - Border of the box.
 * @cssprop {<color>} --hac-field-focus-color - Border of the box and highlight of the segment while focused.
 * @cssprop {<color>} --hac-field-error-color - Border of the box and text of an error.
 *
 * @cssstate user-invalid - The field shows an error.
 * @cssstate blank - Nothing is filled in.
 *
 * @fires input - `value` changed, also to empty when a segment is emptied.
 * @fires change - The value was committed: someone left the field, cleared it
 *   or pressed Enter after changing it.
 */
export class HacInputTime extends SegmentedFieldBase<HacInputTimeTranslations> {
  /**
   * When the seconds show: `auto` when a value set from outside has seconds
   * other than 0, `always` or `never`, which drops them from the value.
   */
  @property() public seconds: HacInputTimeSeconds = "auto";

  /** 12 or 24 hours. With `auto`, the language decides. */
  @property({ attribute: "hour-format" })
  public hourFormat: HacInputTimeHourFormat = "auto";

  /** Language tag, like `en-GB`. Defaults to the `lang` of the page. */
  @property() public locale?: string;

  // Changes together with the values of the segments, in willUpdate
  private _format: TimeFormat = getTimeFormat(undefined, "24");

  private _secondsShown = false;

  @state() private _usePicker = false;

  // Not in every test environment
  private _touchQuery = window.matchMedia?.("(pointer: coarse)");

  /** Always `time`, like the native input. */
  public readonly type = "time";

  public connectedCallback(): void {
    super.connectedCallback();
    this._updateTouch();
    this._touchQuery?.addEventListener("change", this._updateTouch);
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._touchQuery?.removeEventListener("change", this._updateTouch);
  }

  private _updateTouch = (): void => {
    this._usePicker = Boolean(this._touchQuery?.matches) && hasTimePicker();
  };

  protected defaultTranslations(): HacInputTimeTranslations {
    return {
      ...super.defaultTranslations(),
      hours: "Hours",
      minutes: "Minutes",
      seconds: "Seconds",
      dayPeriod: "AM/PM",
      valueMissing: "Enter a time.",
      badInput: "Enter a complete time.",
    };
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    const format = getTimeFormat(resolveLocale(this.locale), this.hourFormat);
    if (this.hasUpdated && format.hour12 !== this._format.hour12) {
      this._convertHours(format.hour12);
    }
    this._format = format;
    super.willUpdate(changedProps);
    if (this.hasUpdated && changedProps.has("seconds")) {
      this.refreshSegments();
    }
  }

  protected renderWhole(): TemplateResult | undefined {
    if (this.readonly || !this._usePicker || this._secondsShown) {
      return super.renderWhole();
    }
    // Over the text, because it would show the format of the device
    return html`<div part="text" class="text" aria-hidden="true">
        ${this.renderText()}
      </div>
      <input
        class="whole picker"
        type="time"
        .value=${live(this.value)}
        ?disabled=${this.isDisabled()}
        ?required=${this.required}
        aria-label=${ifDefined(this.accessibleLabel || undefined)}
        aria-labelledby=${ifDefined(
          this.accessibleLabel ? undefined : this.idFor("label")
        )}
        aria-invalid=${this.errorText() ? "true" : "false"}
        @input=${this._handlePickerInput}
        @change=${this.commit}
      />`;
  }

  private _handlePickerInput(ev: Event): void {
    ev.stopPropagation();
    this.replaceValues(
      this.segmentsFrom((ev.target as HTMLInputElement).value)
    );
  }

  protected parts(): SegmentPart[] {
    const { texts } = this;
    const { hour12, separator, dayPeriods, dayPeriodFirst } = this._format;
    const parts: SegmentPart[] = [
      {
        type: "number",
        key: "hours",
        label: texts.hours,
        // 13 to 19 are typed like in 24 hours, and become PM
        ...(hour12 ? { min: 1, max: 12, typeMax: 19 } : { min: 0, max: 23 }),
        pad: 2,
      },
      separator,
      {
        type: "number",
        key: "minutes",
        label: texts.minutes,
        min: 0,
        max: 59,
        pad: 2,
      },
    ];
    if (this._secondsShown) {
      parts.push(separator, {
        type: "number",
        key: "seconds",
        label: texts.seconds,
        min: 0,
        max: 59,
        pad: 2,
      });
    }
    if (hour12) {
      const [am, pm] = dayPeriods.map((text) =>
        text.charAt(0).toLocaleLowerCase()
      );
      const dayPeriod: SegmentPart = {
        type: "toggle",
        key: "dayPeriod",
        label: texts.dayPeriod,
        texts: dayPeriods,
        // The same first letter, like in Korean, can't tell them apart
        keys:
          am === pm
            ? [["a"], ["p"]]
            : [
                ["a", am],
                ["p", pm],
              ],
      };
      if (dayPeriodFirst) {
        parts.unshift(dayPeriod);
      } else {
        parts.push(dayPeriod);
      }
    }
    return parts;
  }

  protected normalizeValue(value: string): string {
    const time = parseTime(value);
    return time
      ? this._formatValue(time.hours, time.minutes, time.seconds)
      : "";
  }

  protected segmentsFrom(value: string): SegmentValues {
    const time = parseTime(value);
    if (!time) {
      return {};
    }
    return this._format.hour12 ? { ...time, ...toHour12(time.hours) } : time;
  }

  protected valueFrom({
    hours,
    minutes,
    seconds,
    dayPeriod,
  }: SegmentValues): string {
    const { hour12 } = this._format;
    if (
      hours === undefined ||
      minutes === undefined ||
      (seconds === undefined && this._secondsShown) ||
      (dayPeriod === undefined && hour12)
    ) {
      return "";
    }
    return this._formatValue(
      hour12 ? toHour24(hours, dayPeriod!) : hours,
      minutes,
      seconds ?? 0
    );
  }

  protected segmentsFromText(text: string): SegmentValues | undefined {
    return parsePastedTime(text, this._format);
  }

  protected valuesLoaded({ seconds }: SegmentValues): void {
    this._secondsShown =
      this.seconds === "always" ||
      (this.seconds !== "never" && Boolean(seconds));
  }

  protected valuesFromNumber(
    segment: NumberSegment,
    value: number,
    done: boolean
  ): SegmentValues {
    if (segment.key !== "hours" || !this._format.hour12) {
      return super.valuesFromNumber(segment, value, done);
    }
    if (value === 0 && !done) {
      // Can still become 05
      return { hours: undefined };
    }
    return value === 0 || value > 12 ? toHour12(value) : { hours: value };
  }

  // Also for a time that is only partly filled in
  private _convertHours(hour12: boolean): void {
    const { hours, dayPeriod } = this.values;
    if (hours === undefined) {
      return;
    }
    if (hour12) {
      this.values = { ...this.values, ...toHour12(hours) };
    } else if (dayPeriod !== undefined) {
      this.values = {
        ...this.values,
        hours: toHour24(hours, dayPeriod),
        dayPeriod: undefined,
      };
    } else {
      // Without AM or PM, it could be either hour
      this.values = { ...this.values, hours: undefined };
    }
    // The digits typed so far would show another hour than the value
    if (this.values.hours !== hours) {
      this.finishTyping("hours");
    }
  }

  private _formatValue(hours: number, minutes: number, seconds: number) {
    const withSeconds =
      this.seconds === "always" || (this.seconds !== "never" && seconds > 0);
    return formatTime(hours, minutes, withSeconds ? seconds : undefined);
  }

  static styles = [
    SegmentedFieldBase.styles,
    // A time reads from left to right in every language
    css`
      .segments {
        direction: ltr;
      }

      .picker {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        margin: 0;
        padding: 0;
        border: 0;
        opacity: 0;
        /* Keeps iOS from zooming in on focus */
        font-size: 16px;
        -webkit-appearance: none;
        appearance: none;
      }

      /* The device emulation of Chrome only opens it from the icon */
      .picker::-webkit-calendar-picker-indicator {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        margin: 0;
        padding: 0;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "hac-input-time": HacInputTime;
  }
}
