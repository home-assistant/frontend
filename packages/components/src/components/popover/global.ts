import { define } from "../../utils/registration/define";
import { HacPopover, TAG_NAME } from "./hac-popover";

// Registers <hac-popover> in the global registry, as used by Home Assistant
define(TAG_NAME, HacPopover);

export { HacPopover };
