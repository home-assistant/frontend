import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  EnergyPreferences,
  MeteredResourceType,
} from "../../../../src/data/energy";
import { METERED_RESOURCES } from "../../../../src/data/energy-resources";
import type { LovelaceSectionConfig } from "../../../../src/data/lovelace/config/section";
import { EnergyResourceViewStrategy } from "../../../../src/panels/energy/strategies/energy-resource-view-strategy";
import { getLovelaceStrategy } from "../../../../src/panels/lovelace/strategies/get-strategy";
import type { HomeAssistant } from "../../../../src/types";
import { createMockHass } from "../../../fixtures/hass";

const collection = vi.hoisted(() => ({
  prefs: undefined as EnergyPreferences | undefined,
  refresh: vi.fn(),
  setDefaultCombineSources: vi.fn(),
}));

vi.mock("../../../../src/data/energy", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getEnergyDataCollection: () => collection,
}));

const hass = {
  ...createMockHass(),
  localize: (key: string) => key,
} as unknown as HomeAssistant;

const prefsFor = (
  resource: MeteredResourceType,
  sources: number
): EnergyPreferences => ({
  sources: Array.from({ length: sources }, (_, i) => ({
    resource,
    type: "meter",
    stat_energy_from: `sensor.${resource}_${i}`,
  })) as EnergyPreferences["sources"],
  devices: [{ resource, stat_consumption: `sensor.${resource}_device` }],
  fixed_costs: [],
});

const generate = async (
  resource: MeteredResourceType,
  hidden_cards?: string[]
) => {
  const view = await EnergyResourceViewStrategy.generate(
    { type: "energy-resource", resource, hidden_cards },
    hass
  );
  return {
    view,
    cards: (view.sections![0] as LovelaceSectionConfig).cards!,
  };
};

describe("EnergyResourceViewStrategy", () => {
  beforeEach(() => {
    collection.setDefaultCombineSources.mockClear();
  });

  it.each(METERED_RESOURCES.map(({ key }) => key))(
    "emits the cards of %s from its sources and devices",
    async (resource) => {
      collection.prefs = prefsFor(resource, 1);
      const { cards } = await generate(resource);

      expect(cards.map((card) => card.type)).toEqual([
        "energy-compare",
        "energy-resource-graph",
        "energy-sources-table",
        "energy-devices-detail-graph",
        "energy-devices-graph",
        "energy-resource-sankey",
      ]);
      expect(
        cards.slice(1).every((card) => card.resource === resource || card.types)
      ).toBe(true);
      expect(cards[2].types).toEqual([resource]);
    }
  );

  it("leaves out the cards hidden by their saved keys", async () => {
    collection.prefs = prefsFor("water", 1);
    const { cards } = await generate("water", [
      "water.energy-water-graph",
      "water.water-sankey",
    ]);
    expect(cards.map((card) => card.type)).toEqual([
      "energy-compare",
      "energy-sources-table",
      "energy-devices-detail-graph",
      "energy-devices-graph",
    ]);
  });

  it("leaves out the source cards without sources", async () => {
    collection.prefs = prefsFor("heat", 0);
    const { cards } = await generate("heat");
    expect(cards.map((card) => card.type)).toEqual([
      "energy-compare",
      "energy-devices-detail-graph",
      "energy-devices-graph",
      "energy-resource-sankey",
    ]);
  });

  it("is empty without sources or devices of the resource", async () => {
    collection.prefs = prefsFor("gas", 1);
    const { cards } = await generate("water");
    expect(cards).toEqual([]);
  });

  it("offers to combine several sources", async () => {
    collection.prefs = prefsFor("gas", 2);
    const { view } = await generate("gas");
    expect(view.footer!.card!.show_combine_sources).toBe(true);
    expect(collection.setDefaultCombineSources).toHaveBeenCalledWith(false);

    collection.prefs = prefsFor("gas", 1);
    const { view: single } = await generate("gas");
    expect(single.footer!.card!.show_combine_sources).toBeUndefined();
  });

  it.each(METERED_RESOURCES.map(({ key }) => key))(
    "keeps the %s view strategy type working",
    async (resource) => {
      collection.prefs = prefsFor(resource, 1);
      const strategy = await getLovelaceStrategy("view", resource);
      expect(await strategy.generate({ type: resource }, hass)).toEqual(
        (await generate(resource)).view
      );
    }
  );
});
