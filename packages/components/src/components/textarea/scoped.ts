import { ScopedElementsMixin } from "../../scoped";
import type { ElementDefinition } from "../../utils/registration/definition";
import { hacInfoButton } from "../info-button/scoped";
import { HacTextarea, TAG_NAME } from "./hac-textarea";

export { HacTextarea };
export type { HacTextareaTranslations } from "./types";

// Renders the bundled <hac-info-button>, not one another copy registered globally
class ScopedHacTextarea extends ScopedElementsMixin(HacTextarea, [
  hacInfoButton,
]) {}

/**
 * The bundled <hac-textarea> for a scoped registry:
 * `ScopedElementsMixin(LitElement, [hacTextarea])` or
 * `createScopedElementRegistry([hacTextarea])`.
 */
export const hacTextarea: ElementDefinition<typeof HacTextarea> = {
  tagName: TAG_NAME,
  element: ScopedHacTextarea,
};
