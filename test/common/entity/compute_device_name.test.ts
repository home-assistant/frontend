import { describe, expect, it, vi } from "vitest";
import {
  computeDeviceName,
  computeDeviceNameDisplay,
  getDuplicatedDeviceNames,
} from "../../../src/common/entity/compute_device_name";
import { mockDevice } from "./context/context-mock";

describe("computeDeviceName", () => {
  it("returns name_by_user if present", () => {
    expect(
      computeDeviceName({
        name_by_user: "User Name",
        name: "Device Name",
      } as any)
    ).toBe("User Name");
  });

  it("returns name if name_by_user is not present", () => {
    expect(computeDeviceName({ name: "Device Name" } as any)).toBe(
      "Device Name"
    );
    expect(
      computeDeviceName({ name_by_user: "", name: "Device Name" } as any)
    ).toBe("Device Name");
  });

  it("returns undefined if neither name_by_user nor name is present", () => {
    expect(computeDeviceName({} as any)).toBeUndefined();
  });

  it("trims whitespace", () => {
    expect(computeDeviceName({ name_by_user: "  User Name  " } as any)).toBe(
      "User Name"
    );
  });
});

describe("computeDeviceNameDisplay", () => {
  const hass = {
    localize: vi.fn((key, params) => {
      if (key === "ui.panel.config.devices.unnamed_device") {
        return `Unnamed (${params?.type})`;
      }
      if (key.startsWith("ui.panel.config.devices.type.")) {
        return key.split(".").pop();
      }
      return key;
    }),
  } as any;

  it("returns device name if present", () => {
    expect(
      computeDeviceNameDisplay({ name: "Device" } as any, hass.localize)
    ).toBe("Device");
  });

  it.each([10, 0])("displays numeric device name %i", (name) => {
    // @ts-expect-error The registry can return a number despite the string type.
    const device = mockDevice({ name, name_by_user: null });
    expect(computeDeviceNameDisplay(device, hass.localize)).toBe(String(name));
  });

  it("returns localized unnamed device if no name", () => {
    expect(
      computeDeviceNameDisplay({ entry_type: "router" } as any, hass.localize)
    ).toBe("Unnamed (router)");
  });
});

describe("getDuplicatedDeviceNames", () => {
  it("returns a set of duplicated device names", () => {
    const devices: any = {
      a: { name: "Device" },
      b: { name: "Device" },
      c: { name: "Unique" },
    };
    const result = getDuplicatedDeviceNames(devices);
    expect(result.has("Device")).toBe(true);
    expect(result.has("Unique")).toBe(false);
  });

  it("returns empty set if no duplicates", () => {
    const devices = {
      a: { name: "A" },
      b: { name: "B" },
    };
    expect(getDuplicatedDeviceNames(devices as any).size).toBe(0);
  });
});
