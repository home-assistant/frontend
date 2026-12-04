import type { ElementDefinition } from "../../utils/registration/definition";
import { HacPopover, TAG_NAME } from "./hac-popover";

export { HacPopover };

/**
 * The bundled <hac-popover> for a scoped registry:
 * `ScopedElementsMixin(LitElement, [hacPopover])` or
 * `createScopedElementRegistry([hacPopover])`.
 */
export const hacPopover: ElementDefinition<typeof HacPopover> = {
  tagName: TAG_NAME,
  element: HacPopover,
};
