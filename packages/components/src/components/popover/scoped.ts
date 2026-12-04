import type { ElementDefinition } from "../../utils/registration/definition";
import { HacPopover } from "./hac-popover";
import { TAG_NAME } from "./info";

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
