import type { ReactiveController, ReactiveControllerHost } from "lit";
import { fireEvent } from "../../common/dom/fire_event";
import { throttle } from "../../common/util/throttle";
import type {
  LightControl,
  LightControlValue,
  LightEntity,
  LightRequestStatus,
} from "../../data/light";
import { lightControlValue, lightValueReached } from "../../data/light";

// How often a light is updated while a value is being picked
const LIVE_INTERVAL = 500;

// Most lights respond well within this time, so there is no need to tell that
// they are not there yet.
const LATE_TIMEOUT = 1000;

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

  private _status?: LightRequestStatus;

  private _sendLive = throttle((call: () => Promise<unknown>) => {
    // callService already notifies the user when the call fails
    call().catch(() => undefined);
  }, LIVE_INTERVAL);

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

  /** With a call, the light follows the value while it is being picked. */
  public setDrag(
    drag: LightControlValue | undefined,
    call?: () => Promise<unknown>
  ): void {
    // Picking a new value replaces what was requested before
    if (drag) {
      this._set(drag);
      if (call) {
        this._sendLive(call);
      }
    } else {
      this._sendLive.cancel();
      this._set(undefined, this._request, this._status);
    }
  }

  public clear(): void {
    this._sendLive.cancel();
    this._set();
  }

  public send(
    value: LightControlValue,
    stateObj: LightEntity,
    call: () => Promise<unknown>
  ): void {
    // A pending live call would otherwise send an older value after this one
    this._sendLive.cancel();
    this._set(undefined, value, "sent");
    this._schedule(() => {
      this._set(this._drag, value, "late");
      this._schedule(
        () => this._endRequest(value),
        REQUEST_TIMEOUT - LATE_TIMEOUT
      );
    }, LATE_TIMEOUT);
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
      this._status !== "settling" &&
      current &&
      lightValueReached(current, this._request!)
    ) {
      this._set(this._drag, this._request, "settling");
      this._schedule(() => this._endRequest(this._request), SETTLE_TIMEOUT);
    }
  }

  private _schedule(callback: () => void, delay: number) {
    clearTimeout(this._timeout);
    this._timeout = window.setTimeout(callback, delay);
  }

  // A newer request is left alone
  private _endRequest(request: LightControlValue | undefined) {
    if (request && this._request === request) {
      this._set(this._drag);
    }
  }

  private _set(
    drag?: LightControlValue,
    request?: LightControlValue,
    status?: LightRequestStatus
  ) {
    if (this._request !== request) {
      clearTimeout(this._timeout);
      this._timeout = undefined;
    }
    const changed =
      this._drag !== drag ||
      this._request !== request ||
      this._status !== status;
    this._drag = drag;
    this._request = request;
    this._status = status;
    // Also without a change, as the control has to leave the picked value
    this._host.requestUpdate();
    if (changed) {
      fireEvent(this._host, "light-control-changed", { drag, request, status });
    }
  }
}
