import type { FormFieldTranslations } from "../../utils/field/form-field-base";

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

export interface HacInputTranslations extends FormFieldTranslations {
  /** Name of the clear button. */
  clear: string;
  /** Name of the button that shows the password. */
  showPassword: string;
}
