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

const appRouteParts = (
  path: string | undefined
): { slug: string | undefined; tab: string } => {
  const [, slug, tab = "info"] = path?.split("/") ?? [];
  return { slug, tab };
};

/**
 * A background refresh must not replace the app while the Configuration
 * tab is open: the config, network and audio editors reset their drafts
 * whenever they receive a new app object, which would silently discard
 * unsaved edits. The refresh is deferred instead and the app is fetched
 * again on leaving the tab, so settings saved in the meantime (audio
 * settings emit no hass-api-called) are not overwritten by a stale
 * snapshot taken before the save.
 */
export const shouldDeferAppReload = (path: string | undefined): boolean =>
  appRouteParts(path).tab === "config";

/**
 * A background load that supersedes a pending foreground reload must not
 * defer instead of applying: the foreground reload (for example after
 * Reset) was meant to update the form, and its response is discarded as
 * superseded, so deferring the background response too would leave the
 * form showing the pre-reset options.
 */
export const shouldDeferBackgroundAppReload = (
  path: string | undefined,
  slug: string,
  pendingForegroundSlug: string | undefined
): boolean => shouldDeferAppReload(path) && pendingForegroundSlug !== slug;

/**
 * A failed background refresh may only be suppressed while the app it
 * requested is the one on screen. When navigating from app A to B, a
 * background load for B can supersede the foreground request; suppressing
 * its failure because A exists would keep showing A under B's URL.
 */
export const shouldSuppressBackgroundAppError = (
  shownSlug: string | undefined,
  requestedSlug: string
): boolean => shownSlug === requestedSlug;

/**
 * What a failed background load must do. If it superseded a pending
 * foreground reload for the same app (for example after Reset, or the
 * foreground load from navigating A -> B), it retries in the foreground
 * so the form does not keep stale options and app A is not left under
 * B's URL. Otherwise the failure is suppressed only while the requested
 * app is the one on screen; anything else surfaces as an error.
 */
export const backgroundAppLoadFailureAction = (
  pendingForegroundSlug: string | undefined,
  shownSlug: string | undefined,
  requestedSlug: string
): "retry-foreground" | "suppress" | "error" => {
  if (pendingForegroundSlug === requestedSlug) {
    return "retry-foreground";
  }
  return shouldSuppressBackgroundAppError(shownSlug, requestedSlug)
    ? "suppress"
    : "error";
};

/**
 * A slug change after the initial load always loads, including to a
 * route without a slug: skipping the empty slug would keep showing the
 * previous app (or the loading screen) under /config/app instead of the
 * missing-app error.
 */
export const shouldLoadAppOnSlugChange = (
  oldPath: string | undefined,
  newPath: string | undefined,
  loading: boolean
): boolean =>
  !loading && appRouteParts(oldPath).slug !== appRouteParts(newPath).slug;

export const shouldApplyDeferredAppReload = (
  oldPath: string | undefined,
  newPath: string | undefined
): boolean => {
  const oldRoute = appRouteParts(oldPath);
  const newRoute = appRouteParts(newPath);
  return (
    oldRoute.tab === "config" &&
    newRoute.tab !== "config" &&
    oldRoute.slug !== undefined &&
    oldRoute.slug === newRoute.slug
  );
};

/**
 * A deferred refresh whose fetch failed transiently keeps its deferred
 * flag instead of being dropped, otherwise the Configuration tab would
 * keep the stale options and schema on the next visit. Entering
 * Configuration again retries the fetch and applies it, but only while
 * the editors stay blocked (see isDeferredRetryBlockingRoute): applying
 * the response after the user started editing would discard the edits
 * made while the retry was still pending.
 */
export const shouldRetryDeferredAppReload = (
  oldPath: string | undefined,
  newPath: string | undefined
): boolean => {
  const oldRoute = appRouteParts(oldPath);
  const newRoute = appRouteParts(newPath);
  return (
    oldRoute.tab !== "config" &&
    newRoute.tab === "config" &&
    oldRoute.slug !== undefined &&
    oldRoute.slug === newRoute.slug
  );
};

/**
 * While a deferred-refresh retry is pending, the Configuration editors
 * must not mount: the retry applies its response as soon as it arrives,
 * so edits started in the meantime would be silently discarded when the
 * editors receive the new app object. The loading screen shows instead
 * until the retry settles. Other tabs are not blocked, they hold no
 * unsaved drafts.
 */
export const isDeferredRetryBlockingRoute = (
  retryPending: boolean,
  path: string | undefined
): boolean => retryPending && appRouteParts(path).tab === "config";

/**
 * A newer load superseding a pending deferred retry inherits its
 * blocking and forced-apply intent for the same app. Without the
 * transfer the superseded retry would unblock the editors when it
 * settles, edits could start against the stale schema, and the newest
 * load would then either defer behind those edits or discard them when
 * it applies. A load for another app never inherits: the pending retry
 * belongs to the previous app and must not block the new one.
 */
export const shouldInheritDeferredRetry = (
  retryPending: boolean,
  retrySlug: string | undefined,
  slug: string
): boolean => retryPending && retrySlug === slug;

/**
 * The app on screen must be the app in the URL. While navigating from
 * app A to B the previous app object is still held until B loads (or
 * fails); rendering it would show A's dashboard, tabs and editors under
 * B's URL, so the loading screen shows instead.
 */
export const isAppShownForRoute = (
  shownSlug: string | undefined,
  path: string | undefined
): boolean => shownSlug !== undefined && shownSlug === appRouteParts(path).slug;

/**
 * A job finishing (or a store reload) during the initial load must not
 * be dropped: the initial fetch can return the pre-update snapshot, and
 * no later event would refresh the Configuration tab. The reload is
 * queued and runs in the background once the initial load finishes.
 */
export const shouldQueueAppReloadWhileLoading = (
  appEvent: SupervisorAppEvent,
  slug: string | undefined,
  loading: boolean
): boolean => loading && shouldReloadAppOnEvent(appEvent, slug);

/**
 * Only the latest load for the app still on screen may apply its result.
 * Foreground and background loads share one generation counter, so a slow
 * background refresh started before a foreground reload (for example the
 * reload after saving options) cannot overwrite or defer stale data once
 * the newer load has succeeded.
 */
export const isCurrentAppLoad = (
  generation: number,
  currentGeneration: number,
  requestedSlug: string,
  currentSlug: string | undefined
): boolean => generation === currentGeneration && requestedSlug === currentSlug;
