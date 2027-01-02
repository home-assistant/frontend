import { describe, expect, it, beforeEach, onTestFinished, vi } from "vitest";

import { fireEvent } from "../../src/common/dom/fire_event";
import { mainWindow } from "../../src/common/dom/get_main_window";
import { navigate } from "../../src/common/navigate";
import {
  handleExternalMessage,
  addExternalBarCodeListener,
  addExternalMatterSharedDeviceListener,
} from "../../src/external_app/external_app_entrypoint";
import { showAutomationEditor } from "../../src/data/automation";
import { getTopOpenDialogTag } from "../../src/dialogs/make-dialog-manager";
import {
  loadAddDeviceDialog,
  showMatterAddDeviceDialog,
} from "../../src/panels/config/integrations/integration-panels/matter/show-dialog-add-matter-device";
import {
  isReloadingForUpdate,
  recoverFromStaleBuild,
} from "../../src/util/recover-stale-build";
import type {
  EMIncomingMessageRestart,
  EMIncomingMessageNavigate,
  EMIncomingMessageShowNotifications,
  EMIncomingMessageToggleSidebar,
  EMIncomingMessageShowSidebar,
  EMIncomingMessageShowAutomationEditor,
  EMIncomingMessageImprovDeviceDiscovered,
  EMIncomingMessageImprovDeviceSetupDone,
  EMIncomingMessageBarCodeScanResult,
  EMIncomingMessageBarCodeScanAborted,
  EMIncomingMessageWebRtcStreamStopped,
  EMIncomingMessageMatterAddDevice,
} from "../../src/external_app/external_messaging";

vi.mock("../../src/common/dom/fire_event", () => ({
  fireEvent: vi.fn(),
}));
vi.mock("../../src/common/navigate", () => ({
  navigate: vi.fn(),
}));
vi.mock("../../src/data/automation", () => ({
  showAutomationEditor: vi.fn(),
}));

vi.mock("../../src/dialogs/make-dialog-manager", () => ({
  getTopOpenDialogTag: vi.fn(),
}));
vi.mock(
  "../../src/panels/config/integrations/integration-panels/matter/show-dialog-add-matter-device",
  () => ({
    loadAddDeviceDialog: vi.fn(async () => undefined),
    showMatterAddDeviceDialog: vi.fn(),
  })
);
vi.mock("../../src/util/recover-stale-build", () => ({
  isReloadingForUpdate: vi.fn(() => false),
  recoverFromStaleBuild: vi.fn(() => false),
}));

describe("handleExternalMessage", () => {
  let hassMainEl: any;
  let fireMessage: any;
  let reconnect: any;

  beforeEach(() => {
    fireMessage = vi.fn();
    reconnect = vi.fn();
    hassMainEl = {
      hass: {
        auth: {
          external: {
            fireMessage,
          },
        },
        connection: {
          reconnect,
        },
      },
    };
    vi.clearAllMocks();
  });

  it("handles restart command", () => {
    const msg: EMIncomingMessageRestart = {
      type: "command",
      command: "restart",
      id: 1,
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(reconnect).toHaveBeenCalledWith(true);
    expect(fireMessage).toHaveBeenCalledWith({
      id: 1,
      type: "result",
      success: true,
      result: null,
    });
    expect(result).toBe(true);
  });

  it("handles navigate command", () => {
    const msg: EMIncomingMessageNavigate = {
      type: "command",
      command: "navigate",
      id: 2,
      payload: { path: "/test", options: { replace: true } },
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(navigate).toHaveBeenCalledWith("/test", { replace: true });
    expect(fireMessage).toHaveBeenCalledWith({
      id: 2,
      type: "result",
      success: true,
      result: null,
    });
    expect(result).toBe(true);
  });

  it("handles notifications/show command", () => {
    const msg: EMIncomingMessageShowNotifications = {
      type: "command",
      command: "notifications/show",
      id: 3,
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(fireEvent).toHaveBeenCalledWith(
      hassMainEl,
      "hass-show-notifications"
    );
    expect(fireMessage).toHaveBeenCalledWith({
      id: 3,
      type: "result",
      success: true,
      result: null,
    });
    expect(result).toBe(true);
  });

  it("handles sidebar/toggle command when dialog is open", () => {
    vi.spyOn(mainWindow.history, "state", "get").mockReturnValue({
      open: true,
    });
    const msg: EMIncomingMessageToggleSidebar = {
      type: "command",
      command: "sidebar/toggle",
      id: 4,
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(fireEvent).not.toHaveBeenCalled();
    expect(fireMessage).toHaveBeenCalledWith({
      id: 4,
      type: "result",
      success: false,
      error: { code: "not_allowed", message: "dialog open" },
    });
    expect(result).toBe(true);
  });

  it("handles sidebar/toggle command when dialog is not open", () => {
    vi.spyOn(mainWindow.history, "state", "get").mockReturnValue({
      open: false,
    });
    const msg: EMIncomingMessageToggleSidebar = {
      type: "command",
      command: "sidebar/toggle",
      id: 5,
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(fireEvent).toHaveBeenCalledWith(hassMainEl, "hass-toggle-menu");
    expect(fireMessage).toHaveBeenCalledWith({
      id: 5,
      type: "result",
      success: true,
      result: null,
    });
    expect(result).toBe(true);
  });

  it("handles sidebar/show command when dialog is open", () => {
    vi.spyOn(mainWindow.history, "state", "get").mockReturnValue({
      open: true,
    });
    const msg: EMIncomingMessageShowSidebar = {
      type: "command",
      command: "sidebar/show",
      id: 6,
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(fireEvent).not.toHaveBeenCalled();
    expect(fireMessage).toHaveBeenCalledWith({
      id: 6,
      type: "result",
      success: false,
      error: { code: "not_allowed", message: "dialog open" },
    });
    expect(result).toBe(true);
  });

  it("handles sidebar/show command when dialog is not open", () => {
    vi.spyOn(mainWindow.history, "state", "get").mockReturnValue({
      open: false,
    });
    const msg: EMIncomingMessageShowSidebar = {
      type: "command",
      command: "sidebar/show",
      id: 7,
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(fireEvent).toHaveBeenCalledWith(hassMainEl, "hass-toggle-menu", {
      open: true,
    });
    expect(fireMessage).toHaveBeenCalledWith({
      id: 7,
      type: "result",
      success: true,
      result: null,
    });
    expect(result).toBe(true);
  });

  it("handles automation/editor/show command", () => {
    const msg: EMIncomingMessageShowAutomationEditor = {
      type: "command",
      command: "automation/editor/show",
      id: 8,
      payload: { config: { id: "42" } },
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(showAutomationEditor).toHaveBeenCalledWith({ id: "42" });
    expect(fireMessage).toHaveBeenCalledWith({
      id: 8,
      type: "result",
      success: true,
      result: null,
    });
    expect(result).toBe(true);
  });

  it("handles improv/discovered_device command", () => {
    const msg: EMIncomingMessageImprovDeviceDiscovered = {
      type: "command",
      command: "improv/discovered_device",
      id: 9,
      payload: { name: "helloworld" },
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(fireEvent).toHaveBeenCalledWith(window, "improv-discovered-device", {
      name: "helloworld",
    });
    expect(fireMessage).toHaveBeenCalledWith({
      id: 9,
      type: "result",
      success: true,
      result: null,
    });
    expect(result).toBe(true);
  });

  it("handles improv/device_setup_done command", () => {
    const msg: EMIncomingMessageImprovDeviceSetupDone = {
      type: "command",
      command: "improv/device_setup_done",
      id: 10,
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(fireEvent).toHaveBeenCalledWith(window, "improv-device-setup-done");
    expect(fireMessage).toHaveBeenCalledWith({
      id: 10,
      type: "result",
      success: true,
      result: null,
    });
    expect(result).toBe(true);
  });

  it("handles bar_code/scan_result command and notifies listeners", () => {
    const listener = vi.fn();
    addExternalBarCodeListener(listener);
    const msg: EMIncomingMessageBarCodeScanResult = {
      type: "command",
      command: "bar_code/scan_result",
      id: 11,
      payload: { rawValue: "123456789", format: "aztec" },
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(listener).toHaveBeenCalledWith(msg);
    expect(fireMessage).toHaveBeenCalledWith({
      id: 11,
      type: "result",
      success: true,
      result: null,
    });
    expect(result).toBe(true);
  });

  it("handles bar_code/aborted command and notifies listeners", () => {
    const listener = vi.fn();
    addExternalBarCodeListener(listener);
    const msg: EMIncomingMessageBarCodeScanAborted = {
      type: "command",
      command: "bar_code/aborted",
      id: 12,
      payload: { reason: "canceled" },
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(listener).toHaveBeenCalledWith(msg);
    expect(fireMessage).toHaveBeenCalledWith({
      id: 12,
      type: "result",
      success: true,
      result: null,
    });
    expect(result).toBe(true);
  });

  // The app adds the device itself on an error, so the result has to match
  // whether the frontend took the device.
  it.each([
    { dialog: undefined, takes: false, shows: true, success: true },
    { dialog: "dialog-other", takes: true, shows: false, success: false },
    {
      dialog: "dialog-matter-add-device",
      takes: true,
      shows: false,
      success: true,
    },
    {
      dialog: "dialog-matter-add-device",
      takes: false,
      shows: false,
      success: false,
    },
  ])(
    "handles matter/add_device command with $dialog open that takes it: $takes",
    async ({ dialog, takes, shows, success }) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      onTestFinished(() => {
        vi.useRealTimers();
      });
      vi.mocked(loadAddDeviceDialog).mockImplementationOnce(async () => {
        vi.setSystemTime(Date.now() + 20_000);
        return {} as Awaited<ReturnType<typeof loadAddDeviceDialog>>;
      });
      vi.mocked(getTopOpenDialogTag).mockReturnValue(dialog);
      const listener = vi.fn(() => takes);
      const unsub = addExternalMatterSharedDeviceListener(listener);
      // The 20 seconds the dialog took to load are gone.
      const sharedDevice = { code: "34970112332", remaining_seconds: 150 };
      const msg: EMIncomingMessageMatterAddDevice = {
        type: "command",
        command: "matter/add_device",
        id: 14,
        payload: { code: "34970112332", remaining_seconds: 170 },
      };
      expect(handleExternalMessage(hassMainEl, msg)).toBe(true);
      expect(fireMessage).not.toHaveBeenCalled();
      // Not vi.waitFor, which moves the fake clock.
      await new Promise((resolve) => {
        setTimeout(resolve);
      });
      unsub();
      expect(vi.mocked(showMatterAddDeviceDialog).mock.calls).toEqual(
        shows ? [[hassMainEl, { sharedDevice }]] : []
      );
      if (takes && dialog === "dialog-matter-add-device") {
        expect(listener).toHaveBeenCalledExactlyOnceWith(sharedDevice);
      }
      expect(fireMessage).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ id: 14, type: "result", success })
      );
    }
  );

  // The app sends the device again to the reloaded page
  it.each([true, false])(
    "leaves matter/add_device unanswered when the page is about to reload, dialog loaded: %s",
    async (loaded) => {
      vi.mocked(isReloadingForUpdate).mockReturnValue(true);
      onTestFinished(() => {
        vi.mocked(isReloadingForUpdate).mockReturnValue(false);
      });
      vi.mocked(getTopOpenDialogTag).mockReturnValue(undefined);
      const message = "Failed to fetch dynamically imported module";
      if (!loaded) {
        vi.mocked(loadAddDeviceDialog).mockRejectedValueOnce(
          new Error(message)
        );
      }

      handleExternalMessage(hassMainEl, {
        type: "command",
        command: "matter/add_device",
        id: 16,
        payload: { code: "34970112332" },
      });
      await new Promise((resolve) => {
        setTimeout(resolve);
      });

      expect(isReloadingForUpdate).toHaveBeenCalled();
      expect(vi.mocked(recoverFromStaleBuild).mock.calls).toEqual(
        loaded ? [] : [[message]]
      );
      expect(showMatterAddDeviceDialog).not.toHaveBeenCalled();
      expect(fireMessage).not.toHaveBeenCalled();
    }
  );

  it("refuses matter/add_device when the dialog fails to load", async () => {
    const error = new Error("Failed to fetch dynamically imported module");
    vi.mocked(loadAddDeviceDialog).mockRejectedValueOnce(error);
    vi.mocked(getTopOpenDialogTag).mockReturnValue(undefined);
    // Unhandled rejections are logged.
    const unhandled = new Promise((resolve) => {
      const listeners = process.listeners("unhandledRejection");
      process.removeAllListeners("unhandledRejection");
      process.once("unhandledRejection", (reason) => {
        listeners.forEach((l) => process.on("unhandledRejection", l));
        resolve(reason);
      });
    });

    handleExternalMessage(hassMainEl, {
      type: "command",
      command: "matter/add_device",
      id: 15,
      payload: { code: "34970112332" },
    });

    expect(await unhandled).toBe(error);
    expect(showMatterAddDeviceDialog).not.toHaveBeenCalled();
    expect(fireMessage).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 15, type: "result", success: false })
    );
  });

  it("handles webrtc/stream/stopped command", () => {
    const msg: EMIncomingMessageWebRtcStreamStopped = {
      type: "command",
      command: "webrtc/stream/stopped",
      id: 13,
      payload: {
        session_id: "abc",
        code: "connection_failed",
        message: "Connection lost",
      },
    };
    const result = handleExternalMessage(hassMainEl, msg);
    expect(fireEvent).toHaveBeenCalledWith(window, "webrtc-stream-stopped", {
      session_id: "abc",
      code: "connection_failed",
      message: "Connection lost",
    });
    expect(fireMessage).toHaveBeenCalledWith({
      id: 13,
      type: "result",
      success: true,
      result: null,
    });
    expect(result).toBe(true);
  });
});
