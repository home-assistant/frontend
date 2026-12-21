import type { HassEntityStates } from "home-assistant-js-websocket";
import type { ReactiveControllerHost } from "lit";
import { ContextSubscriptionController } from "../common/decorators/consume";
import { statesContext } from "../data/context";
import type { HomeAssistant } from "../types";

/**
 * Copies `hass` with `states` set, without reading the lazy `states` getter
 * of the source object.
 */
export const withHassStates = (
  hass: HomeAssistant,
  states: HassEntityStates
): HomeAssistant =>
  Object.defineProperties({} as HomeAssistant, {
    ...Object.getOwnPropertyDescriptors(hass),
    states: {
      value: states,
      enumerable: true,
      writable: true,
      configurable: true,
    },
  });

interface LegacyHassStatesOptions {
  getHass: () => HomeAssistant | undefined;
  onHass: (hass: HomeAssistant) => void;
}

/**
 * `hass` no longer changes when entity states change. Hosts of custom
 * elements, which still expect a new `hass` on every state change, use this
 * to hand them one while active.
 */
export class LegacyHassStatesController {
  private _active = false;

  private _subscription?: ContextSubscriptionController<HassEntityStates>;

  private _states?: HassEntityStates;

  constructor(
    private readonly _host: ReactiveControllerHost & HTMLElement,
    private readonly _options: LegacyHassStatesOptions
  ) {}

  public setActive(active: boolean): void {
    if (active === this._active) {
      return;
    }
    this._active = active;
    if (!active) {
      this._subscription?.dispose();
      this._subscription = undefined;
      this._states = undefined;
      return;
    }
    // The first value can arrive before the constructor returns, and its
    // `onHass` can deactivate this again.
    const subscription = new ContextSubscriptionController(
      this._host,
      statesContext,
      (states) => {
        if (!this._active || !states || states === this._states) {
          return;
        }
        this._states = states;
        const hass = this._options.getHass();
        if (!hass) {
          return;
        }
        try {
          this._options.onHass(withHassStates(hass, states));
        } catch (err) {
          // Report it without stopping the other consumers' updates.
          queueMicrotask(() => {
            throw err;
          });
        }
      }
    );
    if (this._active && !this._subscription) {
      this._subscription = subscription;
    } else {
      subscription.dispose();
    }
  }

  /**
   * While active, returns `hass` with a fixed `states`, so an element can tell
   * the next delivered `hass` apart from this one.
   */
  public apply(hass: HomeAssistant): HomeAssistant {
    if (!this._active) {
      return hass;
    }
    return withHassStates(
      hass,
      this._states && this._host.isConnected ? this._states : hass.states
    );
  }
}
