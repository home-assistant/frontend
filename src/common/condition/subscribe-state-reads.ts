import type {
  ReactiveController,
  ReactiveControllerHost,
} from "@lit/reactive-element/reactive-controller";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import { entityStatesHubContext } from "../../data/context";
import type { EntityStatesHub } from "../../state/entity-states-hub";
import { ContextSubscriptionController } from "../decorators/consume";
import type { ConditionStateReads } from "./extract";

const isLocationEntity = (entityId: string) =>
  entityId.startsWith("person.") || entityId.startsWith("zone.");

/**
 * Call `onChange` when a state in `reads` changes. A `location` read also
 * follows every person and zone.
 */
export const subscribeConditionStateReads = (
  hub: EntityStatesHub,
  reads: ConditionStateReads,
  onChange: () => void
): UnsubscribeFunc => {
  if (!reads.location) {
    return hub.subscribeEntities(reads.entityIds, onChange);
  }
  const entityIds = new Set(reads.entityIds);
  return hub.subscribe((_states, change) => {
    if (change.replace) {
      onChange();
      return;
    }
    for (const entityId of change.changed.keys()) {
      if (entityIds.has(entityId) || isLocationEntity(entityId)) {
        onChange();
        return;
      }
    }
  });
};

/**
 * Consumes `entityStatesHubContext` and requests a host update when a state
 * in `getReads()` changes. Reads are compared by identity on each update.
 */
export class ConditionStateReadsController implements ReactiveController {
  public hub?: EntityStatesHub;

  private _connected = false;

  private _subscribedHub?: EntityStatesHub;

  private _subscribedReads?: ConditionStateReads;

  private _unsub?: UnsubscribeFunc;

  constructor(
    private readonly _host: ReactiveControllerHost & HTMLElement,
    private readonly _getReads: () => ConditionStateReads | undefined
  ) {
    new ContextSubscriptionController(
      _host,
      entityStatesHubContext,
      (hub) => {
        this.hub = hub;
        this._sync();
        _host.requestUpdate();
      },
      true
    );
    _host.addController(this);
  }

  public hostConnected(): void {
    this._connected = true;
    this._sync();
  }

  public hostUpdate(): void {
    this._sync();
  }

  public hostDisconnected(): void {
    this._connected = false;
    this._sync();
  }

  private _sync(): void {
    const hub = this._connected ? this.hub : undefined;
    const reads = hub && this._getReads();
    if (hub === this._subscribedHub && reads === this._subscribedReads) {
      return;
    }
    this._unsub?.();
    this._unsub = undefined;
    this._subscribedHub = hub;
    this._subscribedReads = reads;
    if (hub && reads) {
      this._unsub = subscribeConditionStateReads(hub, reads, () =>
        this._host.requestUpdate()
      );
    }
  }
}
