import type {
  EntityStatesListener,
  HassEntityState,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { ReactiveController, ReactiveControllerHost } from "lit";
import { entityStatesHubContext } from "../../data/context";
import {
  EMPTY_CHANGES,
  type EntityStatesHub,
} from "../../state/entity-states-hub";
import { ContextSubscriptionController } from "../decorators/consume";

/**
 * Calls `onChange` with every entity states change from the nearest
 * `EntityStatesHub`, and once on attach when the hub already has states.
 */
export class EntityStatesController implements ReactiveController {
  public states?: ReadonlyMap<string, HassEntityState>;

  private _unsub?: UnsubscribeFunc;

  constructor(
    host: ReactiveControllerHost & HTMLElement,
    private readonly _onChange: EntityStatesListener
  ) {
    new ContextSubscriptionController(
      host,
      entityStatesHubContext,
      (hub) => this._attach(hub),
      false
    );
    host.addController(this);
  }

  public hostDisconnected(): void {
    this._unsub?.();
    this._unsub = undefined;
  }

  private _attach(hub: EntityStatesHub): void {
    this._unsub?.();
    this.states = hub.states;
    this._unsub = hub.subscribe((states, change) => {
      this.states = states;
      this._onChange(states, change);
    });
    if (hub.ready) {
      this._onChange(hub.states, { replace: true, changed: EMPTY_CHANGES });
    }
  }
}
