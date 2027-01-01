import type { FieldTranslations } from "../../utils/field/field-base";

/** A constraint of the native textarea that the value can fail. */
export type HacTextareaValidityKey = "valueMissing" | "tooShort" | "tooLong";

export interface HacTextareaTranslations
  extends FieldTranslations, Partial<Record<HacTextareaValidityKey, string>> {}
