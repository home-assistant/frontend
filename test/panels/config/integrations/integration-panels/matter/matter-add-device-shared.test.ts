import { render } from "lit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../../../../../src/panels/config/integrations/integration-panels/matter/matter-add-device/matter-add-device-shared";

describe("matter-add-device-shared", () => {
  const callWS = vi.fn();
  let element: HTMLElementTagNameMap["matter-add-device-shared"];

  // Never appended, so no context arrives and `render()` does not run.
  const internals = () => element as unknown as Record<string, unknown>;
  const setVendorId = async (vendorId?: number) => {
    element.vendorId = vendorId;
    (internals()["willUpdate"] as (changed: Map<string, unknown>) => void)(
      new Map([["vendorId", undefined]])
    );
    await Promise.resolve();
  };

  beforeEach(() => {
    callWS.mockReset();
    element = document.createElement("matter-add-device-shared");
    Object.assign(internals(), { _api: { callWS } });
  });

  it("looks up the name of the vendor", async () => {
    callWS.mockResolvedValue({ vendor_name: "IKEA of Sweden" });
    await setVendorId(4476);

    expect(callWS).toHaveBeenCalledExactlyOnceWith({
      type: "matter/vendor_name",
      vendor_id: 4476,
    });
    await vi.waitFor(() =>
      expect(internals()["_vendorName"]).toBe("IKEA of Sweden")
    );
  });

  it("does not look up a missing vendor", async () => {
    await setVendorId(undefined);

    expect(callWS).not.toHaveBeenCalled();
  });

  it.each([
    ["is unknown", () => Promise.resolve({ vendor_name: null })],
    ["cannot be looked up", () => Promise.reject(new Error("unknown_command"))],
  ])("shows no vendor when it %s", async (_reason, reply) => {
    callWS.mockImplementation(reply);
    await setVendorId(4476);
    await new Promise((resolve) => {
      setTimeout(resolve);
    });

    expect(internals()["_vendorName"]).toBeUndefined();
  });

  it.each([true, false])(
    "says the device is ready unless the code expired: %s",
    (expired) => {
      Object.defineProperty(element, "_localize", {
        value: (key: string) => key,
      });
      element.expired = expired;
      const container = document.createElement("div");
      render(element.render(), container);

      expect(container.querySelector(".ready") === null).toBe(expired);
      expect(container.querySelector("ha-alert") !== null).toBe(expired);
    }
  );

  it("ignores the name of a vendor that was replaced meanwhile", async () => {
    let resolveFirst!: (result: { vendor_name: string }) => void;
    callWS.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve;
      })
    );
    callWS.mockResolvedValueOnce({ vendor_name: "Second" });
    await setVendorId(1);
    await setVendorId(2);
    resolveFirst({ vendor_name: "First" });
    await new Promise((resolve) => {
      setTimeout(resolve);
    });

    expect(internals()["_vendorName"]).toBe("Second");
  });
});
