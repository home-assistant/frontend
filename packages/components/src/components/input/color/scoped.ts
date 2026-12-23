import { ScopedElementsMixin } from "../../../scoped";
import type { ElementDefinition } from "../../../utils/registration/definition";
import { hacInfoButton } from "../../info-button/scoped";
import { HacInputColor, TAG_NAME } from "./hac-input-color";

export { HacInputColor };
export type {
  HacInputColorAppearance,
  HacInputColorTranslations,
} from "./types";

// Renders the bundled <hac-info-button>, not one another copy registered globally
class ScopedHacInputColor extends ScopedElementsMixin(HacInputColor, [
  hacInfoButton,
]) {}

/**
 * The bundled <hac-input-color> for a scoped registry:
 * `ScopedElementsMixin(LitElement, [hacInputColor])` or
 * `createScopedElementRegistry([hacInputColor])`.
 */
export const hacInputColor: ElementDefinition<typeof HacInputColor> = {
  tagName: TAG_NAME,
  element: ScopedHacInputColor,
};
