import type {
  SegmentDisplay,
  SegmentedFieldTranslations,
} from "../../../utils/field/segmented-field-base";

export type { HacInputTimeHourFormat } from "./time-format";

/** When the seconds show. */
export type HacInputTimeSeconds = SegmentDisplay;

export interface HacInputTimeTranslations extends SegmentedFieldTranslations {
  /** Name of the hours. */
  hours: string;
  /** Name of the minutes. */
  minutes: string;
  /** Name of the seconds. */
  seconds: string;
  /** Name of the segment for AM and PM. */
  dayPeriod: string;
  /** Error of a time that is only partly filled in. */
  badInput: string;
}
