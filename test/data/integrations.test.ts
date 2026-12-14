import { describe, expect, it } from "vitest";
import type { Brands } from "../../src/data/integrations";
import {
  findIntegration,
  mergeCustomIntegrations,
} from "../../src/data/integrations";

const core: Brands = {
  nad: {
    name: "NAD",
    integrations: {
      nad: { integration_type: "hub", name: "NAD" },
      nad_infrared: {
        integration_type: "device",
        name: "NAD Infrared",
        config_flow: true,
      },
    },
  },
  apple: {
    name: "Apple",
    integrations: {
      apple_tv: { integration_type: "device", name: "Apple TV" },
    },
  },
  hue: { integration_type: "hub", name: "Philips Hue", config_flow: true },
  aqara: { name: "Aqara", iot_standards: ["matter", "zigbee"] },
  american_standard: {
    name: "American Standard",
    integrations: {
      nexia: { integration_type: "hub", name: "Nexia" },
      trane: { integration_type: "hub", name: "Trane", config_flow: true },
    },
  },
  trane: {
    name: "Trane",
    integrations: {
      nexia: { integration_type: "hub", name: "Nexia" },
      trane: { integration_type: "hub", name: "Trane", config_flow: true },
    },
  },
};

describe("mergeCustomIntegrations", () => {
  it("keeps a brand when a custom integration replaces its member", () => {
    const custom: Brands = {
      nad: {
        integration_type: "device",
        name: "NAD",
        config_flow: true,
        is_built_in: false,
      },
    };

    const merged = mergeCustomIntegrations(core, custom);

    expect(merged.nad).toEqual({
      name: "NAD",
      integrations: {
        nad: custom.nad,
        nad_infrared: (core.nad as any).integrations.nad_infrared,
      },
    });
    expect(findIntegration(merged, "nad")).toBe(custom.nad);
    expect(findIntegration(merged, "nad_infrared")?.name).toBe("NAD Infrared");
  });

  it("replaces every overridden member of a brand", () => {
    const custom: Brands = {
      nad: { integration_type: "hub", name: "Custom NAD", is_built_in: false },
      nad_infrared: {
        integration_type: "device",
        name: "Custom NAD Infrared",
        config_flow: false,
        is_built_in: false,
      },
    };

    const merged = mergeCustomIntegrations(core, custom);

    expect(merged.nad).toEqual({
      name: "NAD",
      integrations: { nad: custom.nad, nad_infrared: custom.nad_infrared },
    });
    expect(findIntegration(merged, "nad_infrared")).toBe(custom.nad_infrared);
  });

  it("keeps a brand when a custom integration uses the brand's domain", () => {
    const custom: Brands = {
      apple: { integration_type: "hub", name: "Apple", is_built_in: false },
    };

    const merged = mergeCustomIntegrations(core, custom);

    expect(Object.keys((merged.apple as any).integrations)).toEqual([
      "apple_tv",
      "apple",
    ]);
    expect(findIntegration(merged, "apple_tv")?.name).toBe("Apple TV");
    expect(findIntegration(merged, "apple")).toBe(custom.apple);
  });

  it("keeps a protocol-only brand when a custom integration uses its domain", () => {
    const custom: Brands = {
      aqara: { integration_type: "hub", name: "Aqara", is_built_in: false },
    };

    const merged = mergeCustomIntegrations(core, custom);

    expect(merged.aqara).toEqual({
      name: "Aqara",
      iot_standards: ["matter", "zigbee"],
      integrations: { aqara: custom.aqara },
    });
    expect(findIntegration(merged, "aqara")).toBe(custom.aqara);
  });

  it("replaces an overridden integration in every brand that lists it", () => {
    const custom: Brands = {
      trane: {
        integration_type: "hub",
        name: "Custom Trane",
        config_flow: false,
        is_built_in: false,
      },
    };

    const merged = mergeCustomIntegrations(core, custom);

    expect((merged.american_standard as any).integrations.trane).toBe(
      custom.trane
    );
    expect((merged.trane as any).integrations.trane).toBe(custom.trane);
    expect((merged.trane as any).integrations.nexia.name).toBe("Nexia");
    expect(findIntegration(merged, "trane")).toBe(custom.trane);
  });

  it("replaces a core integration and adds new custom integrations", () => {
    const custom: Brands = {
      hue: { integration_type: "hub", name: "Custom Hue", is_built_in: false },
      my_custom: { integration_type: "device", name: "Mine" },
    };

    const merged = mergeCustomIntegrations(core, custom);

    expect(merged.hue).toBe(custom.hue);
    expect(merged.my_custom).toBe(custom.my_custom);
    expect(merged.nad).toBe(core.nad);
  });

  it("does not change the core descriptions", () => {
    const before = structuredClone(core);
    mergeCustomIntegrations(core, {
      nad: { integration_type: "device", name: "NAD" },
      trane: { integration_type: "hub", name: "Custom Trane" },
      aqara: { integration_type: "hub", name: "Aqara" },
    });
    expect(core).toEqual(before);
  });
});
