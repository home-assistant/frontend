import { html, LitElement } from "lit";
import { describe, expect, it, vi } from "vitest";
import { fireEvent } from "../../src/common/dom/fire_event";
import { DialogHistoryMixin } from "../../src/dialogs/dialog-history-mixin";
import { DialogMixin } from "../../src/dialogs/dialog-mixin";
import { showDialog } from "../../src/dialogs/make-dialog-manager";
import { urlSyncMixin } from "../../src/state/url-sync-mixin";
import { nextRender } from "../../src/common/util/render-status";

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

class SharedLower extends DialogMixin(LitElement) {
  protected render() {
    return html`<ha-dialog></ha-dialog>`;
  }
}
class SharedUpper extends SharedLower {}
class SharedNext extends SharedLower {}
class SharedRefusing extends SharedLower {
  public closeDialog(): boolean {
    return false;
  }
}
class SharedHostBase extends LitElement {
  public provideHass() {
    return undefined;
  }
}
class SharedHost extends urlSyncMixin(SharedHostBase) {}
customElements.define("test-shared-lower", SharedLower);
customElements.define("test-shared-upper", SharedUpper);
customElements.define("test-shared-next", SharedNext);
customElements.define("test-shared-refusing", SharedRefusing);
customElements.define("test-shared-host", SharedHost);
declare global {
  interface HTMLElementTagNameMap {
    "test-shared-lower": SharedLower;
    "test-shared-upper": SharedUpper;
    "test-shared-next": SharedNext;
    "test-shared-refusing": SharedRefusing;
    "test-shared-host": SharedHost;
  }
}

it("reuses the shared entry on Back after a delayed dialog handoff", async () => {
  const host = new SharedHost();
  document.body.append(host);
  await host.updateComplete;
  const push = vi.spyOn(window.history, "pushState");
  try {
    window.history.replaceState({ opener: true }, "");
    await showDialog(host, "test-shared-lower", {}, () => Promise.resolve());
    await showDialog(host, "test-shared-upper", {}, () => Promise.resolve());
    const lower = host.shadowRoot!.querySelector("test-shared-lower")!;
    const upper = host.shadowRoot!.querySelector("test-shared-upper")!;
    await upper.updateComplete;
    const length = window.history.length;
    push.mockClear();
    await upper.closeDialog();
    // A later callback opens the next dialog, after the old one has closed.
    await nextRender();
    await showDialog(host, "test-shared-next", {}, () => Promise.resolve());
    const next = host.shadowRoot!.querySelector("test-shared-next")!;
    await next.updateComplete;
    expect(window.history.length).toBe(length);
    expect(push).not.toHaveBeenCalled();

    window.history.back();
    await vi.waitFor(() =>
      expect(window.history.state).toEqual({ dialog: "test-shared-lower" })
    );
    expect(next.isConnected).toBe(false);
    expect(lower.isConnected).toBe(true);
    expect(push).not.toHaveBeenCalled();
    expect(window.history.length).toBe(length);

    window.history.back();
    await vi.waitFor(() => expect(lower.isConnected).toBe(false));
    expect(window.history.state).toEqual({ opener: true, opensDialog: true });
    expect(push).not.toHaveBeenCalled();
  } finally {
    push.mockRestore();
    host.remove();
    await nextRender();
    window.history.replaceState(null, "");
  }
});

it("restores a refusing ordinary stacked dialog without pushing", async () => {
  const host = new SharedHost();
  document.body.append(host);
  await host.updateComplete;
  const push = vi.spyOn(window.history, "pushState");
  try {
    window.history.replaceState({ opener: true }, "");
    await showDialog(host, "test-shared-lower", {}, () => Promise.resolve());
    await showDialog(host, "test-shared-refusing", {}, () => Promise.resolve());
    const lower = host.shadowRoot!.querySelector("test-shared-lower")!;
    const top = host.shadowRoot!.querySelector("test-shared-refusing")!;
    await top.updateComplete;
    push.mockClear();
    window.history.back();
    await popstate();
    await vi.waitFor(() =>
      expect(window.history.state).toEqual({ dialog: "test-shared-refusing" })
    );
    expect(top.isConnected).toBe(true);
    expect(lower.isConnected).toBe(true);
    expect(push).not.toHaveBeenCalled();
  } finally {
    push.mockRestore();
    host.remove();
    await nextRender();
    window.history.replaceState(null, "");
  }
});
