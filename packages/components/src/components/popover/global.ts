import { define } from "../../utils/registration/define";
import { HacPopover } from "./hac-popover";
import { TAG_NAME } from "./info";

// Registers <hac-popover> in the global registry, as used by Home Assistant
define(TAG_NAME, HacPopover);

export { HacPopover };
