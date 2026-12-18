import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import { getCollection } from "home-assistant-js-websocket";
import type { Store } from "home-assistant-js-websocket/dist/store";

export interface SystemState {
  home_assistant_restart_dismissed: boolean;
  home_assistant_restart_required: boolean;
  home_assistant_restart_sources: string[];
  host_reboot_dismissed: boolean;
  host_reboot_required: boolean;
}

const subscribeSystemStateUpdates = (
  conn: Connection,
  store: Store<SystemState>
) =>
  conn.subscribeMessage<SystemState>(
    (systemState) => store.setState(systemState, true),
    { type: "subscribe_system_state" }
  );

export const subscribeSystemState = (
  conn: Connection,
  onChange: (systemState: SystemState) => void
): UnsubscribeFunc =>
  getCollection<SystemState>(
    conn,
    "_systemState",
    undefined,
    subscribeSystemStateUpdates
  ).subscribe(onChange);
