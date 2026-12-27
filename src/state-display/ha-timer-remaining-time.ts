import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { ReactiveElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { TimerRemainingTimeController } from "../common/controllers/timer-remaining-time-controller";
import { consume } from "../common/decorators/consume";
import { formattersContext } from "../data/context";
import { computeDisplayTimer } from "../data/timer";

@customElement("ha-timer-remaining-time")
class HaTimerRemainingTime extends ReactiveElement {
  @property({ attribute: false }) public stateObj!: HassEntityState;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: ContextType<typeof formattersContext>;

  private _remainingTime = new TimerRemainingTimeController(this);

  protected createRenderRoot() {
    return this;
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    if (changedProps.has("stateObj")) {
      this._remainingTime.setStateObj(this.stateObj);
    }
  }

  protected update(changedProps: PropertyValues<this>) {
    super.update(changedProps);

    if (!this._formatters) {
      return;
    }

    this.innerHTML =
      computeDisplayTimer(
        this._formatters.formatEntityState,
        this.stateObj,
        this._remainingTime.timeRemaining
      ) ?? "-";
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-timer-remaining-time": HaTimerRemainingTime;
  }
}
