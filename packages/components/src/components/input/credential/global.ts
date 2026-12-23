import "../../info-button/global";
import { define } from "../../../utils/registration/define";
import { HacInputCredential, TAG_NAME } from "./hac-input-credential";

// Registers <hac-input-credential> and the <hac-info-button> it renders in the
// global registry, as used by Home Assistant
define(TAG_NAME, HacInputCredential);

export { HacInputCredential };
export type {
  HacInputCredentialTranslations,
  HacInputCredentialType,
} from "./types";
