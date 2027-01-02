import "../../info-button/global";
import { define } from "../../../utils/registration/define";
import { HacInputTime, TAG_NAME } from "./hac-input-time";

// Registers <hac-input-time> and the <hac-info-button> it renders in the
// global registry, as used by Home Assistant
define(TAG_NAME, HacInputTime);

export { HacInputTime };
export type {
  HacInputTimeHourFormat,
  HacInputTimeSeconds,
  HacInputTimeTranslations,
} from "./types";
