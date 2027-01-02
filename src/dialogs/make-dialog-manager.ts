import type { LitElement } from "lit";
import { ancestorsWithProperty } from "../common/dom/ancestors-with-property";
import { composedAncestors } from "../common/dom/composed-ancestors";
import { deepActiveElement } from "../common/dom/deep-active-element";
import type { HASSDomEvent } from "../common/dom/fire_event";
import { mainWindow } from "../common/dom/get_main_window";
import { nextRender } from "../common/util/render-status";
import { uid } from "../common/util/uid";
import type { ProvideHassElement } from "../mixins/provide-hass-lit-mixin";

declare global {
  // for fire event
  interface HASSDomEvents {
    "show-dialog": ShowDialogParams<unknown>;
    "close-dialog": undefined;
    "dialog-closed": DialogClosedParams;
  }
  // for add event listener
  interface HTMLElementEventMap {
    "show-dialog": HASSDomEvent<ShowDialogParams<unknown>>;
    "dialog-closed": HASSDomEvent<DialogClosedParams>;
  }
}

export interface HassDialog<T = unknown> extends HTMLElement {
  dialogAnchor?: Element;
  showDialog(params: T);
  closeDialog?: (historyState?: any) => Promise<boolean> | boolean;
}

export interface HassDialogNext<T = unknown> extends HTMLElement {
  dialogNext: true;
  dialogAnchor?: Element;
  params?: T;
  closeDialog?: (historyState?: any) => Promise<boolean> | boolean;
}

export interface ShowDialogParams<T> {
  dialogTag: keyof HTMLElementTagNameMap;
  dialogImport: () => Promise<unknown>;
  dialogParams?: T;
  dialogAnchor?: Element;
  addHistory?: boolean;
  parentElement?: LitElement;
}

export interface DialogClosedParams {
  dialog: string;
}

export interface DialogState {
  element: HTMLElement & ProvideHassElement;
  dialogTag: string;
  dialogParams: unknown;
  dialogImport?: () => Promise<unknown>;
  addHistory?: boolean;
  // The history entry of a level of the dialog below (see
  // DialogHistoryMixin), which the entry of this dialog replaced
  replacedLevel?: object;
  position?: DialogHistoryPosition;
}

interface LoadedDialogInfo {
  element: Promise<HassDialogNext | HassDialog> | null;
  closedFocusTargets?: Set<Element>;
}

type LoadedDialogsDict = Record<string, LoadedDialogInfo>;

interface DialogHistoryPosition {
  id: string;
  index: number;
}

interface DialogHistoryState {
  dialogHistory: DialogHistoryPosition;
  dialogData?: { dialogId: string };
}

let currentDialogHistory: DialogHistoryState | undefined = mainWindow.history
  .state?.dialogHistory
  ? mainWindow.history.state
  : undefined;

const rememberDialogHistory = (state: DialogHistoryState | null) => {
  currentDialogHistory = state?.dialogHistory ? state : undefined;
};

const pushDialogHistoryEntry = (state: object) => {
  const { history } = mainWindow;
  const position = history.state?.dialogHistory as
    DialogHistoryPosition | undefined;
  history.pushState(
    position
      ? { ...state, dialogHistory: { ...position, index: position.index + 1 } }
      : state,
    ""
  );
  rememberDialogHistory(history.state);
};

const replaceDialogHistoryEntry = (state: object, url?: string) => {
  const { history } = mainWindow;
  const position = history.state?.dialogHistory;
  history.replaceState(
    position ? { ...state, dialogHistory: position } : state,
    "",
    url
  );
  rememberDialogHistory(history.state);
};

export const pushDialogHistoryLevel = (dialogData: object) =>
  pushDialogHistoryEntry({ dialogData });

const LOADED: LoadedDialogsDict = {};
const OPEN_DIALOG_STACK: DialogState[] = [];
// Tags of all open dialogs in opening order, including those opened without
// browser history, which OPEN_DIALOG_STACK doesn't track
const OPEN_DIALOG_TAGS: string[] = [];
// Shown through the dialog manager but not modal, and never fire
// `dialog-closed`, so they must not be tracked as open dialogs
const NON_MODAL_DIALOG_TAGS = new Set(["notification-manager"]);
export const FOCUS_TARGET = Symbol.for("HA focus target");
// Max time to wait for the history to leave a closed dialog's entry
export const DIALOG_WAIT_TIMEOUT = 500;

let historyClosures = 0;

const historyBusy = () => Boolean(historyClosures || pendingDialogTraversal);

const waitForDialogHistory = async () => {
  const waitStart = Date.now();
  while (
    (historyBusy() ||
      (mainWindow.history.state?.dialog && !OPEN_DIALOG_STACK.length)) &&
    Date.now() - waitStart < DIALOG_WAIT_TIMEOUT
  ) {
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => {
      setTimeout(resolve);
    });
  }
};

interface FocusRestore {
  targets: Set<Element>;
  cancelled: boolean;
}

// The focus restore of the last closed dialog until it runs. A dialog shown
// before then, like a flow opened by the closed dialog, takes it over.
let pendingFocusRestore: FocusRestore | undefined;

const _removeOpenDialogTag = (dialogTag: string) => {
  const index = OPEN_DIALOG_TAGS.indexOf(dialogTag);
  if (index !== -1) {
    OPEN_DIALOG_TAGS.splice(index, 1);
  }
};

// An entry a dialog pushed for one of its levels (see DialogHistoryMixin),
// while that dialog is still open
const isLevelOfOpenDialog = (historyState: any): boolean =>
  Boolean(historyState?.dialogData && OPEN_DIALOG_STACK.length);

/**
 * Whether Back went from a dialog to the entry of a dialog below it, which
 * only has its own entry under its first level (see DialogHistoryMixin).
 */
export const isEntryOfDialogBelow = (historyState: any): boolean =>
  OPEN_DIALOG_STACK.slice(0, -1).some(
    (dialog) => dialog.dialogTag === historyState?.dialog
  );

const _removeFromStack = (dialogTag?: string): DialogState | undefined => {
  const index = OPEN_DIALOG_STACK.findIndex(
    (state) => state.dialogTag === dialogTag
  );
  if (index === -1) {
    return undefined;
  }
  const [removed] = OPEN_DIALOG_STACK.splice(index, 1);
  const above = OPEN_DIALOG_STACK[index];
  if (above && removed.replacedLevel) {
    // The dialog above took over the entry that covers the level
    above.replacedLevel ??= removed.replacedLevel;
    removed.replacedLevel = undefined;
  }
  return removed;
};

// Whether Back went from the dialogs over a level to the dialog below, not
// to a level of the top dialog
const wentToDialogBelow = (historyState: any) =>
  OPEN_DIALOG_STACK.some((dialog) => {
    const level = dialog.replacedLevel as
      { dialogData: { dialogId: string } } | undefined;
    return (
      level &&
      (historyState?.dialog ||
        historyState?.dialogData?.dialogId === level.dialogData.dialogId)
    );
  });

/**
 * Whether the current history entry belongs to an open dialog, so leaving
 * the page must wait until the dialogs closed and went back past it.
 */
export const isDialogHistoryEntry = (): boolean => {
  const { state } = mainWindow.history;
  return historyBusy() || Boolean(state?.dialog) || isLevelOfOpenDialog(state);
};

/**
 * Returns the tag name of the topmost open dialog, or `undefined` when no
 * dialog is open.
 */
export const getTopOpenDialogTag = (): string | undefined =>
  OPEN_DIALOG_TAGS[OPEN_DIALOG_TAGS.length - 1];

/** The params the dialog with this tag was shown with, while it is open. */
export const getOpenDialogParams = <T>(dialogTag: string): T | undefined =>
  OPEN_DIALOG_STACK.find((dialog) => dialog.dialogTag === dialogTag)
    ?.dialogParams as T | undefined;

/** The URL of the last dialog's entry, when the dialog went back to close. */
let closedDialogUrl: { pathname: string; search: string } | undefined;

/**
 * Shows a dialog element, lazy-loading it if needed, and optionally integrates
 * dialog open/close behavior with browser history.
 *
 * @param element The host element that can provide `hass` and receives the dialog by default.
 * @param dialogTag The custom element tag name of the dialog.
 * @param dialogParams The params passed to the dialog via `showDialog()` or `params`.
 * @param dialogImport Optional lazy import used when the dialog has not been loaded yet.
 * @param parentElement Optional parent to append the dialog to instead of root element.
 * @param addHistory Whether to add/update browser history so back navigation closes dialogs.
 * @param dialogAnchor Optional anchor element used by anchored dialog variants.
 * @returns `true` if the dialog was shown (or could be shown), `false` if it could not be loaded.
 */
export const showDialog = async (
  element: LitElement & ProvideHassElement,
  dialogTag: string,
  dialogParams: unknown,
  dialogImport?: () => Promise<unknown>,
  parentElement?: LitElement,
  addHistory = true,
  dialogAnchor?: Element
): Promise<boolean> => {
  if (!(dialogTag in LOADED)) {
    if (!dialogImport) {
      if (__DEV__) {
        // eslint-disable-next-line
        console.warn(
          "Asked to show dialog that's not loaded and can't be imported"
        );
      }
      return false;
    }
    LOADED[dialogTag] = {
      element: dialogImport().then(
        () => {
          const dialogEl = document.createElement(dialogTag) as
            HassDialogNext | HassDialog;

          if ("showDialog" in dialogEl) {
            // provide hass for legacy persistent dialogs
            element.provideHass(dialogEl);
          }

          dialogEl.addEventListener("dialog-closed", _handleClosed);

          return dialogEl;
        },
        (err) => {
          // Don't cache a rejected import (e.g. a stale build's chunk 404s
          // while the app stayed open): drop the entry so a later open
          // re-imports instead of being permanently stuck on the rejected
          // promise. The rejection still propagates to the global stale-build
          // handler (logging-mixin) for recovery.
          delete LOADED[dialogTag];
          throw err;
        }
      ),
    };
  }

  // A failed import drops the entry while the history is awaited below
  const loaded = LOADED[dialogTag];
  // Before anything is awaited, as the focus may move meanwhile
  const closedFocusTargets = NON_MODAL_DIALOG_TAGS.has(dialogTag)
    ? undefined
    : _getClosedFocusTargets();

  if (addHistory) {
    const { history } = mainWindow;
    await waitForDialogHistory();
    const shownState = _removeFromStack(dialogTag);
    const replacedLevel = isLevelOfOpenDialog(history.state)
      ? history.state
      : shownState?.replacedLevel;
    const newState = { dialog: dialogTag };
    if (history.state?.dialog || replacedLevel) {
      // if a dialog is already open, replace the name
      replaceDialogHistoryEntry(newState);
    } else {
      // One history sequence per dialog stack. Levels and shared entries
      // carry their position so a traversal can jump more than one entry.
      history.replaceState(
        {
          ...history.state,
          opensDialog: true,
          dialogHistory: { id: uid(), index: 0 },
        },
        ""
      );
      pushDialogHistoryEntry(newState);
    }
    OPEN_DIALOG_STACK.push({
      element,
      dialogTag,
      dialogParams,
      dialogImport,
      addHistory,
      replacedLevel,
      position: history.state?.dialogHistory,
    });
  }

  loaded.closedFocusTargets = closedFocusTargets;

  let dialogElement: HassDialogNext | HassDialog | null;

  if (loaded.element === null) {
    dialogElement = document.createElement(dialogTag) as HassDialogNext;
    dialogElement.addEventListener("dialog-closed", _handleClosed);
    loaded.element = Promise.resolve(dialogElement);
  } else {
    try {
      dialogElement = await loaded.element;
    } catch (err) {
      // It may have taken over the focus restore of a dialog closed before it
      if (closedFocusTargets) {
        _restoreFocus(closedFocusTargets);
      }
      throw err;
    }
  }

  if (!NON_MODAL_DIALOG_TAGS.has(dialogTag)) {
    _removeOpenDialogTag(dialogTag);
    OPEN_DIALOG_TAGS.push(dialogTag);
  }

  if ("dialogNext" in dialogElement! && dialogElement.dialogNext) {
    dialogElement.dialogAnchor = dialogAnchor;
    dialogElement.params = dialogParams;
  } else if ("showDialog" in dialogElement!) {
    dialogElement.dialogAnchor = dialogAnchor;
    dialogElement.showDialog(dialogParams);
  } else {
    throw new Error("Unknown dialog type loaded");
  }

  const targetParent = (parentElement || element).shadowRoot!;
  if (
    dialogElement!.parentNode !== targetParent &&
    // The notification manager moves itself into the topmost modal.
    !(NON_MODAL_DIALOG_TAGS.has(dialogTag) && dialogElement!.isConnected)
  ) {
    targetParent.appendChild(dialogElement!);
  }

  return true;
};

export const closeDialog = async (
  dialogTag: string,
  historyState?: any
): Promise<boolean> => {
  if (!(dialogTag in LOADED)) {
    return true;
  }
  const dialogElement = await LOADED[dialogTag].element;
  if (dialogElement && dialogElement.closeDialog) {
    return (await dialogElement.closeDialog(historyState)) !== false;
  }
  return true;
};

let pendingDialogTraversal:
  | {
      position: DialogHistoryPosition;
      state?: object;
      url?: string;
      timeout: number;
    }
  | undefined;

const clearPendingDialogTraversal = () => {
  if (pendingDialogTraversal) {
    mainWindow.clearTimeout(pendingDialogTraversal.timeout);
    pendingDialogTraversal = undefined;
  }
};

// Reuse the actual shared entry, including when a browser history-menu jump
// crossed several levels. Pushing during Back can create a skippable entry.
const restoreDialogEntry = (
  position: DialogHistoryPosition | undefined,
  state?: object,
  url?: string
) => {
  const current = mainWindow.history.state?.dialogHistory as
    DialogHistoryPosition | undefined;
  if (!position || current?.id !== position.id) {
    return;
  }
  const offset = position.index - current.index;
  if (!offset) {
    if (state) {
      replaceDialogHistoryEntry(state, url);
    }
    return;
  }
  clearPendingDialogTraversal();
  pendingDialogTraversal = {
    position,
    state,
    url,
    timeout: mainWindow.setTimeout(
      clearPendingDialogTraversal,
      DIALOG_WAIT_TIMEOUT
    ),
  };
  mainWindow.history.go(offset);
};

export const handleDialogHistoryPop = (
  state: DialogHistoryState | null
): boolean => {
  const previous = currentDialogHistory;
  rememberDialogHistory(state);
  const pending = pendingDialogTraversal;
  clearPendingDialogTraversal();
  if (
    !OPEN_DIALOG_STACK.length &&
    state?.dialogHistory &&
    state.dialogHistory.index > 0
  ) {
    restoreDialogEntry({ ...state.dialogHistory, index: 0 });
    return true;
  }

  if (
    pending &&
    state?.dialogHistory?.id === pending.position.id &&
    state.dialogHistory.index === pending.position.index
  ) {
    if (pending.state) {
      replaceDialogHistoryEntry(pending.state, pending.url);
    }
    return true;
  }

  // Closing a dialog no longer truncates the forward history. Those entries
  // remain navigable only if they are levels of the same, still-open dialog.
  if (
    state?.dialogHistory &&
    previous?.dialogHistory.id === state.dialogHistory.id &&
    state.dialogHistory.index > previous.dialogHistory.index &&
    (!previous.dialogData ||
      state.dialogData?.dialogId !== previous.dialogData.dialogId)
  ) {
    restoreDialogEntry(previous.dialogHistory);
    return true;
  }
  return false;
};

// called on back()
export const closeLastDialog = async (historyState?: any) => {
  if (OPEN_DIALOG_STACK.length) {
    historyClosures++;
    try {
      const lastDialog = OPEN_DIALOG_STACK.pop() as DialogState;
      const { pathname, search, hash } = mainWindow.location;
      const url = `${pathname}${search}${hash}`;
      const closed = await closeDialog(lastDialog.dialogTag, historyState);
      if (!closed) {
        // if the dialog was not closed, put it back on the stack
        OPEN_DIALOG_STACK.push(lastDialog);
        if (
          wentToDialogBelow(historyState) ||
          mainWindow.history.state?.opensDialog
        ) {
          restoreDialogEntry(
            lastDialog.position,
            {
              dialog: lastDialog.dialogTag,
            },
            url
          );
        }
      } else if (lastDialog.replacedLevel) {
        // Back went past the level the dialog below is still on
        restoreDialogEntry(lastDialog.position, lastDialog.replacedLevel, url);
      } else if (
        OPEN_DIALOG_STACK.length &&
        (mainWindow.history.state?.opensDialog ||
          // Back went past the level a dialog below covers
          OPEN_DIALOG_STACK.some((dialog) => dialog.replacedLevel))
      ) {
        // Reuse the shared entry so Back closes the next top dialog.
        restoreDialogEntry(
          lastDialog.position,
          {
            dialog: OPEN_DIALOG_STACK[OPEN_DIALOG_STACK.length - 1].dialogTag,
          },
          url
        );
      }
      return closed;
    } finally {
      historyClosures--;
    }
  }
  return true;
};

/**
 * Called on the back() of a dialog that closed itself. The page's entry still
 * has the URL from before the dialog opened, so a change to the search made
 * while it was open, like a filter written after a delete, is kept. Must run
 * before anything else reads the URL on that popstate.
 */
export const restoreClosedDialogSearch = () => {
  const closedUrl = closedDialogUrl;
  closedDialogUrl = undefined;
  const { history, location } = mainWindow;

  if (
    closedUrl?.pathname === location.pathname &&
    closedUrl.search !== location.search
  ) {
    history.replaceState(
      history.state,
      "",
      `${location.pathname}${closedUrl.search}${location.hash}`
    );
  }
};

/**
 * Called after the current entry's URL is rewritten. Until the back() of a
 * closed dialog lands, that is still the dialog's entry, so keep its search
 * for restoreClosedDialogSearch().
 */
export const updateClosedDialogSearch = () => {
  if (closedDialogUrl) {
    const { pathname, search } = mainWindow.location;
    closedDialogUrl = { pathname, search };
  }
};

export const closeAllDialogs = async () => {
  await waitForDialogHistory();
  for (let i = OPEN_DIALOG_STACK.length - 1; i >= 0; i--) {
    const closed =
      !OPEN_DIALOG_STACK[i] ||
      // eslint-disable-next-line no-await-in-loop
      (await closeDialog(OPEN_DIALOG_STACK[i].dialogTag));
    if (!closed) {
      return false;
    }
    // The close event may finish before its history traversal does.
    // eslint-disable-next-line no-await-in-loop
    await waitForDialogHistory();
  }
  return true;
};

const _handleClosed = (ev: HASSDomEvent<DialogClosedParams>) => {
  // Not every dialog passes its tag in the event detail. Without it, only
  // untrack this dialog when it fired the event itself, not a dialog nested in it
  const closedElement = ev.currentTarget as HTMLElement;
  const dialogTag =
    ev.detail.dialog ??
    (ev.composedPath()[0] === closedElement
      ? closedElement.localName
      : undefined);
  if (dialogTag) {
    _removeOpenDialogTag(dialogTag);
  }
  // If not closed by navigating back, remove the open state from history
  const closedState = _removeFromStack(ev.detail.dialog);
  if (mainWindow.history.state?.dialog === ev.detail.dialog) {
    if (OPEN_DIALOG_STACK.length) {
      // if there are more dialogs open, set the top one in history
      replaceDialogHistoryEntry(
        closedState?.replacedLevel ?? {
          dialog: OPEN_DIALOG_STACK[OPEN_DIALOG_STACK.length - 1].dialogTag,
        }
      );
    } else if (closedState) {
      // if the dialog is the last one and it was indeed open, go back
      const { pathname, search } = mainWindow.location;
      closedDialogUrl = { pathname, search };
      mainWindow.history.back();
    }
  }

  const loaded = ev.detail.dialog ? LOADED[ev.detail.dialog] : undefined;
  if (loaded?.closedFocusTargets) {
    _restoreFocus(loaded.closedFocusTargets, closedElement);
    delete loaded.closedFocusTargets;
  }

  // cleanup element
  if (ev.currentTarget && "params" in ev.currentTarget) {
    const dialogElement = ev.currentTarget as HassDialogNext;
    dialogElement.removeEventListener("dialog-closed", _handleClosed);
    LOADED[ev.detail.dialog].element = null;
  }
};

export const makeDialogManager = (element: LitElement & ProvideHassElement) => {
  element.addEventListener(
    "show-dialog",
    (e: HASSDomEvent<ShowDialogParams<unknown>>) => {
      const {
        dialogTag,
        dialogImport,
        dialogParams,
        dialogAnchor,
        addHistory,
        parentElement,
      } = e.detail;

      showDialog(
        element,
        dialogTag,
        dialogParams,
        dialogImport,
        parentElement,
        addHistory,
        dialogAnchor
      );
    }
  );
};

const _getClosedFocusTargets = () => {
  const focusedElement = deepActiveElement();
  const targets = new Set<Element>();
  const addDialogTargets = (dialogTag?: string) => {
    if (dialogTag) {
      LOADED[dialogTag]?.closedFocusTargets?.forEach((target) =>
        targets.add(target)
      );
    }
  };
  if (focusedElement && focusedElement !== document.body) {
    ancestorsWithProperty(focusedElement, FOCUS_TARGET).forEach((target) =>
      targets.add(target)
    );
    // Shown from another dialog: when that one is gone by the time this one
    // closes, return the focus to where that one would have
    composedAncestors(focusedElement).forEach((ancestor) =>
      addDialogTargets(ancestor.localName)
    );
  } else {
    // Nothing focused, like when shown from a dialog that is still loading
    addDialogTargets(getTopOpenDialogTag());
  }
  if (pendingFocusRestore) {
    pendingFocusRestore.targets.forEach((target) => targets.add(target));
    pendingFocusRestore.cancelled = true;
    pendingFocusRestore = undefined;
  }
  return targets;
};

const _restoreFocus = async (
  targets: Set<Element>,
  closedElement?: Element
) => {
  const restore: FocusRestore = { targets, cancelled: false };
  pendingFocusRestore = restore;

  // Make sure backdrop is fully updated before trying (especially needed for underlay dialogs)
  await nextRender();

  if (pendingFocusRestore === restore) {
    pendingFocusRestore = undefined;
  }
  if (restore.cancelled) {
    return;
  }

  let focusedElement = deepActiveElement();
  // Leave the focus where the browser or the next dialog put it
  if (
    focusedElement &&
    focusedElement !== document.body &&
    !(
      closedElement && composedAncestors(focusedElement).includes(closedElement)
    )
  ) {
    return;
  }
  // Undo whatever is still focused in the closed dialog to provide easy checking
  if (focusedElement instanceof HTMLElement) {
    focusedElement.blur();
  }

  // Try all targets in order and stop when one works
  for (const focusTarget of targets) {
    if (focusTarget instanceof HTMLElement) {
      focusTarget.focus();
      focusedElement = deepActiveElement();
      if (focusedElement && focusedElement !== document.body) {
        return;
      }
    }
  }

  if (__DEV__) {
    // eslint-disable-next-line no-console
    console.warn(
      "Failed to focus any targets after closing dialog: %o",
      targets
    );
  }
};
