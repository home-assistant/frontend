import type { ElementDefinition } from "../../../utils/registration/definition";
import { hacInfoButton } from "../../info-button/scoped";
import { HacInputCredential, TAG_NAME } from "./hac-input-credential";

export { HacInputCredential };
export type {
  HacInputCredentialTranslations,
  HacInputCredentialType,
} from "./types";

/**
 * The bundled <hac-input-credential> for a scoped registry:
 * `ScopedElementsMixin(LitElement, [hacInputCredential])` or
 * `createScopedElementRegistry([hacInputCredential])`. It renders into its
 * light DOM, so its <hac-info-button> is registered in the same registry.
 */
export const hacInputCredential: ElementDefinition<typeof HacInputCredential> =
  {
    tagName: TAG_NAME,
    element: HacInputCredential,
    dependencies: [hacInfoButton],
  };
