import { html, LitElement } from "lit";
import { describe, expect, it, vi } from "vitest";
import { fireEvent } from "../../src/common/dom/fire_event";
import { nextRender } from "../../src/common/util/render-status";
import { DialogHistoryMixin } from "../../src/dialogs/dialog-history-mixin";
import { DialogMixin } from "../../src/dialogs/dialog-mixin";
import {
  closeDialogWithHandoff,
  showDialog,
} from "../../src/dialogs/make-dialog-manager";
import { urlSyncMixin } from "../../src/state/url-sync-mixin";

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
    "test-plain-dialog": TestPlainDialog;
    "test-history-host": TestHost;
    "test-handoff-chooser": TestHandoffChooser;
    "test-handoff-next": TestHandoffNext;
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

// Back from the first level must dismiss only the dialog that owns it.
class TestPlainDialog extends DialogMixin(LitElement) {
  protected render() {
    return html`<ha-dialog></ha-dialog>`;
  }
}
customElements.define("test-plain-dialog", TestPlainDialog);
class TestHandoffChooser extends TestPlainDialog {}
class TestHandoffNext extends TestPlainDialog {}
customElements.define("test-handoff-chooser", TestHandoffChooser);
customElements.define("test-handoff-next", TestHandoffNext);

class TestHostBase extends LitElement {
  public provideHass() {
    return undefined;
  }
}
class TestHost extends urlSyncMixin(TestHostBase) {}
customElements.define("test-history-host", TestHost);

it("closes a leveled dialog without closing a dialog below it", async () => {
  const host = new TestHost();
  document.body.append(host);
  await host.updateComplete;
  try {
    window.history.replaceState({ opener: true }, "");
    await showDialog(host, "test-plain-dialog", {}, () => Promise.resolve());
    await showDialog(host, "test-history-dialog", {}, () => Promise.resolve());
    const lower = host.shadowRoot!.querySelector("test-plain-dialog")!;
    const upper = host.shadowRoot!.querySelector(
      "test-history-dialog"
    )! as TestHistoryDialog;
    await upper.updateComplete;
    upper.goDown();

    window.history.back();
    await popstate();
    expect(upper.level).toBe(0);
    expect(upper.isConnected).toBe(true);

    window.history.back();
    await popstate();
    await vi.waitFor(() =>
      expect(window.history.state).toEqual({ dialog: "test-plain-dialog" })
    );
    expect(upper.isConnected).toBe(false);
    expect(lower.isConnected).toBe(true);

    window.history.back();
    await popstate();
    expect(lower.isConnected).toBe(false);
  } finally {
    host.remove();
    await nextRender();
    window.history.replaceState(null, "");
  }
});

// A chooser-to-dialog handoff must replace its entry without traversing back
// and then pushing a new entry (which Chromium can skip on native Back).
it.each([false, true])(
  "replaces a chooser entry with another dialog (underlying dialog: %s)",
  async (withLower) => {
    const host = new TestHost();
    document.body.append(host);
    await host.updateComplete;
    const push = vi.spyOn(window.history, "pushState");
    const back = vi.spyOn(window.history, "back");
    try {
      window.history.replaceState({ opener: true }, "");
      if (withLower) {
        await showDialog(host, "test-plain-dialog", {}, () =>
          Promise.resolve()
        );
      }
      await showDialog(host, "test-handoff-chooser", {}, () =>
        Promise.resolve()
      );
      const chooser = host.shadowRoot!.querySelector("test-handoff-chooser")!;
      await chooser.updateComplete;
      push.mockClear();
      back.mockClear();
      await closeDialogWithHandoff("test-handoff-chooser", () =>
        showDialog(host, "test-handoff-next", {}, () => Promise.resolve())
      );
      const next = host.shadowRoot!.querySelector("test-handoff-next")!;
      await next.updateComplete;
      expect(chooser.isConnected).toBe(false);
      expect(window.history.state).toEqual({ dialog: "test-handoff-next" });
      expect(push).not.toHaveBeenCalled();
      expect(back).not.toHaveBeenCalled();
      window.history.back();
      await popstate();
      await vi.waitFor(() => expect(next.isConnected).toBe(false));
      if (withLower) {
        const lower = host.shadowRoot!.querySelector("test-plain-dialog")!;
        expect(lower.isConnected).toBe(true);
        window.history.back();
        await popstate();
        await vi.waitFor(() => expect(lower.isConnected).toBe(false));
      }
    } finally {
      push.mockRestore();
      back.mockRestore();
      host.remove();
      await nextRender();
      window.history.replaceState(null, "");
    }
  }
);

it("preserves a covered level when replacing a chooser", async () => {
  const host = new TestHost();
  document.body.append(host);
  await host.updateComplete;
  try {
    window.history.replaceState({ opener: true }, "");
    await showDialog(host, "test-history-dialog", {}, () => Promise.resolve());
    const lower = host.shadowRoot!.querySelector("test-history-dialog")!;
    await lower.updateComplete;
    lower.goDown();
    const level = window.history.state;
    await showDialog(host, "test-handoff-chooser", {}, () => Promise.resolve());
    const chooser = host.shadowRoot!.querySelector("test-handoff-chooser")!;
    await chooser.updateComplete;
    await closeDialogWithHandoff("test-handoff-chooser", () =>
      showDialog(host, "test-handoff-next", {}, () => Promise.resolve())
    );
    const next = host.shadowRoot!.querySelector("test-handoff-next")!;
    await next.updateComplete;
    await next.closeDialog();
    expect(window.history.state).toEqual(level);
    expect(lower.isConnected).toBe(true);
    window.history.back();
    await popstate();
    expect(lower.level).toBe(0);
    await lower.closeDialog();
  } finally {
    host.remove();
    await nextRender();
    window.history.replaceState(null, "");
  }
});

// An action that fails or doesn't open a new dialog must release the entry.
it.each([false, true])(
  "releases an unused chooser entry (action fails: %s)",
  async (fails) => {
    const host = new TestHost();
    document.body.append(host);
    await host.updateComplete;
    try {
      window.history.replaceState({ opener: true }, "");
      await showDialog(host, "test-plain-dialog", {}, () => Promise.resolve());
      await showDialog(host, "test-handoff-chooser", {}, () =>
        Promise.resolve()
      );
      const chooser = host.shadowRoot!.querySelector("test-handoff-chooser")!;
      await chooser.updateComplete;
      const closed = closeDialogWithHandoff(
        "test-handoff-chooser",
        async () => {
          if (fails) throw new Error("test failure");
        }
      );
      if (fails) {
        await expect(closed).rejects.toThrow("test failure");
      } else {
        await closed;
      }
      await vi.waitFor(() =>
        expect(window.history.state).toEqual({ dialog: "test-plain-dialog" })
      );
      expect(chooser.isConnected).toBe(false);
      const lower = host.shadowRoot!.querySelector("test-plain-dialog")!;
      expect(lower.isConnected).toBe(true);
      window.history.back();
      await popstate();
      await vi.waitFor(() => expect(lower.isConnected).toBe(false));
    } finally {
      host.remove();
      await nextRender();
      window.history.replaceState(null, "");
    }
  }
);
