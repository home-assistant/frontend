import type { ElementDefinition } from "../../utils/registration/definition";
import { HacCard, TAG_NAME } from "./hac-card";

export { HacCard };

/**
 * The bundled <hac-card> for a scoped registry:
 * `ScopedElementsMixin(LitElement, [hacCard])` or
 * `createScopedElementRegistry([hacCard])`.
 */
export const hacCard: ElementDefinition<typeof HacCard> = {
  tagName: TAG_NAME,
  element: HacCard,
};
