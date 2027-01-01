import type { SupervisorAppEvent } from "../../../../data/supervisor/supervisor";

/**
 * Whether the app dashboard must reload the app after a Supervisor event,
 * so the Configuration tab does not keep the options and schema from
 * before an update.
 */
export const shouldReloadAppOnEvent = (
  appEvent: SupervisorAppEvent,
  slug: string | undefined
): boolean =>
  appEvent.type === "store" ||
  (appEvent.type === "job" && appEvent.done && appEvent.slug === slug);
