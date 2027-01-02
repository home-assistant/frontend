import { expect, it, vi } from "vitest";
import { fireEvent } from "../../src/common/dom/fire_event";
import { navigate } from "../../src/common/navigate";
import { nextRender } from "../../src/common/util/render-status";
import {
  closeLastDialog,
  showDialog,
} from "../../src/dialogs/make-dialog-manager";
import { showMoreInfoDialog } from "../../src/dialogs/more-info/show-ha-more-info-dialog";
import { HassBaseEl } from "../../src/state/hass-base-mixin";
import MoreInfoMixin from "../../src/state/more-info-mixin";
import { urlSyncMixin } from "../../src/state/url-sync-mixin";

// Keep the real event handler, dialog manager and URL sync, without rendering
// the camera controls or opening a stream.
vi.mock("../../src/dialogs/more-info/ha-more-info-dialog", () => ({}));

class TestMoreInfoHost extends MoreInfoMixin(urlSyncMixin(HassBaseEl)) {}
class TestReloadHost extends urlSyncMixin(HassBaseEl) {}
class TestDialog extends HTMLElement {
  public dialogNext = true;
}

customElements.define("test-more-info-host", TestMoreInfoHost);
customElements.define("test-reload-host", TestReloadHost);
customElements.define("ha-more-info-dialog", TestDialog);
customElements.define("test-stream-dialog", class extends TestDialog {});

it.each([
  { action: "Close", redirect: false },
  { action: "Back", redirect: false },
  { action: "Close", redirect: true },
  { action: "Back", redirect: true },
])(
  "reloads the camera deep link after $action (default view redirect: $redirect)",
  async ({ action, redirect }) => {
    const host = new TestMoreInfoHost();
    const reload = new TestReloadHost();
    const { history, location } = window;
    const originalUrl = location.href;
    const originalState = history.state;
    const previousPage = "/lovelace/overview";
    const cameraUrl =
      "/lovelace/home?keep=1&more-info-entity-id=camera.front&more-info-view=info#section";

    try {
      history.replaceState(null, "", previousPage);
      await navigate(
        redirect ? "/lovelace?keep=1#section" : "/lovelace/home?keep=1#section"
      );
      document.body.append(host);
      await host.updateComplete;
      await vi.dynamicImportSettled();
      showMoreInfoDialog(host, { entityId: "camera.front" });
      const initialUrl = redirect ? cameraUrl.replace("/home", "") : cameraUrl;
      await vi.waitFor(() =>
        expect(location.href).toBe(location.origin + initialUrl)
      );
      if (redirect) {
        await navigate(cameraUrl, { replace: true, keepDialogs: true });
      }

      await showDialog(host, "test-stream-dialog", {}, () => Promise.resolve());
      expect(history.state).toEqual({ dialog: "test-stream-dialog" });
      if (action === "Back") {
        history.back();
      } else {
        const child =
          host.shadowRoot!.querySelector<HTMLElement>("test-stream-dialog")!;
        fireEvent(child, "dialog-closed", { dialog: child.localName });
      }
      await vi.waitFor(() =>
        expect(history.state).toEqual({
          dialog: "ha-more-info-dialog",
          refreshUrl: initialUrl,
        })
      );

      // A reload starts with an empty dialog stack and the same history entry.
      host.remove();
      await closeLastDialog();
      document.body.append(reload);
      await reload.updateComplete;
      await vi.waitFor(() => {
        expect(history.state).toEqual({
          from: previousPage,
          opensDialog: true,
        });
        expect(location.href).toBe(location.origin + initialUrl);
      });

      history.back();
      await vi.waitFor(() => expect(location.pathname).toBe(previousPage));
    } finally {
      host.remove();
      reload.remove();
      history.replaceState(originalState, "", originalUrl);
      await nextRender();
    }
  }
);
