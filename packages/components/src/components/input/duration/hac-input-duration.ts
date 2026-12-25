import { css, type PropertyValues } from "lit";
import { property } from "lit/decorators.js";
import {
  SegmentedFieldBase,
  type SegmentPart,
} from "../../../utils/field/segmented-field-base";
import type {
  NumberSegment,
  SegmentValues,
} from "../../../utils/field/segments";
import { resolveLocale } from "../../../utils/field/locale";
import {
  type DurationUnit,
  type DurationValues,
  formatDuration,
  getUnitLabel,
  joinDuration,
  parseDuration,
  splitDuration,
  UNITS,
} from "./duration";
import type {
  HacInputDurationDisplay,
  HacInputDurationFormat,
  HacInputDurationTranslations,
} from "./types";

/** Tag name of the element. */
export const TAG_NAME = "hac-input-duration";

const DAY = 86400000;

/**
 * For a length of time, with a segment for each unit. It takes part in forms
 * like a native input, with its `name`, `value` and validation. For a time of
 * day, use `hac-input-time`.
 *
 * - `value` is `[-]HH:MM[:SS[.mmm]]`, like `01:30:00`. Days count as hours:
 *   a day and two hours are `26:00:00`. A single number is read as seconds.
 * - `days`, `seconds`, `milliseconds` and `sign` say when a part shows:
 *   `always`, `never`, or with `auto` when a value set from outside needs it.
 *   Without days, the hours go on past 24. Seconds, milliseconds and a minus
 *   are dropped from the value with `never`. Without seconds, there are no
 *   milliseconds either.
 * - More than fits in a unit is fine, like 90 minutes. It carries over to the
 *   larger units once someone leaves the field.
 * - Empty segments count as 0 as soon as one is filled in.
 * - `format="units"` shows the units in the language of `locale`, else the
 *   `lang` of the page. Set `locale` when the language can change while the
 *   field shows. `format="colons"` leaves the units out, so make clear in the
 *   label or hint what the numbers are.
 * - Always set `label`, also with `hide-label`: it names the group of
 *   segments for screen readers.
 *
 * Typing moves on to the next segment by itself after two digits, except in
 * the largest unit, which has no limit; `:` moves on too. The arrow keys
 * change a segment or move between them, and a whole duration can be pasted
 * into any of them. Plus and minus switch with a press, Space, Enter or the
 * up and down arrow keys, or with + and - from any segment.
 *
 * @element hac-input-duration
 *
 * @summary
 * Field for a length of time in hours and minutes, with optional days,
 * seconds, milliseconds and sign. Its label is above the box, help text behind
 * an (i), and a hint or error below.
 *
 * @slot label - The label, when it needs more than text. Overrides `label`.
 * @slot description - Help text with links for the (i). Overrides `description`.
 * @slot hint - The hint, when it needs more than text. Overrides `hint`.
 * @slot start - Content before the duration, like an icon.
 * @slot end - Content after the duration, like a button.
 *
 * @csspart form-control - The whole field.
 * @csspart label-row - The row with the label, "Optional" and the (i).
 * @csspart form-control-label - The `label` element.
 * @csspart optional - The "Optional" marker.
 * @csspart description-button - The `hac-info-button` that opens the description.
 * @csspart input-wrapper - The box around the segments.
 * @csspart segments - The row of segments.
 * @csspart segment - A single segment, like the hours.
 * @csspart text - The whole value as one text, in a readonly field.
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
 * @fires input - `value` changed.
 * @fires change - The value was committed: someone left the field, cleared it
 *   or pressed Enter after changing it.
 */
export class HacInputDuration extends SegmentedFieldBase<HacInputDurationTranslations> {
  /** `units` like `1h 30m 0s`, or `colons` like `01:30:00`. */
  @property({ reflect: true, useDefault: true })
  public format: HacInputDurationFormat = "units";

  /** When the days show. With `auto`, from 24 hours on. */
  @property() public days: HacInputDurationDisplay = "never";

  /** When the seconds show. With `auto`, when they aren't 0. */
  @property() public seconds: HacInputDurationDisplay = "always";

  /** When the milliseconds show. With `auto`, when they aren't 0. */
  @property() public milliseconds: HacInputDurationDisplay = "auto";

  /** When plus and minus show. With `auto`, when the value is negative. */
  @property() public sign: HacInputDurationDisplay = "auto";

  /** Language tag, like `en-GB`. Defaults to the `lang` of the page. */
  @property() public locale?: string;

  private _units: DurationUnit[] = ["hours", "minutes"];

  private _signShown = false;

  protected defaultTranslations(): HacInputDurationTranslations {
    return {
      ...super.defaultTranslations(),
      days: "Days",
      hours: "Hours",
      minutes: "Minutes",
      seconds: "Seconds",
      milliseconds: "Milliseconds",
      sign: "Sign",
      plus: "Plus",
      minus: "Minus",
      valueMissing: "Enter a duration.",
    };
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    if (
      this.hasUpdated &&
      (changedProps.has("days") ||
        changedProps.has("seconds") ||
        changedProps.has("milliseconds") ||
        changedProps.has("sign"))
    ) {
      this.refreshSegments();
    }
  }

  protected parts(): SegmentPart[] {
    const { texts } = this;
    const colons = this.format === "colons";
    const locale = resolveLocale(this.locale);
    const parts: SegmentPart[] = [];
    if (this._signShown) {
      parts.push({
        type: "toggle",
        key: "sign",
        label: texts.sign,
        texts: ["+", "−"],
        names: [texts.plus, texts.minus],
        keys: [["+"], ["-", "−"]],
        default: 0,
      });
    }
    this._units.forEach((unit, index) => {
      const milliseconds = unit === "milliseconds";
      const segment: NumberSegment = {
        type: "number",
        key: unit,
        label: texts[unit],
        min: 0,
        // The largest unit has no limit. The others take more than fits, like
        // 90 minutes, which carries over later.
        ...(index === 0
          ? {}
          : milliseconds
            ? { max: 999 }
            : { max: 99, end: unit === "hours" ? 23 : 59 }),
        pad: colons ? (milliseconds ? 3 : 2) : 1,
        unit: colons
          ? undefined
          : getUnitLabel(locale, unit, this.values[unit] ?? 0),
      };
      if (colons && index > 0) {
        parts.push(milliseconds ? "." : ":");
      }
      parts.push(segment);
    });
    return parts;
  }

  protected normalizeValue(value: string): string {
    const total = parseDuration(value);
    return total === undefined ? "" : this._format(total);
  }

  protected segmentsFrom(value: string): SegmentValues {
    const total = parseDuration(value);
    this._showUnits(total ?? 0);
    if (total === undefined) {
      return {};
    }
    return { ...splitDuration(total, this._units), sign: total < 0 ? 1 : 0 };
  }

  protected valueFrom(values: SegmentValues): string {
    if (this._units.every((unit) => values[unit] === undefined)) {
      return "";
    }
    const total = joinDuration(values as DurationValues);
    return this._format(values.sign ? -total : total);
  }

  protected segmentsFromText(text: string): SegmentValues | undefined {
    const total = text.includes(":") ? parseDuration(text) : undefined;
    if (total === undefined) {
      return undefined;
    }
    // Also empties units that don't show anymore
    const values: SegmentValues = {};
    for (const [unit] of UNITS) {
      values[unit] = undefined;
    }
    return { ...values, ...this.segmentsFrom(this._format(total)) };
  }

  // Up from 59 minutes goes on with the next hour, down stops at 0
  protected valuesFromStep(
    segment: NumberSegment,
    direction: 1 | -1
  ): SegmentValues {
    const [, length] = UNITS.find(([unit]) => unit === segment.key)!;
    const total = joinDuration(this.values as DurationValues);
    const next = total + direction * length;
    return splitDuration(next < 0 ? total : next, this._units);
  }

  // The sign alone isn't a duration
  protected isBlank(): boolean {
    return this._units.every((unit) => this.values[unit] === undefined);
  }

  // Empty segments count as 0
  protected isIncomplete(): boolean {
    return false;
  }

  protected settle(): void {
    if (this.isBlank()) {
      this.values = {};
      return;
    }
    const total = joinDuration(this.values as DurationValues);
    this.values = {
      ...splitDuration(total, this._units),
      sign: total ? this.values.sign : 0,
    };
  }

  /** Decides which segments a duration needs. They stay until the next one. */
  private _showUnits(total: number): void {
    const length = Math.abs(total);
    const shown = (display: HacInputDurationDisplay, needed: boolean) =>
      display === "always" || (display !== "never" && needed);
    const milliseconds =
      this.seconds !== "never" && shown(this.milliseconds, length % 1000 > 0);
    const seconds = milliseconds || shown(this.seconds, length % 60000 >= 1000);
    const days = shown(this.days, length >= DAY);
    this._units = [
      ...(days ? (["days"] as const) : []),
      "hours",
      "minutes",
      ...(seconds ? (["seconds"] as const) : []),
      ...(milliseconds ? (["milliseconds"] as const) : []),
    ];
    this._signShown = shown(this.sign, total < 0);
  }

  /** Writes the value without what `never` drops. */
  private _format(total: number): string {
    const { seconds, milliseconds } = this;
    const smallest =
      seconds === "never" ? 60000 : milliseconds === "never" ? 1000 : 1;
    const length = Math.abs(total) - (Math.abs(total) % smallest);
    return formatDuration(
      total < 0 && this.sign !== "never" ? -length : length,
      {
        seconds: seconds === "always" || length % 60000 > 0,
        milliseconds:
          (milliseconds === "always" && seconds !== "never") ||
          length % 1000 > 0,
      }
    );
  }

  static styles = [
    SegmentedFieldBase.styles,
    css`
      /* Like a time, in every language */
      :host([format="colons"]) .segments {
        direction: ltr;
      }

      /* Several units with long names don't fit next to each other on phones */
      :host(:not([format="colons"])) .segments {
        flex-wrap: wrap;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "hac-input-duration": HacInputDuration;
  }
}
