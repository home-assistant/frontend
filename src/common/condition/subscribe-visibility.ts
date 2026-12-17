import type {
  ConditionContext,
  VisibilityCondition,
} from "../../panels/lovelace/common/validate-condition";
import { addEntityToCondition } from "../../panels/lovelace/common/validate-condition";
import type { HomeAssistant } from "../../types";
import type { ConditionEvaluation } from "../controllers/condition-evaluator-controller";
import { ConditionEvaluator } from "../controllers/condition-evaluator-controller";
import { dropInvalidConditions } from "./sanitize";

export interface VisibilitySubscription {
  /** Pass each new hass object so client-side conditions check again. */
  update(hass: HomeAssistant): void;
  /** Close the subscriptions. `onChange` is not called again. */
  unsubscribe(): void;
}

/**
 * Live visibility of a list of dashboard visibility conditions, for code
 * without a Lit host, such as custom cards and plugins. Conditions core
 * evaluates are subscribed to; the rest are checked locally. Reports
 * `unknown` until core replies.
 */
export const subscribeVisibility = (
  hass: HomeAssistant,
  conditions: VisibilityCondition[],
  onChange: (result: ConditionEvaluation, error?: string) => void,
  context: ConditionContext = {}
): VisibilitySubscription => {
  let active = true;

  const evaluator = new ConditionEvaluator({
    resubscribeDelay: 0,
    onResult: (result, error) => {
      if (active) {
        onChange(result, error);
      }
    },
  });

  const sanitized = dropInvalidConditions(conditions);
  const { entity_id: entityId } = context;

  // Core-evaluated conditions never see the context, so fold its entity in
  // first, as the dashboard mixin does.
  const validConditions = entityId
    ? sanitized.map((condition) => addEntityToCondition(condition, entityId))
    : sanitized;
  const getContext = () => context;

  evaluator.connect();
  evaluator.setInputs(hass, hass.connection, hass.localize);
  evaluator.observe(validConditions, getContext);

  return {
    update: (newHass) => {
      if (active) {
        evaluator.setInputs(newHass, newHass.connection, newHass.localize);
      }
    },
    unsubscribe: () => {
      active = false;
      evaluator.disconnect();
    },
  };
};
