import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DeviceRegistryEntry } from "../../../../../../src/data/device/device_registry";
import type { MatterCommissionResult } from "../../../../../../src/data/matter";

const navigate = vi.fn();

vi.mock("../../../../../../src/common/navigate", () => ({
  navigate: (...args: unknown[]) => navigate(...args),
}));

await import("../../../../../../src/panels/config/integrations/integration-panels/matter/matter-options-page");

describe("matter-options-page", () => {
  let page: HTMLElement;

  // As in dialog-matter-add-device.test.ts: the flow only shows in private state.
  const internals = () => page as unknown as Record<string, unknown>;
  const commissionAndRedirect = (
    commission: () => Promise<MatterCommissionResult | null>
  ) =>
    (
      internals()["_commissionAndRedirect"] as (
        commission: () => Promise<MatterCommissionResult | null>
      ) => Promise<void>
    )(commission);
  const leave = () =>
    (
      page as unknown as { disconnectedCallback: () => void }
    ).disconnectedCallback();
  const setDevices = (ids: string[]) => {
    internals()["_devices"] = Object.fromEntries(
      ids.map((id) => [id, { id } as DeviceRegistryEntry])
    );
    (internals()["updated"] as (changed: Map<string, unknown>) => void)(
      new Map([["_devices", undefined]])
    );
  };

  beforeEach(() => {
    navigate.mockReset();
    page = document.createElement("matter-options-page");
  });

  const commissioned = async (): Promise<MatterCommissionResult> => ({
    node_id: 5,
    device_id: "commissioned",
  });

  it("navigates to the device core reported", async () => {
    setDevices(["existing", "commissioned"]);
    await commissionAndRedirect(commissioned);

    expect(navigate).toHaveBeenCalledExactlyOnceWith(
      "/config/devices/device/commissioned"
    );
  });

  it("navigates once the device core reported is loaded", async () => {
    setDevices(["existing"]);
    await commissionAndRedirect(commissioned);
    setDevices(["existing", "other"]);

    expect(navigate).not.toHaveBeenCalled();

    setDevices(["existing", "other", "commissioned"]);
    setDevices(["existing", "other", "commissioned"]);

    expect(navigate).toHaveBeenCalledExactlyOnceWith(
      "/config/devices/device/commissioned"
    );
  });

  it("does not navigate for a device loaded after the page was left", async () => {
    await commissionAndRedirect(commissioned);
    leave();
    setDevices(["commissioned"]);

    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    ["a device", commissioned],
    ["no device", async () => null],
    [
      "a failure",
      async () => {
        throw new Error("Failed to commission");
      },
    ],
  ])(
    "drops %s core reported after the page was left and shown again",
    async (_name, answer) => {
      setDevices(["commissioned"]);
      let settle!: () => void;
      const pending = new Promise<void>((resolve) => {
        settle = resolve;
      });
      const done = commissionAndRedirect(async () => {
        await pending;
        return answer();
      });
      leave();
      settle();
      await done;

      expect(navigate).not.toHaveBeenCalled();
      expect(internals()["_error"]).toBeUndefined();
    }
  );

  it.each([
    ["a null device", { node_id: 5, device_id: null }],
    ["no result", null],
  ])(
    "lists the Matter devices when core reported %s",
    async (_name, result) => {
      await commissionAndRedirect(async () => result);

      expect(navigate).toHaveBeenCalledExactlyOnceWith(
        "/config/devices/dashboard?historyBack=1&domain=matter"
      );
      expect(internals()["_error"]).toBeUndefined();
    }
  );

  it("stops a registry watch left by the app's flow before asking core", async () => {
    const unsubscribe = vi.fn();
    internals()["_unsub"] = unsubscribe;
    const commission = vi.fn(async () => {
      expect(unsubscribe).toHaveBeenCalledOnce();
      throw new Error("Failed to commission");
    });

    await commissionAndRedirect(commission);

    expect(commission).toHaveBeenCalledOnce();
    expect(internals()["_unsub"]).toBeUndefined();
    expect(internals()["_error"]).toBe("Failed to commission");
    expect(navigate).not.toHaveBeenCalled();
  });
});
