import { describe, expect, it } from "vitest";
import type { LocalizeFunc } from "../../src/common/translations/localize";
import {
  integrationConnectivityIcon,
  integrationConnectivityName,
} from "../../src/data/integration_connectivity";

describe("integrationConnectivityName", () => {
  const localize = ((key: string) => key) as LocalizeFunc;

  it("names a connectivity", () => {
    expect(integrationConnectivityName(localize, "zigbee")).toBe(
      "component.homeassistant.integration_connectivity.zigbee.name"
    );
  });
});

describe("integrationConnectivityIcon", () => {
  const icons = { zigbee: { default: "mdi:zigbee" } };

  it("finds the icon of a connectivity", () => {
    expect(integrationConnectivityIcon(icons, "zigbee")).toBe("mdi:zigbee");
  });

  it("has none for an unknown connectivity, or without icons", () => {
    expect(integrationConnectivityIcon(icons, "matter")).toBeUndefined();
    expect(integrationConnectivityIcon(undefined, "zigbee")).toBeUndefined();
  });
});
