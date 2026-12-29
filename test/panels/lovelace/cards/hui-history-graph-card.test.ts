import { describe, expect, it, vi } from "vitest";
import "../../../../src/panels/lovelace/cards/hui-history-graph-card";
import type { HistoryGraphCardConfig } from "../../../../src/panels/lovelace/cards/types";
import type { LovelaceCard } from "../../../../src/panels/lovelace/types";

// getCardSize() decides which masonry column the cards after the history
// graph go to, so the title has to add to the rows of the entities.

// Bundler-defined globals the card's import graph reads at eval time.
vi.hoisted(() => {
  Object.assign(globalThis, {
    __STATIC_PATH__: "/",
    __HASS_URL__: "",
    __BUILD__: "modern",
    __VERSION__: "test",
    __BACKWARDS_COMPAT__: false,
    __SUPERVISOR__: false,
    __NAMESPACE__: "frontend",
  });
});

const ENTITIES = ["sensor.living_room", "sensor.kitchen", "sensor.bedroom"];

const cardSize = (config: Partial<HistoryGraphCardConfig>) => {
  const card = document.createElement("hui-history-graph-card") as LovelaceCard;
  card.setConfig({
    type: "history-graph",
    entities: ENTITIES,
    ...config,
  });
  return card.getCardSize();
};

describe("hui-history-graph-card getCardSize", () => {
  it("gives each entity 2 rows", () => {
    expect(cardSize({})).toBe(6);
  });

  it("adds 2 rows for the title", () => {
    expect(cardSize({ title: "Temperatures" })).toBe(8);
  });

  it("adds the title to a single entity", () => {
    expect(
      cardSize({ title: "Temperature", entities: ["sensor.living_room"] })
    ).toBe(4);
  });
});
