import { html, LitElement } from "lit";
import { describe, expect, it } from "vitest";
import { fireEvent } from "../../src/common/dom/fire_event";
import { DialogHistoryMixin } from "../../src/dialogs/dialog-history-mixin";

// Back must go up a level, and closing must go back past all of the dialog's
// entries before a follow-up dialog may push its own.

interface Level {
  index: number;
}

class TestHistoryDialog extends DialogHistoryMixin<unknown, Level>(LitElement) {
  public level = 0;

  public connectedCallback() {
    super.connectedCallback();
    this.pushHistoryLevel({ index: 0 });
  }

  public goDown() {
    this.level++;
    this.pushHistoryLevel({ index: this.level });
  }

  protected restoreHistoryLevel(level: Level | undefined) {
    if (!level || this.level === 0) {
      return false;
    }
    this.level = level.index;
    return true;
  }

  protected render() {
    return html`<ha-dialog></ha-dialog>`;
  }
}

// Hides at once, the real one fires `closed` after its animation
customElements.define(
  "ha-dialog",
  class extends HTMLElement {
    set open(value: boolean) {
      if (!value) {
        fireEvent(this, "closed");
      }
    }
  }
);
customElements.define("test-history-dialog", TestHistoryDialog);

declare global {
  interface HTMLElementTagNameMap {
    "test-history-dialog": TestHistoryDialog;
  }
}

const popstate = () =>
  new Promise((resolve) => {
    window.addEventListener("popstate", resolve, { once: true });
  });

describe("DialogHistoryMixin", () => {
  it("works", async () => {
    const dialog = document.createElement("test-history-dialog");
    // Like the url-sync mixin
    const backToDialog = (ev: PopStateEvent) => {
      if (ev.state && "dialogData" in ev.state) {
        dialog.closeDialog(ev.state);
      }
    };
    window.addEventListener("popstate", backToDialog);
    try {
      window.history.replaceState({ opener: true }, "");
      // Like the dialog manager
      window.history.pushState({ dialog: "test-history-dialog" }, "");
      document.body.append(dialog);
      await dialog.updateComplete;
      dialog.goDown();
      dialog.goDown();

      window.history.back();
      await popstate();
      expect(dialog.level).toBe(1);
      expect(dialog.isConnected).toBe(true);

      // A dialog opened over this one takes over the entry of the level
      window.history.replaceState({ dialog: "test-other-dialog" }, "");
      const closed = dialog.closeDialog();
      expect(dialog.isConnected).toBe(true);
      expect(await closed).toBe(true);
      expect(dialog.isConnected).toBe(false);
      expect(window.history.state).toEqual({ opener: true });
    } finally {
      window.removeEventListener("popstate", backToDialog);
      dialog.remove();
      window.history.replaceState(null, "");
    }
  });
});
