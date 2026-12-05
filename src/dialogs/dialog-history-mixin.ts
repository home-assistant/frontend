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
      if (
        !this._historyClosing &&
        historyState &&
        this.restoreHistoryLevel(this._ownHistoryData(historyState))
      ) {
        return false;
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
      const current = this._ownHistoryData(mainWindow.history.state);
      if (!current) {
        this._hasManagerHistoryEntry =
          mainWindow.history.state?.dialog === this.localName;
      }
      mainWindow.history.pushState(
        {
          dialogData: {
            ...level,
            dialogId: this._historyId,
            depth: (current?.depth ?? 0) + 1,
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
      const depth = this._ownHistoryData(mainWindow.history.state)?.depth;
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
