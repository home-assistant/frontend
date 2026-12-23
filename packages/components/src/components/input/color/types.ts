import type { FormFieldTranslations } from "../../../utils/field/form-field-base";
import type { HacInputColor } from "./hac-input-color";

/** `field` is the box with the hex value, `swatch` only the round color dot. */
export type HacInputColorAppearance = HacInputColor["appearance"];

export interface HacInputColorTranslations extends FormFieldTranslations {
  /** Name of the clear button. */
  clear: string;
  /** Name of the swatch next to the hex value, which opens the picker. */
  pickColor: string;
  /** Read for the swatch without a color, and shown in it without the hex value. */
  noColor: string;
  /** Error of a required field without a color. */
  valueMissing: string;
  /** Error of a typed value that isn't a color. */
  patternMismatch: string;
}
