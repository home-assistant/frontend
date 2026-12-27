import type { TextFieldTranslations } from "../../../utils/field/text-field-base";

export type HacInputCredentialType = "email" | "password" | "text";

export interface HacInputCredentialTranslations extends TextFieldTranslations {
  /** Name of the button that shows the password. */
  showPassword: string;
}
