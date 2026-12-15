import {
  boolean,
  enums,
  literal,
  max,
  min,
  number,
  optional,
  type,
  union,
} from "superstruct";
import {
  navigationSizes,
  confirmationScaleRange,
  confirmationOpacityRange,
} from "../../../../data/lovelace/config/navigation-settings";

// Validate known options and preserve extension fields across unrelated edits.
const range = ([low, high]: readonly [number, number]) =>
  max(min(number(), low), high);
export const navigationStruct = optional(
  type({
    size: optional(enums([...navigationSizes, "default"] as const)),
    expand_on_tap: optional(boolean()),
    show_tab_confirmation: optional(union([boolean(), literal("all")])),
    confirmation_scale: optional(range(confirmationScaleRange)),
    confirmation_opacity: optional(range(confirmationOpacityRange)),
  })
);
