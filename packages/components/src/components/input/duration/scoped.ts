import { ScopedElementsMixin } from "../../../scoped";
import type { ElementDefinition } from "../../../utils/registration/definition";
import { hacInfoButton } from "../../info-button/scoped";
import { HacInputDuration, TAG_NAME } from "./hac-input-duration";

export { HacInputDuration };
export type {
  HacInputDurationDisplay,
  HacInputDurationFormat,
  HacInputDurationTranslations,
} from "./types";

// Renders the bundled <hac-info-button>, not one another copy registered globally
class ScopedHacInputDuration extends ScopedElementsMixin(HacInputDuration, [
  hacInfoButton,
]) {}

/**
 * The bundled <hac-input-duration> for a scoped registry:
 * `ScopedElementsMixin(LitElement, [hacInputDuration])` or
 * `createScopedElementRegistry([hacInputDuration])`.
 */
export const hacInputDuration: ElementDefinition<typeof HacInputDuration> = {
  tagName: TAG_NAME,
  element: ScopedHacInputDuration,
};
