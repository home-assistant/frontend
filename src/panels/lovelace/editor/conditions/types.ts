import type { LocalizeFunc } from "../../../../common/translations/localize";
import type { Condition } from "../../common/validate-condition";

export interface LovelaceConditionEditorConstructor {
  defaultConfig?: Condition;
  validateUIConfig?: (condition: Condition, localize: LocalizeFunc) => void;
}
