import { describe, expect, it, vi } from "vitest";

import type {
  ESPHomeBluetoothProxyCapabilities,
  ESPHomeDeviceCapabilities,
  ESPHomeDeviceWizard,
  ESPHomeWizardPage,
  ESPHomeZWaveProxyCapabilities,
} from "../../src/data/esphome";
import {
  getESPHomeSetupSinglePage,
  countRemainingESPHomeCapabilities,
  deriveESPHomeSetupStatus,
  deviceHasMediaPlayerEntity,
  findESPHomeZWaveFlow,
  getESPHomeAudioControls,
  getESPHomeSetupBannerState,
  getESPHomeSetupCapabilityIds,
  getESPHomeSwitch,
  getESPHomeSetupPageStatuses,
  getESPHomeWizardInputSelector,
  getESPHomeWizardPageEntities,
  getFirstESPHomeSetupRowId,
  getESPHomeWizardSwitches,
  hasESPHomeBluetoothSwitch,
  hasESPHomeSetupCapabilities,
  hasStartedNonBluetoothESPHomeSetup,
  isESPHomeSerialConfigured,
  isMusicAssistantConfigured,
  isESPHomeSetupDeferred,
  withDeferredESPHomeDevice,
  resolveESPHomeWizardTexts,
  withESPHomeWizardInput,
} from "../../src/data/esphome_setup";
import type { DataEntryFlowProgress } from "../../src/data/data_entry_flow";
import type { ESPHomeSetupStatus } from "../../src/data/esphome_setup";
import type { HomeAssistant } from "../../src/types";
import type { SerialPortUsage } from "../../src/data/usb";

const capabilities = (
  overrides: Partial<
    Omit<ESPHomeDeviceCapabilities, "bluetooth_proxy" | "zwave_proxy">
  > & {
    bluetooth_proxy?: Partial<ESPHomeBluetoothProxyCapabilities>;
    zwave_proxy?: Partial<ESPHomeZWaveProxyCapabilities>;
  } = {}
): ESPHomeDeviceCapabilities => ({
  serial_proxies: [],
  ...overrides,
  bluetooth_proxy: {
    supported: false,
    ...overrides.bluetooth_proxy,
  },
  zwave_proxy: {
    supported: false,
    home_id: 0,
    config_entry_id: null,
    ...overrides.zwave_proxy,
  },
});

const deriveOptions = (
  overrides: Partial<{
    mediaPlayerSupported: boolean;
    musicAssistantConfigured: boolean;
    sendspinSupported: boolean;
    sendspinEnabled: boolean;
    serialConfigured: boolean;
    wizard: ESPHomeDeviceWizard;
    entities: { entity_id: string }[];
    zwaveFlowInProgress: boolean;
  }> = {}
) => ({
  mediaPlayerSupported: false,
  musicAssistantConfigured: false,
  serialConfigured: false,
  entities: [],
  ...overrides,
});

const serialProxy = (
  url = "esphome-hass://esphome/entry?port_name=uart0",
  name = "UART"
) => ({
  name,
  port_type: "TTL" as const,
  url,
});

const serialUsage = (
  device: string,
  consumerCount = 0
): Pick<SerialPortUsage, "device" | "consumers"> => ({
  device,
  consumers: Array.from({ length: consumerCount }, (_, index) => ({
    kind: "config_entry" as const,
    title: `Consumer ${index + 1}`,
    active: true,
    domain: "monoprice",
    config_entry_id: `entry-${index}`,
    slug: null,
  })),
});

describe("hasESPHomeSetupCapabilities", () => {
  it("is false when capabilities are missing", () => {
    expect(hasESPHomeSetupCapabilities(undefined)).toBe(false);
  });

  it.each([
    [true, true, true],
    [false, true, false],
    [false, false, true],
  ])(
    "is %s for Bluetooth alone with capability %s and switch %s",
    (expected, supported, bluetoothSwitch) => {
      expect(
        hasESPHomeSetupCapabilities(
          capabilities({
            bluetooth_proxy: { supported },
          }),
          { bluetoothSwitch }
        )
      ).toBe(expected);
    }
  );

  it("is false for a device with no advertised capabilities", () => {
    expect(hasESPHomeSetupCapabilities(capabilities())).toBe(false);
  });

  it("is true when music, Z-Wave, or serial is supported", () => {
    expect(
      hasESPHomeSetupCapabilities(
        capabilities({
          bluetooth_proxy: { supported: true },
        }),
        { mediaPlayerSupported: true }
      )
    ).toBe(true);
    expect(
      hasESPHomeSetupCapabilities(capabilities(), {
        mediaPlayerSupported: true,
      })
    ).toBe(true);
    expect(
      hasESPHomeSetupCapabilities(
        capabilities({ zwave_proxy: { supported: true, home_id: 0 } })
      )
    ).toBe(true);
    expect(
      hasESPHomeSetupCapabilities(
        capabilities({
          serial_proxies: [
            {
              name: "UART",
              port_type: "TTL",
              url: "esphome-hass://proxy/uart",
            },
          ],
        })
      )
    ).toBe(true);
  });
});

describe("deviceHasMediaPlayerEntity", () => {
  it("is true when the device has a media_player entity", () => {
    expect(
      deviceHasMediaPlayerEntity("dev-1", [
        { entity_id: "sensor.proxy_rssi", device_id: "dev-1" },
        { entity_id: "media_player.proxy", device_id: "dev-1" },
      ])
    ).toBe(true);
  });

  it("ignores media players on other devices and non-media entities", () => {
    expect(
      deviceHasMediaPlayerEntity("dev-1", [
        { entity_id: "media_player.other", device_id: "dev-2" },
        { entity_id: "switch.proxy", device_id: "dev-1" },
      ])
    ).toBe(false);
  });
});

describe("deriveESPHomeSetupStatus", () => {
  it("omits rows that are not supported", () => {
    expect(deriveESPHomeSetupStatus(capabilities(), deriveOptions())).toEqual(
      {}
    );
  });

  it("marks Bluetooth completed when the proxy is compiled in", () => {
    const status = deriveESPHomeSetupStatus(
      capabilities({
        bluetooth_proxy: { supported: true },
      }),
      deriveOptions()
    );

    expect(status.bluetooth).toBe("completed");
    expect(status.audio).toBeUndefined();
    expect(status.connectivity).toBeUndefined();
    expect(status.serial).toBeUndefined();
  });

  it("marks Bluetooth not started when its switch is off", () => {
    const status = deriveESPHomeSetupStatus(
      capabilities({
        bluetooth_proxy: { supported: true },
      }),
      { ...deriveOptions(), bluetoothEnabled: false }
    );

    expect(status.bluetooth).toBe("not-started");
    expect(countRemainingESPHomeCapabilities(status)).toBe(1);
  });

  it("marks audio from media_player entities, not capabilities", () => {
    const caps = capabilities();

    expect(
      deriveESPHomeSetupStatus(
        caps,
        deriveOptions({ mediaPlayerSupported: true })
      ).audio
    ).toBe("not-started");
    expect(
      deriveESPHomeSetupStatus(
        caps,
        deriveOptions({
          mediaPlayerSupported: true,
          musicAssistantConfigured: true,
        })
      ).audio
    ).toBe("completed");
    expect(
      deriveESPHomeSetupStatus(caps, deriveOptions()).audio
    ).toBeUndefined();
  });

  it("keeps audio incomplete until Sendspin is on", () => {
    const caps = capabilities();

    expect(
      deriveESPHomeSetupStatus(
        caps,
        deriveOptions({
          mediaPlayerSupported: true,
          musicAssistantConfigured: true,
          sendspinSupported: true,
          sendspinEnabled: false,
        })
      ).audio
    ).toBe("not-started");
    expect(
      deriveESPHomeSetupStatus(
        caps,
        deriveOptions({
          mediaPlayerSupported: true,
          musicAssistantConfigured: true,
          sendspinSupported: true,
          sendspinEnabled: true,
        })
      ).audio
    ).toBe("completed");
  });

  it("keeps audio completed while the Sendspin switch is unavailable", () => {
    expect(
      deriveESPHomeSetupStatus(
        capabilities(),
        deriveOptions({
          musicAssistantConfigured: true,
          sendspinSupported: true,
        })
      ).audio
    ).toBe("completed");
  });

  it("derives connectivity from home_id and a matching zwave_js entry", () => {
    expect(
      deriveESPHomeSetupStatus(
        capabilities({
          zwave_proxy: { supported: true, home_id: 0 },
        }),
        deriveOptions()
      ).connectivity
    ).toBe("not-started");

    expect(
      deriveESPHomeSetupStatus(
        capabilities({
          zwave_proxy: { supported: true, home_id: 123456 },
        }),
        deriveOptions()
      ).connectivity
    ).toBe("detected");

    expect(
      deriveESPHomeSetupStatus(
        capabilities({
          zwave_proxy: {
            supported: true,
            home_id: 123456,
            config_entry_id: "zwave-entry",
          },
        }),
        deriveOptions()
      ).connectivity
    ).toBe("completed");
  });

  it("marks connectivity detected when a discovery flow exists despite home_id 0", () => {
    expect(
      deriveESPHomeSetupStatus(
        capabilities({
          zwave_proxy: { supported: true, home_id: 0 },
        }),
        deriveOptions({ zwaveFlowInProgress: true })
      ).connectivity
    ).toBe("detected");
  });

  it("marks serial completed only when an advertised UART is in use", () => {
    const caps = capabilities({
      serial_proxies: [serialProxy()],
    });

    expect(deriveESPHomeSetupStatus(caps, deriveOptions()).serial).toBe(
      "not-started"
    );
    expect(
      deriveESPHomeSetupStatus(caps, deriveOptions({ serialConfigured: true }))
        .serial
    ).toBe("completed");
  });

  it("leaves serial unset when USB usage was not loaded", () => {
    const caps = capabilities({
      serial_proxies: [serialProxy()],
    });

    expect(
      deriveESPHomeSetupStatus(caps, {
        mediaPlayerSupported: false,
        musicAssistantConfigured: false,
        entities: [],
      }).serial
    ).toBeUndefined();
  });
});

describe("findESPHomeZWaveFlow", () => {
  const flow = (
    context: DataEntryFlowProgress["context"],
    handler = "zwave_js"
  ): DataEntryFlowProgress => ({
    flow_id: `${handler}-${JSON.stringify(context)}`,
    handler,
    step_id: "installation_type",
    context,
  });
  const fromDevice = flow({
    source: "esphome",
    unique_id: "3551671779",
    discovery_key: { domain: "esphome", key: "20:F8:3B:17:08:A8", version: 1 },
  });

  it("matches the flow by the device MAC, ignoring case and separators", () => {
    expect(findESPHomeZWaveFlow([fromDevice], "20:f8:3b:17:08:a8")).toBe(
      fromDevice
    );
    const rawKey = flow({
      ...fromDevice.context,
      discovery_key: { domain: "esphome", key: "20F83B1708A8", version: 1 },
    });
    expect(findESPHomeZWaveFlow([rawKey], "20:f8:3b:17:08:a8")).toBe(rawKey);
  });

  it("ignores flows from other devices", () => {
    expect(
      findESPHomeZWaveFlow(
        [
          fromDevice,
          flow({ ...fromDevice.context, source: "usb" }),
          flow(fromDevice.context, "zha"),
        ],
        "aa:bb:cc:dd:ee:ff"
      )
    ).toBeUndefined();
  });

  it("does not match flows without an ESPHome discovery key", () => {
    const legacy = flow({ source: "esphome", unique_id: "3551671779" });
    const otherKey = flow({
      source: "esphome",
      discovery_key: { domain: "usb", key: "20:F8:3B:17:08:A8", version: 1 },
    });
    expect(
      findESPHomeZWaveFlow([legacy, otherKey], "20:F8:3B:17:08:A8")
    ).toBeUndefined();
    expect(findESPHomeZWaveFlow([fromDevice], undefined)).toBeUndefined();
  });

  it("ignores same-MAC flows from other sources and integrations", () => {
    expect(
      findESPHomeZWaveFlow(
        [
          flow({ ...fromDevice.context, source: "usb" }),
          flow(fromDevice.context, "zha"),
        ],
        "20:F8:3B:17:08:A8"
      )
    ).toBeUndefined();
  });
});

describe("isESPHomeSerialConfigured", () => {
  const url = "esphome-hass://esphome/entry?port_name=uart0";

  it("is true when a matching port has consumers", () => {
    expect(
      isESPHomeSerialConfigured(
        [serialProxy(url)],
        [serialUsage(url, 1), serialUsage("/dev/ttyUSB0", 1)]
      )
    ).toBe(true);
  });

  it("is false when the matching port has no consumers", () => {
    expect(
      isESPHomeSerialConfigured(
        [serialProxy(url)],
        [serialUsage(url), serialUsage("/dev/ttyUSB0", 1)]
      )
    ).toBe(false);
  });

  it("is false when consumers are on a different device URL", () => {
    expect(
      isESPHomeSerialConfigured(
        [serialProxy(url)],
        [serialUsage("esphome-hass://esphome/other?port_name=uart0", 1)]
      )
    ).toBe(false);
  });
});

describe("isMusicAssistantConfigured", () => {
  it.each([
    ["no entries", undefined, false],
    ["another integration", [{ domain: "esphome", source: "user" }], false],
    [
      "an ignored discovery",
      [{ domain: "music_assistant", source: "ignore" }],
      false,
    ],
    ["an entry", [{ domain: "music_assistant", source: "hassio" }], true],
  ])("handles %s", (_name, entries, expected) => {
    expect(isMusicAssistantConfigured(entries)).toBe(expected);
  });
});

describe("remaining capabilities and continue-setup", () => {
  it("counts incomplete rows, with Bluetooth completed when it has no switch", () => {
    const status = deriveESPHomeSetupStatus(
      capabilities({
        bluetooth_proxy: { supported: true },
        zwave_proxy: { supported: true, home_id: 0 },
        serial_proxies: [
          { name: "UART", port_type: "TTL", url: "esphome-hass://proxy/uart" },
        ],
      }),
      deriveOptions({ mediaPlayerSupported: true })
    );

    expect(getESPHomeSetupCapabilityIds(status)).toEqual([
      "bluetooth",
      "audio",
      "connectivity",
      "serial",
    ]);
    expect(getESPHomeSetupCapabilityIds(status).length).toBe(4);
    expect(countRemainingESPHomeCapabilities(status)).toBe(3);
    expect(hasStartedNonBluetoothESPHomeSetup(status)).toBe(false);
    expect(getESPHomeSetupBannerState(status)).toBe("setup");
  });

  it("does not count Bluetooth when the proxy is unsupported", () => {
    const status = deriveESPHomeSetupStatus(
      capabilities({
        zwave_proxy: { supported: true, home_id: 0 },
        serial_proxies: [
          { name: "UART", port_type: "TTL", url: "esphome-hass://proxy/uart" },
        ],
      }),
      deriveOptions({ mediaPlayerSupported: true })
    );

    expect(getESPHomeSetupCapabilityIds(status)).toEqual([
      "audio",
      "connectivity",
      "serial",
    ]);
    expect(getESPHomeSetupCapabilityIds(status).length).toBe(3);
  });

  it("does not treat Bluetooth-only setup as started", () => {
    const status = deriveESPHomeSetupStatus(
      capabilities({
        bluetooth_proxy: { supported: true },
      }),
      deriveOptions()
    );

    expect(countRemainingESPHomeCapabilities(status)).toBe(0);
    expect(hasStartedNonBluetoothESPHomeSetup(status)).toBe(false);
  });

  it("completes audio without a Sendspin switch once Music Assistant is installed", () => {
    const withoutSwitch = deriveESPHomeSetupStatus(
      capabilities({
        bluetooth_proxy: { supported: true },
      }),
      deriveOptions({
        mediaPlayerSupported: true,
        musicAssistantConfigured: true,
      })
    );
    expect(countRemainingESPHomeCapabilities(withoutSwitch)).toBe(0);
    expect(hasStartedNonBluetoothESPHomeSetup(withoutSwitch)).toBe(true);

    const switchOff = deriveESPHomeSetupStatus(
      capabilities({
        bluetooth_proxy: { supported: true },
      }),
      deriveOptions({
        mediaPlayerSupported: true,
        musicAssistantConfigured: true,
        sendspinSupported: true,
        sendspinEnabled: false,
      })
    );
    expect(countRemainingESPHomeCapabilities(switchOff)).toBe(1);
    expect(getESPHomeSetupBannerState(switchOff)).toBe("setup");

    const switchOn = deriveESPHomeSetupStatus(
      capabilities({
        bluetooth_proxy: { supported: true },
      }),
      deriveOptions({
        mediaPlayerSupported: true,
        musicAssistantConfigured: true,
        sendspinSupported: true,
        sendspinEnabled: true,
      })
    );
    expect(countRemainingESPHomeCapabilities(switchOn)).toBe(0);
    expect(hasStartedNonBluetoothESPHomeSetup(switchOn)).toBe(true);
  });

  it("treats a configured serial port as remaining-zero and started", () => {
    const status = deriveESPHomeSetupStatus(
      capabilities({
        bluetooth_proxy: { supported: true },
        serial_proxies: [serialProxy()],
      }),
      deriveOptions({ serialConfigured: true })
    );

    expect(status.serial).toBe("completed");
    expect(countRemainingESPHomeCapabilities(status)).toBe(0);
    expect(hasStartedNonBluetoothESPHomeSetup(status)).toBe(true);
  });

  it("treats a detected Z-Wave controller as started setup", () => {
    const status = deriveESPHomeSetupStatus(
      capabilities({
        zwave_proxy: { supported: true, home_id: 123456 },
      }),
      deriveOptions()
    );

    expect(status.connectivity).toBe("detected");
    expect(hasStartedNonBluetoothESPHomeSetup(status)).toBe(true);
    expect(getESPHomeSetupBannerState(status)).toBe("continue");
  });

  it("keeps the continue headline while other non-Bluetooth work remains", () => {
    const status = deriveESPHomeSetupStatus(
      capabilities({
        zwave_proxy: {
          supported: true,
          home_id: 123456,
          config_entry_id: "zwave-entry",
        },
        serial_proxies: [serialProxy()],
      }),
      deriveOptions()
    );

    expect(countRemainingESPHomeCapabilities(status)).toBe(1);
    expect(getESPHomeSetupBannerState(status)).toBe("continue");
  });
});

describe("getESPHomeWizardSwitches", () => {
  const page = (
    title: string,
    entities: [entity_id: string | null, role: string][]
  ): ESPHomeWizardPage => ({
    title,
    description: "",
    entities: entities.map(([entity_id, role]) => ({
      entity_id,
      description: "",
      role,
    })),
  });

  it("finds the switches by role on any page", () => {
    expect(
      getESPHomeWizardSwitches({
        pages: [
          page("Audio", [
            ["switch.proxy_unpaired_access", "sendspin.unpaired_access"],
            ["switch.proxy_light", ""],
            ["switch.proxy_sendspin", "sendspin.enabled"],
          ]),
          page("Wireless", [["switch.proxy_bluetooth", "ble.enabled"]]),
        ],
      })
    ).toEqual({
      bluetooth: "switch.proxy_bluetooth",
      sendspin: "switch.proxy_sendspin",
      sendspinUnpairedAccess: "switch.proxy_unpaired_access",
    });
  });

  it.each([
    ["no wizard", undefined],
    [
      "no known roles",
      {
        pages: [
          page("Bluetooth", [["switch.proxy_bluetooth", ""]]),
          page("Lights", [["switch.proxy_light", "light.enabled"]]),
        ],
      },
    ],
    [
      "entities without an entity id",
      { pages: [page("Bluetooth", [[null, "ble.enabled"]])] },
    ],
  ])("finds no switches with %s", (_name, wizard) => {
    expect(getESPHomeWizardSwitches(wizard)).toEqual({
      bluetooth: undefined,
      sendspin: undefined,
      sendspinUnpairedAccess: undefined,
    });
  });
});

describe("getESPHomeSwitch", () => {
  it("reads the switch state", () => {
    expect(
      getESPHomeSwitch("switch.proxy_bluetooth", {
        "switch.proxy_bluetooth": { state: "off" },
      })
    ).toEqual({ entityId: "switch.proxy_bluetooth", on: false });
  });

  it.each([
    ["no wizard switch", undefined, {}],
    ["a disabled switch without a state", "switch.proxy_bluetooth", {}],
    [
      "an unavailable switch",
      "switch.proxy_bluetooth",
      { "switch.proxy_bluetooth": { state: "unavailable" } },
    ],
  ])("ignores %s", (_name, entityId, states) => {
    expect(getESPHomeSwitch(entityId, states)).toBeUndefined();
  });

  it("counts an enabled switch as present, but not a disabled one", () => {
    const entities = [
      { entity_id: "switch.proxy_bluetooth", disabled_by: null },
      { entity_id: "switch.disabled_bluetooth", disabled_by: "integration" },
    ];
    expect(hasESPHomeBluetoothSwitch("switch.proxy_bluetooth", entities)).toBe(
      true
    );
    expect(
      hasESPHomeBluetoothSwitch("switch.disabled_bluetooth", entities)
    ).toBe(false);
    expect(hasESPHomeBluetoothSwitch(undefined, entities)).toBe(false);
  });
});

describe("getESPHomeAudioControls", () => {
  const sendspin = {
    entity_id: "switch.proxy_sendspin",
    device_id: "dev-1",
    platform: "esphome",
  };

  it("uses the wizard's Sendspin switch without inverting it", () => {
    expect(
      getESPHomeAudioControls(
        "dev-1",
        [sendspin],
        { "switch.proxy_sendspin": { state: "on" } },
        "switch.proxy_sendspin"
      )
    ).toEqual({
      supported: true,
      sendspinEntityId: "switch.proxy_sendspin",
      sendspinOn: true,
    });
  });

  it.each([
    ["without the wizard", [sendspin], undefined],
    [
      "for a disabled switch",
      [{ ...sendspin, disabled_by: "user" }],
      "switch.proxy_sendspin",
    ],
  ])(
    "finds no Sendspin switch %s",
    (_name, entities, wizardSendspinEntityId) => {
      expect(
        getESPHomeAudioControls(
          "dev-1",
          entities,
          { "switch.proxy_sendspin": { state: "on" } },
          wizardSendspinEntityId
        )
      ).toEqual({
        supported: false,
        sendspinEntityId: undefined,
        sendspinOn: undefined,
      });
    }
  );
});

describe("Later persistence helpers", () => {
  it("tracks deferred device ids per user data", () => {
    expect(isESPHomeSetupDeferred(undefined, "dev-1")).toBe(false);
    expect(isESPHomeSetupDeferred({ setupDeferred: ["dev-1"] }, "dev-1")).toBe(
      true
    );

    const next = withDeferredESPHomeDevice(
      { setupDeferred: ["dev-1"] },
      "dev-2"
    );
    expect(next.setupDeferred).toEqual(["dev-1", "dev-2"]);
    expect(withDeferredESPHomeDevice(next, "dev-1").setupDeferred).toEqual([
      "dev-1",
      "dev-2",
    ]);
  });
});

describe("ESPHome wizard inputs", () => {
  const input = (key: number, entityIds: string[] = []) => ({
    key,
    description: "Door sensor",
    multiple: false,
    entity_filters: [],
    entity_ids: entityIds,
  });
  const wizard = (...inputs: ReturnType<typeof input>[]) => ({
    pages: [{ title: "Door", description: "", entities: [], inputs }],
  });

  const registry = [
    { entity_id: "switch.a" },
    { entity_id: "switch.gate_auto_close" },
    { entity_id: "switch.gate_bluetooth" },
    { entity_id: "select.gate_speed" },
    { entity_id: "switch.gate_disabled", disabled_by: "integration" },
  ];

  it("lists the enabled page entities that have no row of their own", () => {
    // The Bluetooth and Sendspin switches have a row in the dialog already
    const entity = (entity_id: string | null, role = "") => ({
      entity_id,
      description: entity_id ?? "Missing",
      role,
    });
    expect(
      getESPHomeWizardPageEntities(
        {
          title: "Door",
          description: "",
          entities: [
            entity("switch.gate_auto_close"),
            entity(null),
            entity("switch.gate_disabled"),
            // The dialog gets a list without the disabled entities
            entity("switch.gate_unlisted"),
            entity("switch.gate_bluetooth", "ble.enabled"),
            entity("select.gate_speed", "gate.speed"),
          ],
        },
        registry
      ).map(({ entity_id }) => entity_id)
    ).toEqual(["switch.gate_auto_close", "select.gate_speed"]);
  });

  it("lists the pages with inputs or entities by their place in the wizard", () => {
    const page = (
      title: string,
      entities: [entity_id: string | null, role: string][],
      inputs?: ReturnType<typeof input>[]
    ) => ({
      title,
      description: "",
      entities: entities.map(([entity_id, role]) => ({
        entity_id,
        description: "",
        role,
      })),
      inputs,
    });
    expect(
      getESPHomeSetupPageStatuses(
        {
          pages: [
            // Only the Bluetooth switch, which has a row of its own
            page("Wireless", [["switch.gate_bluetooth", "ble.enabled"]]),
            page("Inputs", [], [input(1)]),
            page("Entities", [["switch.gate_auto_close", ""]]),
            // Home Assistant has no entity for it
            page("Missing", [[null, ""]]),
            page("Disabled", [["switch.gate_disabled", ""]]),
            page("Empty", []),
          ],
        },
        registry
      ).map(({ index, title }) => [index, title])
    ).toEqual([
      [1, "Inputs"],
      [2, "Entities"],
    ]);
    expect(getESPHomeSetupPageStatuses(undefined, registry)).toEqual([]);
  });

  it("gives the picker the input's filters", () => {
    expect(
      getESPHomeWizardInputSelector({
        multiple: false,
        entity_filters: [{ domain: ["binary_sensor"] }],
      })
    ).toEqual({
      entity: { multiple: false, filter: [{ domain: ["binary_sensor"] }] },
    });
  });

  it("allows every entity without filters", () => {
    // An empty filter list would match no entity in the selector
    expect(
      getESPHomeWizardInputSelector({ multiple: true, entity_filters: [] })
    ).toEqual({ entity: { multiple: true } });
  });

  it("gives a page with inputs a status once every input has an entity", () => {
    const status = (...inputs: ReturnType<typeof input>[]) =>
      getESPHomeSetupPageStatuses(wizard(...inputs), registry)[0].status;
    expect(status(input(1))).toBe("not-started");
    expect(status(input(1, ["binary_sensor.door"]), input(2))).toBe(
      "not-started"
    );
    expect(
      status(input(1, ["binary_sensor.door"]), input(2, ["sensor.a"]))
    ).toBe("completed");
  });

  it("gives a page that only shows entities no status", () => {
    expect(
      getESPHomeSetupPageStatuses(
        {
          pages: [
            {
              title: "Gate",
              description: "",
              entities: [{ entity_id: "switch.a", description: "", role: "" }],
            },
          ],
        },
        registry
      )
    ).toEqual([
      { index: 0, title: "Gate", description: "", status: undefined },
    ]);
  });

  it("replaces only the picked input", () => {
    const updated = withESPHomeWizardInput(
      wizard(input(1), input(2, ["sensor.a"])),
      1,
      ["binary_sensor.door"]
    );
    expect(updated.pages[0].inputs?.map((i) => i.entity_ids)).toEqual([
      ["binary_sensor.door"],
      ["sensor.a"],
    ]);
  });

  it("shows the setup for a device that only has wizard pages", () => {
    expect(hasESPHomeSetupCapabilities(capabilities())).toBe(false);
    expect(
      hasESPHomeSetupCapabilities(capabilities(), { wizardPages: true })
    ).toBe(true);
  });

  it("adds a row for each wizard page to the status", () => {
    const pages: ESPHomeWizardPage[] = [
      { title: "Gate", description: "", entities: [], inputs: [input(1)] },
      {
        title: "Relay",
        description: "",
        entities: [{ entity_id: "switch.a", description: "", role: "" }],
      },
    ];
    const status = deriveESPHomeSetupStatus(
      capabilities(),
      deriveOptions({
        wizard: { pages },
        entities: [{ entity_id: "switch.a" }],
      })
    );
    expect(status).toEqual({
      pages: [
        { index: 0, title: "Gate", description: "", status: "not-started" },
        { index: 1, title: "Relay", description: "", status: undefined },
      ],
    });
    // The page that only shows an entity has nothing to finish
    expect(countRemainingESPHomeCapabilities(status)).toBe(1);
    expect(hasStartedNonBluetoothESPHomeSetup(status)).toBe(false);
    expect(
      hasStartedNonBluetoothESPHomeSetup({
        pages: [
          { index: 0, title: "Gate", description: "", status: "completed" },
        ],
      })
    ).toBe(true);
    expect(deriveESPHomeSetupStatus(capabilities(), deriveOptions())).toEqual(
      {}
    );
  });

  it("counts a capability and a page that both need work", () => {
    const status: ESPHomeSetupStatus = {
      bluetooth: "not-started",
      pages: [
        { index: 0, title: "Gate", description: "", status: "not-started" },
        { index: 1, title: "Relay", description: "", status: undefined },
      ],
    };
    expect(countRemainingESPHomeCapabilities(status)).toBe(2);
  });

  it("only skips the checklist when one wizard page is all there is", () => {
    const page = { index: 0, title: "Gate", description: "" };
    expect(getESPHomeSetupSinglePage({ pages: [page] })).toBe(page);
    expect(
      getESPHomeSetupSinglePage({ pages: [page, { ...page, index: 1 }] })
    ).toBeUndefined();
    expect(
      getESPHomeSetupSinglePage({ bluetooth: "completed", pages: [page] })
    ).toBeUndefined();
    expect(getESPHomeSetupSinglePage({})).toBeUndefined();
  });

  it("opens the first row that needs work", () => {
    const page = (index: number, status?: "not-started" | "completed") => ({
      index,
      title: "",
      description: "",
      status,
    });
    // A capability that needs work comes before the pages
    expect(
      getFirstESPHomeSetupRowId({
        bluetooth: "not-started",
        pages: [page(0, "not-started")],
      })
    ).toBe("bluetooth");
    // The place of the page in the wizard names the row, not its place in the checklist
    expect(
      getFirstESPHomeSetupRowId({
        bluetooth: "completed",
        pages: [page(1), page(2, "not-started")],
      })
    ).toBe("page-2");
    // Nothing needs work: open the first row
    expect(
      getFirstESPHomeSetupRowId({
        bluetooth: "completed",
        pages: [page(1)],
      })
    ).toBe("bluetooth");
    expect(
      getFirstESPHomeSetupRowId({ pages: [page(3), page(4, "completed")] })
    ).toBe("page-3");
    expect(getFirstESPHomeSetupRowId({})).toBeUndefined();
  });
});

describe("resolveESPHomeWizardTexts", () => {
  const placeholder = (path: string) => `[%key:component::${path}%]`;
  const wizard: ESPHomeDeviceWizard = {
    pages: [
      {
        title: placeholder("sensor::entity_component::temperature::name"),
        description: placeholder("light::title"),
        entities: [
          {
            entity_id: "switch.a",
            role: "",
            description: placeholder(
              "sensor::entity_component::humidity::name"
            ),
          },
        ],
        inputs: [
          {
            key: 1,
            description: placeholder("fan::entity_component::_::name"),
            multiple: false,
            entity_filters: [],
            entity_ids: [],
          },
          {
            key: 2,
            description: placeholder("lock::title"),
            multiple: false,
            entity_filters: [],
            entity_ids: [],
          },
          {
            key: 3,
            description: placeholder("light::entity_component::_::name"),
            multiple: false,
            entity_filters: [],
            entity_ids: ["light.a"],
          },
        ],
      },
    ],
  };
  const translations: Record<string, string> = {
    "component.sensor.entity_component.temperature.name": "Temperature",
    "component.sensor.entity_component.humidity.name": "Humidity",
    "component.light.title": "Light",
    "component.lock.title": "Lock",
    "component.light.entity_component._.name": "Light entity",
  };
  const loader = () =>
    vi.fn<HomeAssistant["loadBackendTranslation"]>(
      async () => (key) => translations[key] ?? ""
    );

  it("replaces the placeholders and loads each source once", async () => {
    const load = loader();
    const page = (await resolveESPHomeWizardTexts(wizard, load)).pages[0];
    expect(page.title).toBe("Temperature");
    expect(page.description).toBe("Light");
    expect(page.entities[0].description).toBe("Humidity");
    expect(page.inputs?.[1].description).toBe("Lock");
    // The same domain with another category is its own source
    expect(page.inputs?.[2].description).toBe("Light entity");
    // The title and the entity share a source, which is loaded once
    expect(load.mock.calls).toEqual([
      ["entity_component", "sensor"],
      ["title", "light"],
      ["entity_component", "fan"],
      ["title", "lock"],
      ["entity_component", "light"],
    ]);
  });

  it("keeps everything else of the entities and inputs", async () => {
    const page = (await resolveESPHomeWizardTexts(wizard, loader())).pages[0];
    expect(page.entities[0]).toEqual({
      ...wizard.pages[0].entities[0],
      description: "Humidity",
    });
    expect(page.inputs?.[2]).toEqual({
      ...wizard.pages[0].inputs?.[2],
      description: "Light entity",
    });
  });

  it("keeps a placeholder that has no translation", async () => {
    const page = (await resolveESPHomeWizardTexts(wizard, loader())).pages[0];
    expect(page.inputs?.[0].description).toBe(
      placeholder("fan::entity_component::_::name")
    );
  });

  it("keeps only the texts of a source that fails to load", async () => {
    const load = vi.fn<HomeAssistant["loadBackendTranslation"]>(
      async (_category, domain) => {
        if (domain === "sensor") {
          throw new Error("no connection");
        }
        return (key) => translations[key] ?? "";
      }
    );
    const page = (await resolveESPHomeWizardTexts(wizard, load)).pages[0];
    expect(page.title).toBe(
      placeholder("sensor::entity_component::temperature::name")
    );
    expect(page.description).toBe("Light");
  });

  it("leaves other texts alone without loading anything", async () => {
    const load = loader();
    const plain: ESPHomeDeviceWizard = {
      pages: [
        {
          title: "[%key:common::config_flow::data::host%]",
          description: "Some [%key:component::sensor::a::b%] text",
          entities: [
            {
              entity_id: null,
              role: "",
              description: "[%key:component::light::title%] first",
            },
            {
              entity_id: null,
              role: "",
              description: "last [%key:component::light::title%]",
            },
          ],
        },
      ],
    };
    expect(await resolveESPHomeWizardTexts(plain, load)).toEqual(plain);
    expect(load).not.toHaveBeenCalled();
  });
});
