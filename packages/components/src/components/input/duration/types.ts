import type {
  SegmentDisplay,
  SegmentedFieldTranslations,
} from "../../../utils/field/segmented-field-base";

/** When a part of the duration shows. */
export type HacInputDurationDisplay = SegmentDisplay;

export type HacInputDurationFormat = "units" | "colons";

export interface HacInputDurationTranslations extends SegmentedFieldTranslations {
  /** Name of the days. */
  days: string;
  /** Name of the hours. */
  hours: string;
  /** Name of the minutes. */
  minutes: string;
  /** Name of the seconds. */
  seconds: string;
  /** Name of the milliseconds. */
  milliseconds: string;
  /** Name of the segment for plus and minus. */
  sign: string;
  /** What screen readers say for plus. */
  plus: string;
  /** What screen readers say for minus. */
  minus: string;
}
