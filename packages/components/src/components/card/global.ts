import { define } from "../../utils/registration/define";
import { HacCard, TAG_NAME } from "./hac-card";

// Registers <hac-card> in the global registry, as used by Home Assistant
define(TAG_NAME, HacCard);

export { HacCard };
