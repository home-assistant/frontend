import { describe, expect, it, vi } from "vitest";
import "../../../../src/panels/lovelace/cards/hui-grid-card";
import type { GridCardConfig } from "../../../../src/panels/lovelace/cards/types";
import type { LovelaceCard } from "../../../../src/panels/lovelace/types";

const { tryCreateCardElement } = vi.hoisted(() => ({
  tryCreateCardElement: vi.fn(() => {
    const el = document.createElement("div") as unknown as LovelaceCard;
    el.setConfig = vi.fn();
    return el;
  }),
}));

vi.mock(
  "../../../../src/panels/lovelace/create-element/create-card-element",
  () => ({
    tryCreateCardElement,
  })
);

const cardSize = (
  count: number,
  config: Partial<GridCardConfig> = {}
): number | Promise<number> => {
  const card = document.createElement("hui-grid-card") as LovelaceCard;
  card.setConfig({
    type: "grid",
    cards: Array.from({ length: count }, () => ({ type: "entity" })),
    ...config,
  });
  return card.getCardSize();
};

describe("hui-grid-card getCardSize", () => {
  it.each([
    [2, 2],
    [3, 2],
    [5, 4],
    [6, 4],
  ])("sizes %s square cards in 3 columns as %s", async (count, size) => {
    expect(await cardSize(count)).toBe(size);
  });

  it("counts a partly filled last row in full", async () => {
    expect(await cardSize(7, { columns: 2 })).toBe(12);
  });

  it("adds the title to the rows", async () => {
    expect(await cardSize(5, { title: "Lights" })).toBe(5);
  });
});
