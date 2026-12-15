import "../info-button/global";
import { define } from "../../utils/registration/define";
import { HacInput, TAG_NAME } from "./hac-input";

// Registers <hac-input> and the <hac-info-button> it renders in the global
// registry, as used by Home Assistant
define(TAG_NAME, HacInput);

export { HacInput };
export type { HacInputTranslations, HacInputType } from "./types";
