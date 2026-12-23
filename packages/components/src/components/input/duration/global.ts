import "../../info-button/global";
import { define } from "../../../utils/registration/define";
import { HacInputDuration, TAG_NAME } from "./hac-input-duration";

// Registers <hac-input-duration> and the <hac-info-button> it renders in the
// global registry, as used by Home Assistant
define(TAG_NAME, HacInputDuration);

export { HacInputDuration };
export type {
  HacInputDurationDisplay,
  HacInputDurationFormat,
  HacInputDurationTranslations,
} from "./types";
