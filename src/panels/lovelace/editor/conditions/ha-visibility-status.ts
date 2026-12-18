import { mdiAlertCircle, mdiEye, mdiEyeOff, mdiHelpCircle } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { ConditionEvaluation } from "../../../../common/controllers/condition-evaluator-controller";
import { ConditionEvaluatorController } from "../../../../common/controllers/condition-evaluator-controller";
import "../../../../components/ha-alert";
import "../../../../components/ha-svg-icon";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { HaRowItem } from "../../../../components/item/ha-row-item";
import type {
  ConditionContext,
  VisibilityCondition,
} from "../../common/validate-condition";
import {
  addEntityToCondition,
  validateConditionalConfig,
} from "../../common/validate-condition";
import type { ConditionsEntityContext } from "./context";
import { conditionsEntityContext } from "./context";

type VisibilityState = "visible" | "hidden" | "unknown" | "invalid";

const STATE_ICONS: Record<VisibilityState, string> = {
  visible: mdiEye,
  hidden: mdiEyeOff,
  unknown: mdiHelpCircle,
  invalid: mdiAlertCircle,
};

/**
 * @element ha-visibility-status
 *
 * @summary
 * Alert banner for the live visibility result of a condition set.
 *
 * @attr {"visible"|"hidden"|"unknown"|"invalid"} state - Computed visibility state
 */
@customElement("ha-visibility-status")
export class HaVisibilityStatus extends LitElement {
  @property({ attribute: false })
  public conditions: VisibilityCondition[] = [];

  @state()
  @consume({ context: conditionsEntityContext, subscribe: true })
  private _entityContext?: ConditionsEntityContext;

  @state() @consumeLocalize() private _localize?: LocalizeFunc;

  @property()
  public state: VisibilityState = "visible";

  private _conditionEvaluator = new ConditionEvaluatorController(this, {
    resubscribeDelay: 500,
    onResult: (result, error) => this._applyResult(result, error),
  });

  // Folded observation; `_override` pins empty / invalid without the controller.
  private __observedSource?: VisibilityCondition[];

  private __observedEntityId?: string;

  private __observed?: VisibilityCondition[];

  private __clientInvalid = false;

  private _override?: VisibilityState;

  protected willUpdate(changedProperties: PropertyValues<this>): void {
    super.willUpdate(changedProperties);
    if (
      changedProperties.has("conditions") ||
      (changedProperties as Map<string, unknown>).has("_entityContext")
    ) {
      this._evaluate();
    }
  }

  public render() {
    return html`
      <ha-alert
        .alertType=${
          this.state === "visible"
            ? "success"
            : this.state === "hidden"
              ? "warning"
              : this.state === "unknown"
                ? "info"
                : "error"
        }
      >
        <ha-svg-icon slot="icon" .path=${STATE_ICONS[this.state]}></ha-svg-icon>
        <div class="headline">
          ${this._localize?.(
            `ui.panel.lovelace.editor.condition-editor.visibility_status.${this.state}.headline`
          )}
        </div>
        <div class="supporting">
          ${this._localize?.(
            `ui.panel.lovelace.editor.condition-editor.visibility_status.${this.state}.supporting${(this.conditions?.length ?? 0) === 0 ? "_empty" : ""}`
          )}
        </div>
      </ha-alert>
    `;
  }

  private _context(): ConditionContext {
    return this._entityContext?.mode === "current"
      ? { entity_id: this._entityContext.entityId }
      : {};
  }

  private _evaluate() {
    const conditions = this.conditions ?? [];

    if (conditions.length === 0) {
      this._override = "visible";
      this._conditionEvaluator.observe(undefined);
      this.state = "visible";
      return;
    }

    const entityId =
      this._entityContext?.mode === "current"
        ? this._entityContext.entityId
        : undefined;

    if (
      conditions !== this.__observedSource ||
      entityId !== this.__observedEntityId
    ) {
      this.__observedSource = conditions;
      this.__observedEntityId = entityId;
      this.__clientInvalid = !validateConditionalConfig(conditions);
      this.__observed = entityId
        ? conditions.map((c) => addEntityToCondition(c, entityId))
        : conditions;
    }

    if (this.__clientInvalid) {
      this._override = "invalid";
      this._conditionEvaluator.observe(undefined);
      this.state = "invalid";
      return;
    }

    if (this._override !== undefined) {
      // Leaving a pinned branch; evaluator won't notify until a new result.
      this._override = undefined;
      this.state = "unknown";
    }
    this._conditionEvaluator.observe(this.__observed, () => this._context());
  }

  private _applyResult(result: ConditionEvaluation, error?: string) {
    // Empty / invalid branches pin the state; ignore the torn-down controller.
    if (this._override !== undefined) {
      return;
    }
    this.state = error
      ? "invalid"
      : result === "visible"
        ? "visible"
        : result === "hidden"
          ? "hidden"
          : "unknown";
  }

  static styles: CSSResultGroup = [
    HaRowItem.styles,
    css`
      ha-alert {
        display: block;
        --mdc-icon-size: 24px;
      }
      .headline {
        font-weight: var(--ha-font-weight-medium);
        margin-bottom: var(--ha-space-1);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-visibility-status": HaVisibilityStatus;
  }
}
