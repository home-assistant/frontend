import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type { DeviceRegistryEntry } from "../../../../../../src/data/device/device_registry";
import type * as MatterData from "../../../../../../src/data/matter";
import type { MatterCommissionResult } from "../../../../../../src/data/matter";

const commissionMatterDevice = vi.fn();
const watchForNewMatterDevice = vi.fn();
const navigate = vi.fn();

vi.mock("../../../../../../src/common/navigate", () => ({
  navigate: (...args: unknown[]) => navigate(...args),
  setRefreshUrl: vi.fn(),
}));

vi.mock("../../../../../../src/data/matter", async (importOriginal) => ({
  ...(await importOriginal<typeof MatterData>()),
  commissionMatterDevice: (...args: unknown[]) =>
    commissionMatterDevice(...args),
  watchForNewMatterDevice: (...args: unknown[]) =>
    watchForNewMatterDevice(...args),
}));

await import("../../../../../../src/panels/config/integrations/integration-panels/matter/dialog-matter-add-device");

const device = (id: string) => ({ id }) as DeviceRegistryEntry;

describe("dialog-matter-add-device", () => {
  let dialog: HTMLElement;
  let unsubscribe: ReturnType<typeof vi.fn>;

  // As in dialog-matter-open-commissioning-window.test.ts: the flow only shows in private state.
  const internals = () => dialog as unknown as Record<string, unknown>;
  const startWatching = () => (internals()["_startWatching"] as () => void)();
  const addDevice = () => (internals()["_addDevice"] as () => Promise<void>)();
  const close = () => (internals()["_dialogClosed"] as () => void)();
  const setDevices = (devices: Record<string, DeviceRegistryEntry>) => {
    internals()["_devices"] = devices;
    (internals()["updated"] as (changed: Map<string, unknown>) => void)(
      new Map([["_devices", undefined]])
    );
  };

  const pendingCommission = () => {
    let settle!: {
      resolve: (result: MatterCommissionResult | null) => void;
      reject: (error: Error) => void;
    };
    commissionMatterDevice.mockReturnValue(
      new Promise<MatterCommissionResult | null>((resolve, reject) => {
        settle = { resolve, reject };
      })
    );
    return settle;
  };

  beforeEach(() => {
    commissionMatterDevice.mockReset();
    watchForNewMatterDevice.mockReset();
    navigate.mockReset();
    unsubscribe = vi.fn();
    watchForNewMatterDevice.mockReturnValue(unsubscribe);
    dialog = document.createElement("dialog-matter-add-device");
    // Never appended, so no context arrives and `render()` does not run.
    Object.assign(internals(), {
      _api: { callWS: vi.fn() },
      _connection: { connection: {} },
      _devices: { existing: device("existing") },
      _entities: {},
      _hassConfig: { auth: {} },
      _pairingCode: "12345678",
      _step: "generic",
    });
    // The localize consumer only takes a value from its context.
    Object.defineProperty(dialog, "_localize", {
      value: (key: string) => key,
    });
    startWatching();
  });

  it("shows the device core reported, without watching the registry for one", async () => {
    const commission = pendingCommission();
    const added = addDevice();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(internals()["_step"]).toBe("commissioning");

    setDevices({
      existing: device("existing"),
      other: device("other"),
      commissioned: device("commissioned"),
    });
    commission.resolve({ node_id: 5, device_id: "commissioned" });
    await added;

    expect(internals()["_newDevice"]).toEqual(device("commissioned"));
    expect(internals()["_deviceExisted"]).toBe(false);
    expect(internals()["_step"]).toBe("device_added");
    expect(watchForNewMatterDevice).toHaveBeenCalledOnce();
  });

  it("keeps the spinner until the device core reported is loaded", async () => {
    const commission = pendingCommission();
    const added = addDevice();
    commission.resolve({ node_id: 5, device_id: "commissioned" });
    await added;

    expect(internals()["_newDevice"]).toBeUndefined();
    expect(internals()["_step"]).toBe("commissioning");

    setDevices({
      existing: device("existing"),
      commissioned: device("commissioned"),
    });

    expect(internals()["_newDevice"]).toEqual(device("commissioned"));
    expect(internals()["_step"]).toBe("device_added");
  });

  it("knows a device that existed, as core merges a recommissioned node", async () => {
    const commission = pendingCommission();
    const added = addDevice();
    commission.resolve({ node_id: 5, device_id: "existing" });
    await added;

    expect(internals()["_newDevice"]).toEqual(device("existing"));
    expect(internals()["_deviceExisted"]).toBe(true);
    expect(internals()["_step"]).toBe("device_added");
  });

  it.each([
    ["a null device", { node_id: 5, device_id: null }],
    ["no result", null],
  ])(
    "closes and lists the Matter devices when core reported %s",
    async (_name, result) => {
      internals()["_open"] = true;
      const commission = pendingCommission();
      const added = addDevice();
      commission.resolve(result);
      await added;

      expect(internals()["_open"]).toBe(false);
      expect(internals()["_newDevice"]).toBeUndefined();
      expect(navigate).toHaveBeenCalledExactlyOnceWith(
        "/config/devices/dashboard?historyBack=1&domain=matter"
      );
      expect(watchForNewMatterDevice).toHaveBeenCalledOnce();
    }
  );

  it("returns to the step and watches the registry again when commissioning failed", async () => {
    const commission = pendingCommission();
    const added = addDevice();
    commission.reject(new Error("failed"));
    await added;

    expect(internals()["_step"]).toBe("generic");
    expect(watchForNewMatterDevice).toHaveBeenCalledTimes(2);
  });

  it("drops the answer to a commissioning of an earlier open", async () => {
    const commission = pendingCommission();
    const added = addDevice();
    close();
    setDevices({ commissioned: device("commissioned") });
    commission.resolve({ node_id: 5, device_id: "commissioned" });
    await added;

    expect(internals()["_newDevice"]).toBeUndefined();
    expect(internals()["_step"]).toBe("main");
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    ["google_home", true],
    ["shared", true],
    ["new", false],
    ["commissioning", false],
    ["device_added", false],
  ])("on the %s step, takes a shared device: %s", (step, takes) => {
    internals()["_step"] = step;
    const take = internals()["_takeSharedDevice"] as (d: {
      code: string;
    }) => boolean;

    expect(take({ code: "34970112332" })).toBe(takes);
    expect(internals()["_step"]).toBe(takes ? "shared" : step);
    expect(internals()["_pairingCode"]).toBe(
      takes ? "34970112332" : "12345678"
    );
  });

  it("ignores other new devices while a shared device waits, also after a failure", async () => {
    const take = internals()["_takeSharedDevice"] as (d: {
      code: string;
    }) => boolean;
    take({ code: "34970112332" });
    expect(unsubscribe).toHaveBeenCalledOnce();

    const commission = pendingCommission();
    const added = addDevice();
    commission.reject(new Error("failed"));
    await added;

    expect(internals()["_step"]).toBe("shared");
    expect(watchForNewMatterDevice).toHaveBeenCalledOnce();
  });

  it("blocks automatic reloads while it is open", () => {
    expect(internals()["_blocksReload"]).toBe(false);

    (dialog as unknown as { showDialog: (params: object) => void }).showDialog(
      {}
    );
    expect(internals()["_blocksReload"]).toBe(true);

    close();
    expect(internals()["_blocksReload"]).toBe(false);
  });

  it.each([
    { remaining: null, expired: false },
    { remaining: undefined, expired: false },
    { remaining: 0, expired: true },
  ])(
    "expires the code when $remaining seconds remain: $expired",
    ({ remaining, expired }) => {
      vi.useFakeTimers();
      onTestFinished(() => {
        vi.useRealTimers();
      });
      (
        internals()["_confirmSharedDevice"] as (device: {
          code: string;
          remaining_seconds?: number | null;
        }) => void
      )({ code: "34970112332", remaining_seconds: remaining });
      vi.advanceTimersByTime(1000);

      expect(internals()["_codeExpired"]).toBe(expired);
    }
  );

  it("does not watch the registry when opened with a shared device", () => {
    close();
    (internals()["_stopWatching"] as () => void)();
    watchForNewMatterDevice.mockClear();

    (
      internals()["showDialog"] as (params: {
        sharedDevice: { code: string };
      }) => void
    ).call(dialog, { sharedDevice: { code: "34970112332" } });
    startWatching();

    expect(internals()["_step"]).toBe("shared");
    expect(watchForNewMatterDevice).not.toHaveBeenCalled();
  });
});
