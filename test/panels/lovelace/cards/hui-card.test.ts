import { afterEach, describe, expect, it, vi } from "vitest";
import "../../../../src/panels/lovelace/cards/hui-card";
import type { HuiCard } from "../../../../src/panels/lovelace/cards/hui-card";
import type { LovelaceCardConfig } from "../../../../src/data/lovelace/config/card";
import type { LovelaceCard } from "../../../../src/panels/lovelace/types";
import { createMockEntityState, createMockHass } from "../../../fixtures/hass";

const { tryCreateCardElement } = vi.hoisted(() => ({
  tryCreateCardElement: vi.fn(),
}));

vi.mock(
  "../../../../src/panels/lovelace/create-element/create-card-element",
  () => ({
    tryCreateCardElement,
    estimatedCardHeight: () => undefined,
  })
);

// The skeleton overlay around each card observes its size
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe = vi.fn();

    unobserve = vi.fn();

    disconnect = vi.fn();
  }
);
vi.stubGlobal(
  "IntersectionObserver",
  class {
    observe = vi.fn();

    unobserve = vi.fn();

    disconnect = vi.fn();
  }
);

const makeTestCard = () => {
  const events: string[] = [];
  const el = document.createElement("div") as unknown as LovelaceCard &
    HTMLDivElement & { events: string[] };
  el.events = events;
  el.setConfig = vi.fn();
  return el;
};

afterEach(() => {
  document.body.replaceChildren();
  vi.clearAllMocks();
});

describe("hui-card visibility initialization", () => {
  it("does not attach a hidden card child during load before connecting", () => {
    const child = makeTestCard();
    tryCreateCardElement.mockReturnValue(child);

    const hass = createMockHass({
      "light.kitchen": createMockEntityState("light.kitchen", "off"),
    });

    const card = document.createElement("hui-card") as HuiCard;
    card.hass = hass;
    card.config = {
      type: "picture",
      visibility: [
        { condition: "state", entity: "light.kitchen", state: "on" },
      ],
    } as LovelaceCardConfig;

    // Load while detached, matching how hui-view builds cards before mounting.
    card.load();

    expect(card.contains(child)).toBe(false);
    expect(card.hidden).toBe(true);
    expect(child.parentElement).toBeNull();

    // Connecting the wrapper keeps the hidden child detached until visible.
    document.body.appendChild(card);
    expect(card.hidden).toBe(true);
    expect(child.parentElement).toBeNull();

    // Once the condition becomes true while connected, the child is attached.
    card.hass = createMockHass({
      "light.kitchen": createMockEntityState("light.kitchen", "on"),
    });
    expect(card.hidden).toBe(false);
    expect(child.parentElement).toBe(card.querySelector("ha-skeleton-overlay"));
  });

  it("evaluates entity_id shorthand visibility when hass is set after load", () => {
    const child = makeTestCard();
    tryCreateCardElement.mockReturnValue(child);

    const card = document.createElement("hui-card") as HuiCard;
    card.config = {
      type: "entities",
      entity: "light.kitchen",
      visibility: [{ condition: "state", state: "on" }],
    } as LovelaceCardConfig;

    card.load();
    expect(card.contains(child)).toBe(false);

    card.hass = createMockHass({
      "light.kitchen": createMockEntityState("light.kitchen", "off"),
    });

    expect(card.contains(child)).toBe(false);
    expect(card.hidden).toBe(true);
    expect(child.parentElement).toBeNull();
  });
});
