import { define } from "../../utils/registration/define";
import { HacSpinner, TAG_NAME } from "./hac-spinner";

// Registers <hac-spinner> in the global registry, as used by Home Assistant
define(TAG_NAME, HacSpinner);

export { HacSpinner };
