import type { LitElement } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deepActiveElement } from "../../src/common/dom/deep-active-element";
import { fireEvent } from "../../src/common/dom/fire_event";
import { nextRender } from "../../src/common/util/render-status";
import {
  closeLastDialog,
  DIALOG_WAIT_TIMEOUT,
  getTopOpenDialogTag,
  isDialogHistoryEntry,
  isEntryOfDialogBelow,
  isEntryOfTopDialog,
  showDialog,
} from "../../src/dialogs/make-dialog-manager";
import type { ProvideHassElement } from "../../src/mixins/provide-hass-lit-mixin";

// Shortcuts only reach the topmost open dialog, so a tag that stays tracked
// after its dialog closed blocks them everywhere until the page reloads, and
// a dialog untracked while still open lets the page behind it handle them.

class TestDialog extends HTMLElement {
  public showDialog() {
    // Legacy dialogs render into their own shadow root
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
    }
  }

  public close() {
    // Some dialogs fire it without their tag in the detail
    fireEvent(this, "dialog-closed");
  }
}

class TestNestedDialog extends TestDialog {}

// Like DialogMixin, removed when closed
class TestNextDialog extends HTMLElement {
  public dialogNext = true;

  public params: unknown;

  public close() {
    fireEvent(this, "dialog-closed", { dialog: this.localName });
    this.remove();
  }
}

class TestFlowDialog extends TestNextDialog {}

class TestHistoryDialog extends TestNextDialog {}

class TestTopDialog extends TestNextDialog {}

// Like a confirmation, which only closes from its buttons
class TestRefusingDialog extends TestNextDialog {
  public closeDialog() {
    return false;
  }
}

// Closing a dialog restores the focus after a frame, which must not run
// after the test environment is gone
afterEach(() => nextRender());

customElements.define("test-manager-dialog", TestDialog);
customElements.define("test-manager-nested-dialog", TestNestedDialog);
customElements.define("test-manager-next-dialog", TestNextDialog);
customElements.define("test-manager-flow-dialog", TestFlowDialog);
customElements.define("test-manager-history-dialog", TestHistoryDialog);
customElements.define("test-manager-top-dialog", TestTopDialog);
customElements.define("test-manager-refusing-dialog", TestRefusingDialog);

declare global {
  interface HTMLElementTagNameMap {
    "test-manager-dialog": TestDialog;
    "test-manager-nested-dialog": TestNestedDialog;
    "test-manager-next-dialog": TestNextDialog;
    "test-manager-flow-dialog": TestFlowDialog;
    "test-manager-history-dialog": TestHistoryDialog;
    "test-manager-top-dialog": TestTopDialog;
    "test-manager-refusing-dialog": TestRefusingDialog;
  }
}

const host = () => {
  const element = document.createElement("div");
  element.attachShadow({ mode: "open" });
  (element as unknown as ProvideHassElement).provideHass = () => undefined;
  return element as unknown as LitElement & ProvideHassElement;
};

const show = async <T extends HTMLElement = TestDialog>(
  element: LitElement & ProvideHassElement,
  dialogTag: string,
  parentElement?: LitElement
) => {
  await showDialog(
    element,
    dialogTag,
    {},
    () => Promise.resolve(),
    parentElement,
    false
  );
  return (parentElement ?? element).shadowRoot!.querySelector(dialogTag) as T;
};

describe("dialog manager open dialog tracking", () => {
  it("works", async () => {
    const element = host();
    const dialog = await show(element, "test-manager-dialog");
    expect(getTopOpenDialogTag()).toBe("test-manager-dialog");

    // A dialog mounted inside another one bubbles its close through it
    const nested = await show(
      element,
      "test-manager-nested-dialog",
      dialog as unknown as LitElement
    );
    expect(getTopOpenDialogTag()).toBe("test-manager-nested-dialog");
    nested.close();
    expect(getTopOpenDialogTag()).toBe("test-manager-dialog");

    dialog.close();
    expect(getTopOpenDialogTag()).toBeUndefined();
  });
});

// Closing a dialog must return the focus to where it was, or keyboard users
// end up at the start of the page.
describe("dialog manager focus restore", () => {
  const focusInside = (dialog: HTMLElement) => {
    const button = document.createElement("button");
    dialog.append(button);
    button.focus();
  };

  it("works", async () => {
    const element = host();
    document.body.append(element);
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();

    const dialog = await show<TestNextDialog>(
      element,
      "test-manager-next-dialog"
    );
    focusInside(dialog);
    dialog.close();
    await nextRender();
    expect(deepActiveElement()).toBe(opener);

    // A dialog that hands off to a flow when it closes, the flow returns the
    // focus to where the dialog would have
    const handoff = await show<TestNextDialog>(
      element,
      "test-manager-next-dialog"
    );
    focusInside(handoff);
    handoff.close();
    const flow = await show<TestFlowDialog>(
      element,
      "test-manager-flow-dialog"
    );
    await nextRender();
    focusInside(flow);
    flow.close();
    await nextRender();
    expect(deepActiveElement()).toBe(opener);

    // Also when the flow is shown before the dialog closed
    const before = await show<TestNextDialog>(
      element,
      "test-manager-next-dialog"
    );
    focusInside(before);
    const flowFirst = await show<TestFlowDialog>(
      element,
      "test-manager-flow-dialog"
    );
    before.close();
    focusInside(flowFirst);
    await nextRender();
    expect(deepActiveElement()?.parentElement).toBe(flowFirst);
    flowFirst.close();
    await nextRender();
    expect(deepActiveElement()).toBe(opener);

    // A dialog shown while nothing has the focus, like from a loading flow
    const loading = await show<TestNextDialog>(
      element,
      "test-manager-next-dialog"
    );
    (deepActiveElement() as HTMLElement).blur();
    const alert = await show<TestFlowDialog>(
      element,
      "test-manager-flow-dialog"
    );
    loading.close();
    await nextRender();
    focusInside(alert);
    alert.close();
    await nextRender();
    expect(deepActiveElement()).toBe(opener);

    // A dialog that hands off to one that fails to load, like a stale chunk
    const failing = await show<TestNextDialog>(
      element,
      "test-manager-next-dialog"
    );
    focusInside(failing);
    failing.close();
    await expect(
      showDialog(
        element,
        "test-manager-missing-dialog",
        {},
        () => Promise.reject(new Error("Failed to load")),
        undefined,
        false
      )
    ).rejects.toThrow("Failed to load");
    await nextRender();
    expect(deepActiveElement()).toBe(opener);
  });
});

// A dialog entry left in the history with no dialog open, when nothing goes
// back from it, must not keep the next dialog from ever opening.
describe("dialog manager history wait", () => {
  it("works", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });
    try {
      window.history.replaceState({ dialog: "test-manager-gone-dialog" }, "");
      const element = host();
      const shown = showDialog(element, "test-manager-history-dialog", {}, () =>
        Promise.resolve()
      );
      await vi.advanceTimersByTimeAsync(DIALOG_WAIT_TIMEOUT);
      expect(await shown).toBe(true);
      expect(window.history.state).toEqual({
        dialog: "test-manager-history-dialog",
      });
      element.shadowRoot!.querySelector("test-manager-history-dialog")!.close();
    } finally {
      // jsdom runs animation frames from a setTimeout, one left pending would
      // block all later frames
      await vi.runOnlyPendingTimersAsync();
      vi.useRealTimers();
      window.history.replaceState(null, "");
    }
  });
});

// Creating a history entry during Back without a new user gesture makes
// Chromium skip the document's history on the next browser Back press.
describe("dialog manager stacked dialog history", () => {
  it("adds history when dialogs open, not when Back closes them", async () => {
    window.history.replaceState({ opener: true }, "");
    const element = host();
    const showWithHistory = async (dialogTag: string) => {
      await showDialog(element, dialogTag, {}, () => Promise.resolve());
      return element.shadowRoot!.querySelector(dialogTag) as TestNextDialog;
    };
    const popstate = () =>
      new Promise<void>((resolve) => {
        window.addEventListener("popstate", () => resolve(), { once: true });
      });

    const push = vi.spyOn(window.history, "pushState");
    try {
      const lower = await showWithHistory("test-manager-next-dialog");
      let upper = await showWithHistory("test-manager-flow-dialog");
      expect(push).toHaveBeenCalledTimes(2);

      window.history.back();
      await popstate();
      expect(isEntryOfDialogBelow(window.history.state)).toBe(true);
      await closeLastDialog(window.history.state);
      upper.close();
      expect(isEntryOfTopDialog(window.history.state)).toBe(true);
      expect(push).toHaveBeenCalledTimes(2);

      // Closing the upper dialog with its own button also returns to the
      // lower entry without adding another entry or closing the lower dialog.
      upper = await showWithHistory("test-manager-flow-dialog");
      upper.close();
      await popstate();
      expect(isEntryOfTopDialog(window.history.state)).toBe(true);
      expect(push).toHaveBeenCalledTimes(3);

      // A dialog that refuses Back should keep its own entry.
      const refusing = await showWithHistory("test-manager-refusing-dialog");
      window.history.back();
      await popstate();
      expect(await closeLastDialog(window.history.state)).toBe(false);
      await popstate();
      expect(isEntryOfTopDialog(window.history.state)).toBe(true);
      expect(push).toHaveBeenCalledTimes(4);
      refusing.close();
      await popstate();

      lower.close();
      await popstate();
      expect(window.history.state).toEqual({
        opener: true,
        opensDialog: true,
      });
      expect(getTopOpenDialogTag()).toBeUndefined();
    } finally {
      push.mockRestore();
      window.history.replaceState(null, "");
    }
  });
});

// A dialog opened over a level of another dialog (see DialogHistoryMixin)
// must keep the number of history entries and give the level back, or Back
// and closing the lower dialog land on the wrong entry.
describe("dialog manager over a dialog level", () => {
  it("works", async () => {
    const element = host();
    const showWithHistory = async (dialogTag: string) => {
      await showDialog(element, dialogTag, {}, () => Promise.resolve());
      return element.shadowRoot!.querySelector(dialogTag) as TestNextDialog;
    };
    const popstate = () =>
      new Promise((resolve) => {
        window.addEventListener("popstate", resolve, { once: true });
      });
    const level = (depth: number) => ({
      dialogData: { dialogId: "lower", depth },
    });
    try {
      window.history.replaceState({ opener: true }, "");
      const lower = await showWithHistory("test-manager-next-dialog");
      window.history.pushState(level(1), "");
      window.history.pushState(level(2), "");
      const { length } = window.history;
      expect(isDialogHistoryEntry()).toBe(true);

      let upper = await showWithHistory("test-manager-flow-dialog");
      expect(window.history.state).toEqual({
        dialog: "test-manager-flow-dialog",
      });
      expect(window.history.length).toBe(length);
      upper.close();
      expect(window.history.state).toEqual(level(2));

      upper = await showWithHistory("test-manager-flow-dialog");
      window.history.back();
      await popstate();
      // Like the url-sync mixin
      await closeLastDialog(window.history.state);
      expect(window.history.state).toEqual(level(2));
      upper.close();

      // Three dialogs over the level, Back closes one at a time
      upper = await showWithHistory("test-manager-flow-dialog");
      let top = await showWithHistory("test-manager-top-dialog");
      const third = await showWithHistory("test-manager-history-dialog");
      window.history.back();
      await popstate();
      await closeLastDialog(window.history.state);
      third.close();
      expect(window.history.state).toEqual({
        dialog: "test-manager-top-dialog",
      });
      window.history.back();
      await popstate();
      await closeLastDialog(window.history.state);
      top.close();
      expect(window.history.state).toEqual({
        dialog: "test-manager-flow-dialog",
      });
      window.history.back();
      await popstate();
      await closeLastDialog(window.history.state);
      upper.close();
      expect(window.history.state).toEqual(level(2));

      // Shown again, then the next dialog takes over the entry
      upper = await showWithHistory("test-manager-flow-dialog");
      upper = await showWithHistory("test-manager-flow-dialog");
      top = await showWithHistory("test-manager-top-dialog");
      upper.close();
      top.close();
      expect(window.history.state).toEqual(level(2));

      // Shown again from below the next dialog
      upper = await showWithHistory("test-manager-flow-dialog");
      top = await showWithHistory("test-manager-top-dialog");
      upper = await showWithHistory("test-manager-flow-dialog");
      upper.close();
      expect(window.history.state).toEqual({
        dialog: "test-manager-top-dialog",
      });
      top.close();
      expect(window.history.state).toEqual(level(2));

      // Refusing Back keeps the dialog's entry
      let refusing = await showWithHistory("test-manager-refusing-dialog");
      window.history.back();
      await popstate();
      expect(await closeLastDialog(window.history.state)).toBe(false);
      expect(window.history.state).toEqual({
        dialog: "test-manager-refusing-dialog",
      });
      refusing.close();
      expect(window.history.state).toEqual(level(2));

      // Also over another dialog
      upper = await showWithHistory("test-manager-flow-dialog");
      refusing = await showWithHistory("test-manager-refusing-dialog");
      window.history.back();
      await popstate();
      expect(await closeLastDialog(window.history.state)).toBe(false);
      expect(window.history.state).toEqual({
        dialog: "test-manager-refusing-dialog",
      });
      refusing.close();
      upper.close();
      expect(window.history.state).toEqual(level(2));
      expect(window.history.length).toBe(length);

      // Over the first level, Back lands on the lower dialog's own entry
      window.history.back();
      await popstate();
      upper = await showWithHistory("test-manager-flow-dialog");
      window.history.back();
      await popstate();
      expect(isEntryOfDialogBelow(window.history.state)).toBe(true);
      await closeLastDialog(window.history.state);
      expect(window.history.state).toEqual(level(1));
      upper.close();

      lower.close();
      // Left behind, like after a page reload
      expect(isDialogHistoryEntry()).toBe(false);
    } finally {
      window.history.replaceState(null, "");
    }
  });
});
