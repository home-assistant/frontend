import "../../info-button/global";
import { define } from "../../../utils/registration/define";
import { HacInputColor, TAG_NAME } from "./hac-input-color";

// Registers <hac-input-color> and the <hac-info-button> it renders in the
// global registry, as used by Home Assistant
define(TAG_NAME, HacInputColor);

export { HacInputColor };
export type {
  HacInputColorAppearance,
  HacInputColorTranslations,
} from "./types";
