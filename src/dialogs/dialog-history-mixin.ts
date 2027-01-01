import type { LitElement } from "lit";
import { mainWindow } from "../common/dom/get_main_window";
import { uid } from "../common/util/uid";
import type { Constructor } from "../types";
import { DialogMixin } from "./dialog-mixin";

/** The `dialogData` of a history entry pushed by `DialogHistoryMixin`. */
type DialogHistoryData<L extends object> = L & {
  // dialog instance that pushed the entry, entries can outlive a page reload
  dialogId: string;
  // number of history entries the dialog pushed up to this one
  depth: number;
};

/**
 * `DialogMixin` for a dialog with levels, like a list it drills into. Each
 * level is a history entry, so browser back, like the back gesture on a phone,
 * goes up a level instead of closing the dialog.
 *
 * - Push the first level when the dialog opens and each level the dialog goes
 *   into with `pushHistoryLevel()`.
 * - Go up a level with `historyBack()`, like from a back button in the dialog.
 * - Show the level the history went back to in `restoreHistoryLevel()`.
 *
 * Closing goes back past the dialog's entries first, so a dialog below stays
 * open. Once the dialog has rendered, `closeDialog()` resolves only after
 * that, so await it before opening a follow-up dialog.
 */
export const DialogHistoryMixin = <
  P = unknown,
  L extends object = object,
  T extends Constructor<LitElement> = Constructor<LitElement>,
>(
  superClass: T
) =>
  class extends DialogMixin<P, T>(superClass) {
    private _historyClosing = false;

    private readonly _historyId = uid();

    private _hasManagerHistoryEntry = false;

    // Depth of the current level, also while a dialog opened over this one
    // has replaced its history entry
    private _historyDepth = 0;

    private _historyPending = false;

    private _closedWhileHistoryPending = false;

    connectedCallback() {
      super.connectedCallback();
      // Before the host, where DialogMixin removes the dialog
      this.renderRoot.addEventListener("closed", this._historyDialogClosed);
    }

    disconnectedCallback() {
      super.disconnectedCallback();
      this.renderRoot.removeEventListener("closed", this._historyDialogClosed);
      mainWindow.removeEventListener("popstate", this._historyUnwound);
    }

    public closeDialog(historyState?: any): Promise<boolean> | boolean {
      if (!this.isConnected) {
        return true;
      }

      // Navigating back in history goes up a level instead of closing
      if (!this._historyClosing && historyState) {
        const level = this._ownHistoryData(historyState);
        if (this.restoreHistoryLevel(level)) {
          if (level) {
            this._historyDepth = level.depth;
          }
          return false;
        }
      }

      if (!this._historyClosing) {
        this._historyClosing = true;
        if (this._unwindHistory() && historyState) {
          // stay on the dialog stack until the history is back at the opener
          super.closeDialog(historyState);
          return false;
        }
      }
      return super.closeDialog(historyState);
    }

    /**
     * Shows the level of the history entry the browser went back to.
     * `level` is undefined for an entry this dialog didn't push, like one
     * from before a page reload.
     *
     * @returns `true` when the dialog stays open, `false` to close it
     */
    protected restoreHistoryLevel(_level: L | undefined): boolean {
      return false;
    }

    protected pushHistoryLevel(level: L) {
      // Code that runs on after closing may still pick a level
      if (this._historyClosing || !this.isConnected) {
        return;
      }
      if (!this._historyDepth) {
        this._hasManagerHistoryEntry =
          mainWindow.history.state?.dialog === this.localName;
        if (this._hasManagerHistoryEntry) {
          mainWindow.history.replaceState(
            { ...mainWindow.history.state, dialogHasLevels: true },
            ""
          );
        }
      }
      this._historyDepth++;
      mainWindow.history.pushState(
        {
          dialogData: {
            ...level,
            dialogId: this._historyId,
            depth: this._historyDepth,
          },
        },
        ""
      );
    }

    protected historyBack() {
      mainWindow.history.back();
    }

    private _ownHistoryData(
      historyState: { dialogData?: DialogHistoryData<L> } | null | undefined
    ): DialogHistoryData<L> | undefined {
      const dialogData = historyState?.dialogData;
      return dialogData?.dialogId === this._historyId ? dialogData : undefined;
    }

    // Goes back to the opener entry, where the dialog manager closes this
    // dialog as the top one, so a dialog below it stays open.
    private _unwindHistory(): boolean {
      const { state } = mainWindow.history;
      const depth =
        this._ownHistoryData(state)?.depth ??
        // A dialog opened over this one replaced the current level's entry
        (state?.dialog && state.dialog !== this.localName
          ? this._historyDepth
          : undefined);
      if (!depth) {
        return false;
      }
      this._historyPending = true;
      mainWindow.addEventListener("popstate", this._historyUnwound, {
        once: true,
      });
      mainWindow.history.go(-(depth + (this._hasManagerHistoryEntry ? 1 : 0)));
      return true;
    }

    private _historyUnwound = () => {
      this._historyPending = false;
      if (this._closedWhileHistoryPending) {
        // let DialogMixin remove the dialog now
        this.dispatchEvent(new Event("closed"));
      }
    };

    private _historyDialogClosed = (ev: Event) => {
      // Closed by the dialog itself, like with escape or a click on the scrim
      if (!this._historyClosing) {
        this._historyClosing = true;
        this._unwindHistory();
      }
      if (this._historyPending) {
        ev.stopPropagation();
        this._closedWhileHistoryPending = true;
      }
    };
  };
