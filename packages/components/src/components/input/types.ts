import type { FieldTranslations } from "../../utils/field/field-base";

export type HacInputType =
  | "date"
  | "datetime-local"
  | "email"
  | "number"
  | "password"
  | "search"
  | "tel"
  | "text"
  | "time"
  | "url";

export const VALIDITY_KEYS = [
  "valueMissing",
  "typeMismatch",
  "patternMismatch",
  "tooLong",
  "tooShort",
  "rangeUnderflow",
  "rangeOverflow",
  "stepMismatch",
  "badInput",
] as const;

/** A constraint of the native input that the value can fail. */
export type HacInputValidityKey = (typeof VALIDITY_KEYS)[number];

export interface HacInputTranslations
  extends FieldTranslations, Partial<Record<HacInputValidityKey, string>> {
  /** Name of the clear button. */
  clear: string;
  /** Name of the button that shows the password. */
  showPassword: string;
}
