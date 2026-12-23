import { describe, expect, it } from "vitest";
import type { ZHADevice } from "../../../../../src/data/zha";
import { ZHADeviceType } from "../../../../../src/data/zha";
import type { DeviceReadings } from "../../../../../src/panels/config/integrations/integration-panels/zha/network-health";
import {
  attentionCount,
  countBands,
  findings,
  isSetupUnfinished,
  lastSeenAt,
  linkQuality,
  managedDevices,
  neighborLinkQualities,
  parentByIeee,
  powerSource,
  signalBand,
  sortByArea,
  staleChildCount,
  servedDevices,
  staleChildren,
} from "../../../../../src/panels/config/integrations/integration-panels/zha/network-health";

const NOW = new Date("2026-01-01T12:00:00Z").getTime();

const minutesAgo = (minutes: number) =>
  new Date(NOW - minutes * 60000).toISOString();

const device = (overrides: Partial<ZHADevice> & { ieee: string }): ZHADevice =>
  ({
    available: true,
    name: overrides.ieee,
    nwk: 0,
    lqi: 200,
    rssi: "-50",
    last_seen: minutesAgo(1),
    manufacturer: "ACME",
    model: "Model",
    quirk_applied: false,
    quirk_class: "",
    entities: [{ entity_id: "sensor.test" }],
    manufacturer_code: 0,
    device_reg_id: overrides.ieee,
    device_type: ZHADeviceType.EndDevice,
    active_coordinator: false,
    signature: {},
    neighbors: [],
    routes: [],
    ...overrides,
  }) as ZHADevice;

const noReadings: DeviceReadings = {
  batteryLevel: () => null,
  isDisabled: () => false,
  hasRegisteredEntities: () => false,
};

describe("signalBand", () => {
  it("reads the link quality in three steps", () => {
    expect(signalBand(device({ ieee: "a", lqi: 200 }))).toBe("strong");
    expect(signalBand(device({ ieee: "b", lqi: 45 }))).toBe("fair");
    expect(signalBand(device({ ieee: "c", lqi: 12 }))).toBe("weak");
  });

  it("puts the thresholds themselves in the better band", () => {
    expect(signalBand(device({ ieee: "a", lqi: 60 }))).toBe("strong");
    expect(signalBand(device({ ieee: "b", lqi: 59 }))).toBe("fair");
    expect(signalBand(device({ ieee: "c", lqi: 30 }))).toBe("fair");
    expect(signalBand(device({ ieee: "d", lqi: 29 }))).toBe("weak");
  });

  it("does not guess when there is no reading", () => {
    expect(signalBand(device({ ieee: "a", lqi: null as any }))).toBe("unknown");
    expect(signalBand(device({ ieee: "b", lqi: undefined as any }))).toBe(
      "unknown"
    );
  });

  it("counts a link quality of zero as weak, not as missing", () => {
    expect(signalBand(device({ ieee: "a", lqi: 0 }))).toBe("weak");
  });
});

describe("countBands", () => {
  it("counts every device exactly once", () => {
    const counts = countBands([
      device({ ieee: "a", lqi: 200 }),
      device({ ieee: "b", lqi: 100 }),
      device({ ieee: "c", lqi: 45 }),
      device({ ieee: "d", lqi: 12 }),
      device({ ieee: "e", lqi: null as any }),
    ]);

    expect(counts).toEqual({
      strong: 2,
      fair: 1,
      weak: 1,
      offline: 0,
      unknown: 1,
    });
  });

  it("reports a silent device as offline, not by its last reading", () => {
    const counts = countBands([
      device({ ieee: "a", lqi: 200 }),
      device({ ieee: "b", lqi: 200, available: false }),
    ]);

    expect(counts.strong).toBe(1);
    expect(counts.offline).toBe(1);
  });
});

describe("managedDevices", () => {
  it("leaves out the coordinator", () => {
    const devices = managedDevices([
      device({ ieee: "coordinator", active_coordinator: true }),
      device({ ieee: "a" }),
    ]);

    expect(devices.map((d) => d.ieee)).toEqual(["a"]);
  });
});

describe("isSetupUnfinished", () => {
  it("recognises a device that exposes nothing", () => {
    expect(
      isSetupUnfinished(device({ ieee: "a", entities: [] }), noReadings)
    ).toBe(true);
    expect(isSetupUnfinished(device({ ieee: "b" }), noReadings)).toBe(false);
  });

  it("does not mistake a device whose entities are all disabled", () => {
    expect(
      isSetupUnfinished(device({ ieee: "a", entities: [] }), {
        hasRegisteredEntities: () => true,
      })
    ).toBe(false);
  });
});

describe("powerSource", () => {
  it("reads mains and battery, and does not guess otherwise", () => {
    expect(powerSource(device({ ieee: "a", power_source: "Mains" }))).toBe(
      "mains"
    );
    expect(
      powerSource(device({ ieee: "b", power_source: "Battery or Unknown" }))
    ).toBe("battery");
    expect(powerSource(device({ ieee: "c" }))).toBeUndefined();
  });
});

describe("lastSeenAt", () => {
  it("reads a valid stamp and drops an empty or malformed one", () => {
    expect(lastSeenAt(device({ ieee: "a" }))?.getTime()).toBe(
      new Date(minutesAgo(1)).getTime()
    );
    expect(lastSeenAt(device({ ieee: "b", last_seen: "" }))).toBeUndefined();
    expect(
      lastSeenAt(device({ ieee: "c", last_seen: "not a date" }))
    ).toBeUndefined();
  });
});

describe("parentByIeee", () => {
  it("skips the neighbour table of an unavailable router", () => {
    const parents = parentByIeee([
      device({
        ieee: "old-router",
        available: false,
        user_given_name: "Old plug",
        neighbors: [
          {
            ieee: "child",
            nwk: "1",
            lqi: "60",
            depth: "1",
            relationship: "Child",
          },
        ],
      }),
      device({
        ieee: "router",
        user_given_name: "Hallway plug",
        neighbors: [
          {
            ieee: "child",
            nwk: "1",
            lqi: "60",
            depth: "1",
            relationship: "Child",
          },
        ],
      }),
      device({ ieee: "child" }),
    ]);

    expect(parents).toEqual({ child: "Hallway plug" });
  });

  it("names the router a device hangs off", () => {
    const parents = parentByIeee([
      device({
        ieee: "router",
        user_given_name: "Hallway plug",
        neighbors: [
          {
            ieee: "child",
            nwk: "1",
            lqi: "60",
            depth: "1",
            relationship: "Child",
          },
          {
            ieee: "sibling",
            nwk: "2",
            lqi: "60",
            depth: "1",
            relationship: "Sibling",
          },
        ],
      }),
      device({ ieee: "child" }),
    ]);

    expect(parents).toEqual({ child: "Hallway plug" });
  });

  it("falls back to the device name when the user gave none", () => {
    const parents = parentByIeee([
      device({
        ieee: "router",
        name: "0x1234",
        neighbors: [
          {
            ieee: "child",
            nwk: "1",
            lqi: "60",
            depth: "1",
            relationship: "Child",
          },
        ],
      }),
      device({ ieee: "child" }),
    ]);

    expect(parents.child).toBe("0x1234");
  });

  it("leaves out routers listed as another router's child", () => {
    const parents = parentByIeee([
      device({
        ieee: "plug-2",
        device_type: ZHADeviceType.Router,
        neighbors: [
          {
            ieee: "plug-1",
            nwk: "1",
            lqi: "9",
            depth: "1",
            relationship: "Child",
          },
        ],
      }),
      device({ ieee: "plug-1", device_type: ZHADeviceType.Router }),
    ]);

    expect(parents).toEqual({});
  });
});

describe("findings", () => {
  it("lists offline devices and devices whose setup did not finish", () => {
    const found = findings(
      [
        device({ ieee: "off", available: false }),
        device({ ieee: "empty", entities: [] }),
        device({ ieee: "fine" }),
      ],
      noReadings
    );

    expect(found.offline.map((d) => d.ieee)).toEqual(["off"]);
    expect(found.setup_unfinished.map((d) => d.ieee)).toEqual(["empty"]);
  });

  it("sorts weak devices worst first", () => {
    const found = findings(
      [
        device({ ieee: "a", lqi: 25 }),
        device({ ieee: "b", lqi: 5 }),
        device({ ieee: "c", lqi: 15 }),
      ],
      noReadings
    );

    expect(found.weak_signal.map((d) => d.ieee)).toEqual(["b", "c", "a"]);
  });

  it("lists an offline device only as offline, not by its last readings", () => {
    const found = findings([device({ ieee: "a", lqi: 5, available: false })], {
      ...noReadings,
      batteryLevel: () => 3,
    });

    expect(found.offline.map((d) => d.ieee)).toEqual(["a"]);
    expect(found.weak_signal).toEqual([]);
    expect(found.low_battery).toEqual([]);
  });

  it("lists low batteries emptiest first and includes the threshold", () => {
    const levels: Record<string, number> = { a: 20, b: 5, c: 21 };
    const found = findings(
      [device({ ieee: "a" }), device({ ieee: "b" }), device({ ieee: "c" })],
      { ...noReadings, batteryLevel: (d) => levels[d.ieee] }
    );

    expect(found.low_battery.map((d) => d.ieee)).toEqual(["b", "a"]);
  });

  it("ignores devices without a battery sensor", () => {
    expect(findings([device({ ieee: "a" })], noReadings).low_battery).toEqual(
      []
    );
  });
});

const child = (ieee: string) => ({
  ieee,
  nwk: "1",
  lqi: "60",
  depth: "1",
  relationship: "Child",
});

describe("staleChildCount", () => {
  const known = new Set(["router", "present"]);

  it("counts children the network no longer has", () => {
    const router = device({
      ieee: "router",
      device_type: ZHADeviceType.Router,
      neighbors: [
        child("present"),
        child("gone-1"),
        child("gone-2"),
        { ...child("gone-sibling"), relationship: "Sibling" },
      ],
    });

    expect(staleChildCount(router, known)).toBe(2);
  });

  it("does not read the table of an unavailable router", () => {
    const router = device({
      ieee: "router",
      device_type: ZHADeviceType.Router,
      available: false,
      neighbors: [child("gone")],
    });

    expect(staleChildCount(router, known)).toBe(0);
  });

  it("lists the departed entries themselves", () => {
    const router = device({
      ieee: "router",
      device_type: ZHADeviceType.Router,
      neighbors: [child("present"), child("gone")],
    });

    expect(staleChildren(router, known).map((n) => n.ieee)).toEqual(["gone"]);
  });

  it("lists the devices a router serves, battery devices first", () => {
    const router = device({
      ieee: "router",
      device_type: ZHADeviceType.Router,
      neighbors: [child("plug"), child("thermostat"), child("gone")],
    });
    const devices = [
      router,
      device({ ieee: "plug", power_source: "Mains" }),
      device({ ieee: "thermostat", power_source: "Battery or Unknown" }),
      device({ ieee: "elsewhere", power_source: "Battery or Unknown" }),
    ];

    expect(servedDevices(router, devices).map((d) => d.ieee)).toEqual([
      "thermostat",
      "plug",
    ]);
    expect(servedDevices({ ...router, available: false }, devices)).toEqual([]);
  });

  it("does not count a router listed as a child", () => {
    const router = device({
      ieee: "router",
      device_type: ZHADeviceType.Router,
      neighbors: [child("sensor"), child("other-router")],
    });
    const devices = [
      router,
      device({ ieee: "sensor" }),
      device({ ieee: "other-router", device_type: ZHADeviceType.Router }),
    ];

    expect(servedDevices(router, devices).map((d) => d.ieee)).toEqual([
      "sensor",
    ]);
  });
});

describe("findings for routers", () => {
  const router = (ieee: string, children: string[]) =>
    device({
      ieee,
      device_type: ZHADeviceType.Router,
      neighbors: children.map(child),
    });

  it("lists routers holding departed children, most first", () => {
    const found = findings(
      [
        router("one", ["gone-a"]),
        router("two", ["gone-b", "gone-c"]),
        router("clean", ["sensor"]),
        device({ ieee: "sensor" }),
      ],
      noReadings
    );

    expect(found.stale_children.map((d) => d.ieee)).toEqual(["two", "one"]);
  });

  it("knows devices left out of the report, such as the coordinator", () => {
    const found = findings(
      [router("plug", ["coordinator"])],
      noReadings,
      {},
      new Set(["plug", "coordinator"])
    );

    expect(found.stale_children).toEqual([]);
  });

  it("ignores end devices that list children", () => {
    const found = findings(
      [device({ ieee: "odd", neighbors: [child("gone")] })],
      noReadings
    );

    expect(found.stale_children).toEqual([]);
  });
});

describe("findings with registry readings", () => {
  it("leaves out devices disabled in the device registry", () => {
    const found = findings(
      [device({ ieee: "a", available: false, entities: [] })],
      { ...noReadings, isDisabled: () => true }
    );

    expect(found.offline).toEqual([]);
    expect(found.setup_unfinished).toEqual([]);
  });
});

describe("attentionCount", () => {
  it("counts a device that is offline and not set up only once", () => {
    const found = findings(
      [
        device({ ieee: "a", available: false, entities: [] }),
        device({ ieee: "b", available: false }),
        device({ ieee: "c", lqi: 5 }),
      ],
      noReadings
    );

    expect(attentionCount(found)).toBe(2);
  });
});

describe("sortByArea", () => {
  const areas: Record<string, string> = { kitchen: "Kitchen", attic: "Attic" };
  const areaName = (d: ZHADevice) => (d.area_id ? areas[d.area_id] : undefined);
  const name = (d: ZHADevice) => d.name;

  it("sorts by area, then by name, with unassigned devices last", () => {
    const sorted = sortByArea(
      [
        device({ ieee: "z", name: "Zeta" }),
        device({ ieee: "k2", name: "Lamp", area_id: "kitchen" }),
        device({ ieee: "a", name: "Plug", area_id: "attic" }),
        device({ ieee: "k1", name: "Bulb", area_id: "kitchen" }),
      ],
      areaName,
      name
    );

    expect(sorted.map((d) => d.ieee)).toEqual(["a", "k1", "k2", "z"]);
  });

  it("keeps the incoming order within an area without a name function", () => {
    const sorted = sortByArea(
      [
        device({ ieee: "k2", name: "Lamp", area_id: "kitchen" }),
        device({ ieee: "a", name: "Plug", area_id: "attic" }),
        device({ ieee: "k1", name: "Bulb", area_id: "kitchen" }),
      ],
      areaName,
      null
    );

    expect(sorted.map((d) => d.ieee)).toEqual(["a", "k2", "k1"]);
  });
});

describe("neighborLinkQualities", () => {
  const entry = (
    ieee: string,
    lqi: string,
    relationship: "Child" | "Sibling" | "Parent" | "PreviousChild" = "Sibling"
  ) => ({ ieee, nwk: "1", lqi, depth: "1", relationship });

  it("takes an end device's link from the router it is a child of", () => {
    const links = neighborLinkQualities([
      device({
        ieee: "parent",
        neighbors: [entry("child", "40", "Child")],
      }),
      device({ ieee: "other", neighbors: [entry("child", "200")] }),
      device({ ieee: "child" }),
    ]);

    expect(links.child).toBe(40);
  });

  it("ignores a former parent's entry for an end device", () => {
    const links = neighborLinkQualities([
      device({
        ieee: "old-parent",
        neighbors: [entry("child", "200", "PreviousChild")],
      }),
      device({ ieee: "child", device_type: ZHADeviceType.EndDevice }),
    ]);

    // No current parent entry: the device falls back to its last packet.
    expect(links.child).toBeUndefined();
  });

  it("takes a router's best link from any neighbour", () => {
    const links = neighborLinkQualities([
      device({ ieee: "a", neighbors: [entry("router", "35")] }),
      device({ ieee: "b", neighbors: [entry("router", "120")] }),
      device({ ieee: "router", device_type: ZHADeviceType.Router }),
    ]);

    expect(links.router).toBe(120);
  });

  it("ignores a router listed as another router's child", () => {
    // Seen on a real network: a plug listed a well-connected plug as its
    // child with LQI 9, while the coordinator heard it at 105.
    const links = neighborLinkQualities([
      device({
        ieee: "plug-2",
        device_type: ZHADeviceType.Router,
        neighbors: [entry("plug-1", "9", "Child")],
      }),
      device({
        ieee: "coordinator",
        active_coordinator: true,
        device_type: ZHADeviceType.Coordinator,
        neighbors: [entry("plug-1", "105")],
      }),
      device({ ieee: "plug-1", device_type: ZHADeviceType.Router }),
    ]);

    expect(links["plug-1"]).toBe(105);
  });

  it("skips unavailable routers and unreadable values", () => {
    const links = neighborLinkQualities([
      device({
        ieee: "gone",
        available: false,
        neighbors: [entry("x", "250", "Child")],
      }),
      device({ ieee: "a", neighbors: [entry("x", ""), entry("y", "n/a")] }),
    ]);

    expect(links).toEqual({});
  });
});

describe("linkQuality", () => {
  it("prefers the neighbour table and falls back to the last packet", () => {
    const d = device({ ieee: "a", lqi: 200 });

    expect(linkQuality(d, { a: 20 })).toBe(20);
    expect(linkQuality(d, {})).toBe(200);
    expect(linkQuality(device({ ieee: "b", lqi: null as any }))).toBeNull();
  });

  it("rates a device weak by its neighbour-table link", () => {
    const found = findings([device({ ieee: "a", lqi: 200 })], noReadings, {
      a: 12,
    });

    expect(found.weak_signal.map((d) => d.ieee)).toEqual(["a"]);
    expect(signalBand(device({ ieee: "a", lqi: 200 }), { a: 12 })).toBe("weak");
  });
});
