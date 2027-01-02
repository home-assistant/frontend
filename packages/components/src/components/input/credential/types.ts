import type { FormFieldTranslations } from "../../../utils/field/form-field-base";

export type HacInputCredentialType = "email" | "password" | "text";

export interface HacInputCredentialTranslations extends FormFieldTranslations {
  /** Name of the button that shows the password. */
  showPassword: string;
}
