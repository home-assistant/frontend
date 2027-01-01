import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ClusterConfigurationEvent,
  ClusterConfigurationStatus,
} from "../../../../../../src/data/zha";
import "../../../../../../src/panels/config/integrations/integration-panels/zha/dialog-zha-reconfigure-device";

describe("dialog-zha-reconfigure-device", () => {
  let dialog: HTMLElement;
  let receive: (message: ClusterConfigurationEvent) => void;

  const internals = () => dialog as unknown as Record<string, unknown>;

  beforeEach(async () => {
    dialog = document.createElement("dialog-zha-reconfigure-device");
    // Never appended, so no context arrives and `render()` does not run.
    Object.assign(internals(), {
      _api: {
        callWS: vi.fn(async () => [
          { id: 6, name: "On/Off", endpoint_id: 1, type: "in" },
        ]),
      },
      _connection: {
        connection: {
          subscribeMessage: vi.fn(async (callback: typeof receive) => {
            receive = callback;
            return vi.fn();
          }),
        },
      },
      _params: { device: { ieee: "00:11", name: "Plug" } },
    });
    await (internals()["_startReconfiguration"] as () => Promise<void>)();
  });

  it.each([
    ["SUCCESS", "finished"],
    ["UNSUPPORTED_ATTRIBUTE", "finished"],
    ["UNREPORTABLE_ATTRIBUTE", "finished"],
    ["FAILURE", "failed"],
    ["INVALID_VALUE", "failed"],
  ])("handles the reporting status %s as %s", (status, result) => {
    receive({
      type: "zha_channel_configure_reporting",
      zha_channel_msg_data: {
        cluster_id: 6,
        cluster_name: "On/Off",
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
    } as unknown as ClusterConfigurationEvent);
    receive({ type: "zha_channel_cfg_done" });

    expect(internals()["_status"]).toBe(result);
  });

  it("adds a cluster that the interview finds", () => {
    receive({
      type: "zha_channel_bind",
      zha_channel_msg_data: {
        cluster_id: 1794,
        cluster_name: "Metering",
        success: true,
      },
    });

    const statuses = internals()["_clusterConfigurationStatuses"] as Map<
      number,
      ClusterConfigurationStatus
    >;
    expect([...statuses.keys()]).toEqual([6, 1794]);
    expect(statuses.get(1794)).toMatchObject({
      cluster: { id: 1794, name: "Metering" },
      bindSuccess: true,
    });
  });
});
