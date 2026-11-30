import type { ReactiveControllerHost } from "@lit/reactive-element/reactive-controller";
import type {
  ConditionContext,
  VisibilityCondition,
} from "../../panels/lovelace/common/validate-condition";
import { addEntityToCondition } from "../../panels/lovelace/common/validate-condition";
import type { HomeAssistant } from "../../types";
import type { ConditionEvaluation } from "../controllers/condition-evaluator-controller";
import { ConditionEvaluatorController } from "../controllers/condition-evaluator-controller";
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
  // The controller only needs a host to register with and to re-render.
  const host: ReactiveControllerHost = {
    addController: () => undefined,
    removeController: () => undefined,
    requestUpdate: () => undefined,
    updateComplete: Promise.resolve(true),
  };

  let active = true;

  const controller = new ConditionEvaluatorController(host, {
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

  controller.hostConnected();
  controller.observe(validConditions, hass, getContext);

  return {
    update: (newHass) => {
      if (active) {
        controller.observe(validConditions, newHass, getContext);
      }
    },
    unsubscribe: () => {
      active = false;
      controller.hostDisconnected();
    },
  };
};
