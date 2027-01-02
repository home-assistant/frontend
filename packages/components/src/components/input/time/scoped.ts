import { ScopedElementsMixin } from "../../../scoped";
import type { ElementDefinition } from "../../../utils/registration/definition";
import { hacInfoButton } from "../../info-button/scoped";
import { HacInputTime, TAG_NAME } from "./hac-input-time";

export { HacInputTime };
export type {
  HacInputTimeHourFormat,
  HacInputTimeSeconds,
  HacInputTimeTranslations,
} from "./types";

// Renders the bundled <hac-info-button>, not one another copy registered globally
class ScopedHacInputTime extends ScopedElementsMixin(HacInputTime, [
  hacInfoButton,
]) {}

/**
 * The bundled <hac-input-time> for a scoped registry:
 * `ScopedElementsMixin(LitElement, [hacInputTime])` or
 * `createScopedElementRegistry([hacInputTime])`.
 */
export const hacInputTime: ElementDefinition<typeof HacInputTime> = {
  tagName: TAG_NAME,
  element: ScopedHacInputTime,
};
