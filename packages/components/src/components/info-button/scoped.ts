import { ScopedElementsMixin } from "../../scoped";
import type { ElementDefinition } from "../../utils/registration/definition";
import { hacPopover } from "../popover/scoped";
import { HacInfoButton, TAG_NAME } from "./hac-info-button";

export { HacInfoButton };

// Renders the bundled <hac-popover>, not one another copy registered globally
class ScopedHacInfoButton extends ScopedElementsMixin(HacInfoButton, [
  hacPopover,
]) {}

/**
 * The bundled <hac-info-button> for a scoped registry:
 * `ScopedElementsMixin(LitElement, [hacInfoButton])` or
 * `createScopedElementRegistry([hacInfoButton])`.
 */
export const hacInfoButton: ElementDefinition<typeof HacInfoButton> = {
  tagName: TAG_NAME,
  element: ScopedHacInfoButton,
};
