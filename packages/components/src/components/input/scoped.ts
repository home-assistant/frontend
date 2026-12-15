import { ScopedElementsMixin } from "../../scoped";
import type { ElementDefinition } from "../../utils/registration/definition";
import { hacInfoButton } from "../info-button/scoped";
import { HacInput, TAG_NAME } from "./hac-input";

export { HacInput };
export type { HacInputTranslations, HacInputType } from "./types";

// Renders the bundled <hac-info-button>, not one another copy registered globally
class ScopedHacInput extends ScopedElementsMixin(HacInput, [hacInfoButton]) {}

/**
 * The bundled <hac-input> for a scoped registry:
 * `ScopedElementsMixin(LitElement, [hacInput])` or
 * `createScopedElementRegistry([hacInput])`.
 */
export const hacInput: ElementDefinition<typeof HacInput> = {
  tagName: TAG_NAME,
  element: ScopedHacInput,
};
