import "../popover/global";
import { define } from "../../utils/registration/define";
import { HacInfoButton, TAG_NAME } from "./hac-info-button";

// Registers <hac-info-button> and the <hac-popover> it renders in the global
// registry, as used by Home Assistant
define(TAG_NAME, HacInfoButton);

export { HacInfoButton };
