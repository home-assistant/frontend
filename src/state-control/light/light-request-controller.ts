import type { ReactiveController, ReactiveControllerHost } from "lit";
import { fireEvent } from "../../common/dom/fire_event";
import type {
  LightControl,
  LightControlValue,
  LightEntity,
} from "../../data/light";
import { lightControlValue, lightValueReached } from "../../data/light";

// Lights don't report that they are changing, and may settle on another value
// than the requested one, so a request can't wait forever.
const REQUEST_TIMEOUT = 5000;

// Some lights report the requested value right away, then the values they pass
// while they are changing. The request is kept a bit longer to cover those.
const SETTLE_TIMEOUT = 2000;

/**
 * Tracks the value that is being picked with a light control, and the value
 * that was requested from the light until the light settled on it. Controls stay
 * on the requested value, so they don't jump while the light is changing.
 */
export class LightRequestController implements ReactiveController {
  private _drag?: LightControlValue;

  private _request?: LightControlValue;

  private _timeout?: number;

  private _settling = false;

  constructor(
    private readonly _host: ReactiveControllerHost & HTMLElement,
    private readonly _control: LightControl
  ) {
    _host.addController(this);
  }

  public get drag(): LightControlValue | undefined {
    return this._drag;
  }

  public get request(): LightControlValue | undefined {
    return this._request;
  }

  public hostDisconnected(): void {
    this.clear();
  }

  public setDrag(drag: LightControlValue | undefined): void {
    // Picking a new value replaces what was requested before
    this._set(drag, drag ? undefined : this._request);
  }

  public clear(): void {
    this._set(undefined, undefined);
  }

  public send(
    value: LightControlValue,
    stateObj: LightEntity,
    call: () => Promise<unknown>
  ): void {
    this._set(undefined, value);
    this._endRequestAfter(REQUEST_TIMEOUT);
    this._checkReached(stateObj);
    // callService already notifies the user when the call fails
    call().catch(() => this._endRequest(value));
  }

  public stateChanged(stateObj: LightEntity, oldStateObj?: LightEntity): void {
    if (oldStateObj?.entity_id !== stateObj.entity_id) {
      this.clear();
      return;
    }
    if (!this._request) {
      return;
    }
    if (oldStateObj.state === "on" && stateObj.state !== "on") {
      this._endRequest(this._request);
      return;
    }
    this._checkReached(stateObj);
  }

  private _checkReached(stateObj: LightEntity) {
    const current = lightControlValue(stateObj, this._control);
    if (
      !this._settling &&
      current &&
      lightValueReached(current, this._request!)
    ) {
      this._settling = true;
      this._endRequestAfter(SETTLE_TIMEOUT);
    }
  }

  private _endRequestAfter(delay: number) {
    const request = this._request;
    clearTimeout(this._timeout);
    this._timeout = window.setTimeout(() => this._endRequest(request), delay);
  }

  // A newer request is left alone
  private _endRequest(request: LightControlValue | undefined) {
    if (request && this._request === request) {
      this._set(this._drag, undefined);
    }
  }

  private _set(
    drag: LightControlValue | undefined,
    request: LightControlValue | undefined
  ) {
    if (this._request !== request) {
      clearTimeout(this._timeout);
      this._timeout = undefined;
      this._settling = false;
    }
    const changed = this._drag !== drag || this._request !== request;
    this._drag = drag;
    this._request = request;
    // Also without a change, as the control has to leave the picked value
    this._host.requestUpdate();
    if (changed) {
      fireEvent(this._host, "light-control-changed", { drag, request });
    }
  }
}
