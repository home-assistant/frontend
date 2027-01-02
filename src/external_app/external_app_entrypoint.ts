/*
All commands that do UI stuff need to be loaded from the app bundle as UI stuff
in core bundle slows things down and causes duplicate registration.

This is the entry point for providing external app stuff from app entrypoint.
*/

import type { HASSDomEvent } from "../common/dom/fire_event";
import { fireEvent } from "../common/dom/fire_event";
import { mainWindow } from "../common/dom/get_main_window";
import { navigate } from "../common/navigate";
import { showAutomationEditor } from "../data/automation";
import { getTopOpenDialogTag } from "../dialogs/make-dialog-manager";
import type { HomeAssistantMain } from "../layouts/home-assistant-main";
import {
  loadAddDeviceDialog,
  showMatterAddDeviceDialog,
} from "../panels/config/integrations/integration-panels/matter/show-dialog-add-matter-device";
import {
  isReloadingForUpdate,
  recoverFromStaleBuild,
} from "../util/recover-stale-build";
import type {
  EMIncomingMessageBarCodeScanAborted,
  EMIncomingMessageBarCodeScanResult,
  EMIncomingMessageCommands,
  EMIncomingMessageMatterAddDevice,
  ImprovDiscoveredDevice,
  MatterCommissionFinish,
  MatterSharedDevice,
  WebRtcStreamStopped,
} from "./external_messaging";

const barCodeListeners = new Set<
  (
    msg:
      EMIncomingMessageBarCodeScanResult | EMIncomingMessageBarCodeScanAborted
  ) => boolean
>();

const matterSharedDeviceListeners = new Set<
  (device: MatterSharedDevice) => boolean
>();

export const attachExternalToApp = (hassMainEl: HomeAssistantMain) => {
  window.addEventListener("haptic", (ev) =>
    hassMainEl.hass.auth.external!.fireMessage({
      type: "haptic",
      payload: { hapticType: ev.detail },
    })
  );

  hassMainEl.hass.auth.external!.addCommandHandler((msg) =>
    handleExternalMessage(hassMainEl, msg)
  );
};

export const addExternalBarCodeListener = (
  listener: (
    msg:
      EMIncomingMessageBarCodeScanResult | EMIncomingMessageBarCodeScanAborted
  ) => boolean
) => {
  barCodeListeners.add(listener);
  return () => {
    barCodeListeners.delete(listener);
  };
};

/** Lets the open Matter dialog take a shared device, by returning true. */
export const addExternalMatterSharedDeviceListener = (
  listener: (device: MatterSharedDevice) => boolean
) => {
  matterSharedDeviceListeners.add(listener);
  return () => {
    matterSharedDeviceListeners.delete(listener);
  };
};

// The app adds the device itself on an error, so only report success once the
// dialog is loaded. Without an answer it sends the device again once the
// frontend is loaded, so leave it to the new page when this one reloads.
const addMatterSharedDevice = async (
  hassMainEl: HomeAssistantMain,
  msg: EMIncomingMessageMatterAddDevice
): Promise<void> => {
  const bus = hassMainEl.hass.auth.external!;
  const receivedAt = Date.now();
  try {
    await loadAddDeviceDialog();
  } catch (err: any) {
    await recoverFromStaleBuild(err?.message);
    if (isReloadingForUpdate()) {
      return;
    }
    bus.fireMessage({
      id: msg.id,
      type: "result",
      success: false,
      error: { code: "not_loaded", message: "dialog failed to load" },
    });
    throw err;
  }

  if (isReloadingForUpdate()) {
    return;
  }

  const sharedDevice = { ...msg.payload };
  if (sharedDevice.remaining_seconds != null) {
    // The code kept aging while the dialog loaded.
    sharedDevice.remaining_seconds -= (Date.now() - receivedAt) / 1000;
  }

  const openDialog = getTopOpenDialogTag();
  if (!openDialog) {
    showMatterAddDeviceDialog(hassMainEl, { sharedDevice });
  } else if (
    openDialog !== "dialog-matter-add-device" ||
    ![...matterSharedDeviceListeners].some((listener) => listener(sharedDevice))
  ) {
    bus.fireMessage({
      id: msg.id,
      type: "result",
      success: false,
      error: { code: "not_allowed", message: "dialog open" },
    });
    return;
  }
  bus.fireMessage({
    id: msg.id,
    type: "result",
    success: true,
    result: null,
  });
};

export const handleExternalMessage = (
  hassMainEl: HomeAssistantMain,
  msg: EMIncomingMessageCommands
): boolean => {
  const bus = hassMainEl.hass.auth.external!;

  if (msg.command === "restart") {
    hassMainEl.hass.connection.reconnect(true);
  } else if (msg.command === "navigate") {
    navigate(msg.payload.path, msg.payload.options);
  } else if (msg.command === "notifications/show") {
    fireEvent(hassMainEl, "hass-show-notifications");
  } else if (msg.command === "sidebar/toggle") {
    if (mainWindow.history.state?.open) {
      bus.fireMessage({
        id: msg.id,
        type: "result",
        success: false,
        error: { code: "not_allowed", message: "dialog open" },
      });
      return true;
    }
    fireEvent(hassMainEl, "hass-toggle-menu");
  } else if (msg.command === "sidebar/show") {
    if (mainWindow.history.state?.open) {
      bus.fireMessage({
        id: msg.id,
        type: "result",
        success: false,
        error: { code: "not_allowed", message: "dialog open" },
      });
      return true;
    }
    fireEvent(hassMainEl, "hass-toggle-menu", { open: true });
  } else if (msg.command === "automation/editor/show") {
    showAutomationEditor(msg.payload?.config);
  } else if (msg.command === "improv/discovered_device") {
    fireEvent(window, "improv-discovered-device", msg.payload);
  } else if (msg.command === "improv/device_setup_done") {
    fireEvent(window, "improv-device-setup-done");
  } else if (msg.command === "matter/commission/finish") {
    fireEvent(window, "matter-commission-finish", msg.payload);
  } else if (msg.command === "matter/add_device") {
    addMatterSharedDevice(hassMainEl, msg);
    return true;
  } else if (msg.command === "bar_code/scan_result") {
    barCodeListeners.forEach((listener) => listener(msg));
  } else if (msg.command === "bar_code/aborted") {
    barCodeListeners.forEach((listener) => listener(msg));
  } else if (msg.command === "kiosk_mode/set") {
    fireEvent(window, "hass-kiosk-mode", { enable: msg.payload.enable });
  } else if (msg.command === "webrtc/stream/stopped") {
    fireEvent(window, "webrtc-stream-stopped", msg.payload);
  } else {
    return false;
  }

  bus.fireMessage({
    id: msg.id,
    type: "result",
    success: true,
    result: null,
  });

  return true;
};

declare global {
  interface HASSDomEvents {
    "improv-discovered-device": ImprovDiscoveredDevice;
    "improv-device-setup-done": undefined;
    "matter-commission-finish": MatterCommissionFinish;
    "webrtc-stream-stopped": WebRtcStreamStopped;
  }

  interface GlobalEventHandlersEventMap {
    "improv-discovered-device": HASSDomEvent<
      HASSDomEvents["improv-discovered-device"]
    >;
    "improv-device-setup-done": HASSDomEvent<
      HASSDomEvents["improv-device-setup-done"]
    >;
    "matter-commission-finish": HASSDomEvent<
      HASSDomEvents["matter-commission-finish"]
    >;
    "webrtc-stream-stopped": HASSDomEvent<
      HASSDomEvents["webrtc-stream-stopped"]
    >;
  }
}
