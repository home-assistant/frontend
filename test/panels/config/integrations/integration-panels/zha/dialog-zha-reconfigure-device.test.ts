import type { Connection } from "home-assistant-js-websocket";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ClusterConfigurationEvent } from "../../../../../../src/data/zha";
import "../../../../../../src/panels/config/integrations/integration-panels/zha/dialog-zha-reconfigure-device";

vi.mock("../../../../../../src/components/ha-button", () => ({}));
vi.mock("../../../../../../src/components/ha-dialog", () => ({}));
vi.mock("../../../../../../src/components/ha-dialog-footer", () => ({}));
vi.mock("../../../../../../src/components/ha-spinner", () => ({}));
vi.mock("../../../../../../src/components/ha-svg-icon", () => ({}));
vi.mock("../../../../../../src/components/ha-tooltip", () => ({}));

const PREFIX = "ui.dialogs.zha_reconfigure_device";

let dialog: HTMLElementTagNameMap["dialog-zha-reconfigure-device"];

const startReconfiguration = async () => {
  let sendMessage!: (message: ClusterConfigurationEvent) => void;
  const connection = {
    subscribeMessage: vi.fn(async (callback: typeof sendMessage) => {
      sendMessage = callback;
      return vi.fn();
    }),
  } as unknown as Connection;

  dialog = document.createElement("dialog-zha-reconfigure-device");
  Object.assign(dialog, {
    _localize: { localize: (key: string) => key },
    _api: {
      callWS: vi.fn(async () => [
        { id: 6, name: "On/Off", endpoint_id: 1, type: "in" },
      ]),
    },
    _connection: { connection },
  });
  document.body.append(dialog);
  dialog.showDialog({ device: { ieee: "00:11", name: "Plug" } } as Parameters<
    typeof dialog.showDialog
  >[0]);
  await dialog.updateComplete;
  dialog
    .shadowRoot!.querySelector<HTMLElement>("ha-button[slot=primaryAction]")!
    .click();
  await vi.waitFor(() =>
    expect(connection.subscribeMessage).toHaveBeenCalled()
  );

  return async (message: ClusterConfigurationEvent) => {
    sendMessage(message);
    await dialog.updateComplete;
  };
};

const reporting = (clusterId: number, clusterName: string, status: string) =>
  ({
    type: "zha_channel_configure_reporting",
    zha_channel_msg_data: {
      cluster_id: clusterId,
      cluster_name: clusterName,
      attributes: {
        on_off: {
          id: 0,
          name: "on_off",
          status,
          min: 0,
          max: 900,
          change: 1,
        },
      },
    },
  }) as unknown as ClusterConfigurationEvent;

const text = () => dialog.shadowRoot!.textContent;

afterEach(() => {
  dialog.remove();
});

describe("dialog-zha-reconfigure-device", () => {
  it.each([
    ["SUCCESS", "configuration_complete"],
    ["FAILURE", "configuration_failed"],
    ["UNSUPPORTED_ATTRIBUTE", "configuration_failed"],
    ["UNREPORTABLE_ATTRIBUTE", "configuration_failed"],
  ])("reports the result when reporting ends with %s", async (status, key) => {
    const send = await startReconfiguration();

    await send(reporting(6, "On/Off", status));
    await send({ type: "zha_channel_cfg_done" });

    expect(text()).toContain(`${PREFIX}.${key}`);
  });

  it("shows a cluster that the interview adds", async () => {
    const send = await startReconfiguration();

    await send({
      type: "zha_channel_bind",
      zha_channel_msg_data: {
        cluster_id: 1794,
        cluster_name: "Metering",
        success: true,
      },
    });
    await send({ type: "zha_channel_cfg_done" });
    dialog
      .shadowRoot!.querySelector<HTMLElement>(
        "ha-button[slot=secondaryAction]"
      )!
      .click();
    await dialog.updateComplete;

    expect(text()).toContain(`${PREFIX}.configuration_complete`);
    expect(text()).toContain("Metering");
  });
});
