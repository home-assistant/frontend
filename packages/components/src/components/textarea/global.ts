import "../info-button/global";
import { define } from "../../utils/registration/define";
import { HacTextarea, TAG_NAME } from "./hac-textarea";

// Registers <hac-textarea> and the <hac-info-button> it renders in the global
// registry, as used by Home Assistant
define(TAG_NAME, HacTextarea);

export { HacTextarea };
export type { HacTextareaTranslations } from "./types";
