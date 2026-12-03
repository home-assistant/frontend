import type { HassEntities, HassEntity } from "home-assistant-js-websocket";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../../../src/panels/lovelace/cards/hui-tile-card";
import type { HuiTileCard } from "../../../../src/panels/lovelace/cards/hui-tile-card";
import type { LovelaceCardFeatureConfig } from "../../../../src/panels/lovelace/card-features/types";
import type {
  LovelaceCard,
  LovelaceGridOptions,
} from "../../../../src/panels/lovelace/types";
import type { TileCardConfig } from "../../../../src/panels/lovelace/cards/types";
import type { HomeAssistant } from "../../../../src/types";

// getCardSize() and getGridOptions() drive how much space the tile card claims
// in masonry and sections views. In "inline" mode the first feature shares the
// name row and the remaining features are laid out two per row below it, so the
// counting differs from "bottom" mode; these tests pin that arithmetic down.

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

const features = (count: number): LovelaceCardFeatureConfig[] =>
  Array.from(
    { length: count },
    () => ({ type: "toggle" }) as LovelaceCardFeatureConfig
  );

const makeCard = (config: Partial<TileCardConfig>): LovelaceCard => {
  const card = document.createElement("hui-tile-card") as LovelaceCard;
  card.setConfig({
    type: "tile",
    entity: "light.test",
    ...config,
  } as TileCardConfig);
  return card;
};

describe("hui-tile-card getCardSize", () => {
  it("is 1 for a bare tile", () => {
    expect(makeCard({}).getCardSize()).toBe(1);
  });

  it("adds a row for the vertical layout", () => {
    expect(makeCard({ vertical: true }).getCardSize()).toBe(2);
  });

  it("counts every feature in bottom mode", () => {
    expect(
      makeCard({
        features_position: "bottom",
        features: features(3),
      }).getCardSize()
    ).toBe(4);
  });

  it("pairs the features below the inline one", () => {
    const sizes = [1, 2, 3, 4, 5, 6].map((count) =>
      makeCard({
        features_position: "inline",
        features: features(count),
      }).getCardSize()
    );
    expect(sizes).toEqual([1, 2, 2, 3, 3, 4]);
  });

  it("does not add rows for a single inline feature", () => {
    expect(
      makeCard({
        features_position: "inline",
        features: features(1),
      }).getCardSize()
    ).toBe(1);
  });

  it("does not add rows for inline mode with no features", () => {
    expect(
      makeCard({
        features_position: "inline",
        features: features(0),
      }).getCardSize()
    ).toBe(1);
  });

  it("ignores inline mode when the layout is vertical", () => {
    // vertical forces bottom positioning, so all features are stacked
    expect(
      makeCard({
        vertical: true,
        features_position: "inline",
        features: features(2),
      }).getCardSize()
    ).toBe(4);
  });
});

describe("hui-tile-card getGridOptions", () => {
  const gridOptions = (config: Partial<TileCardConfig>): LovelaceGridOptions =>
    makeCard(config).getGridOptions!();

  it("is a single 6-wide row for a bare tile", () => {
    expect(gridOptions({})).toEqual({
      columns: 6,
      rows: 1,
      min_columns: 6,
      min_rows: 1,
    });
  });

  it("adds one row per feature in bottom mode", () => {
    expect(
      gridOptions({ features_position: "bottom", features: features(3) })
    ).toEqual({
      columns: 6,
      rows: 4,
      min_columns: 6,
      min_rows: 4,
    });
  });

  it("widens to 12 columns and pairs the extra features in inline mode", () => {
    expect(
      gridOptions({ features_position: "inline", features: features(3) })
    ).toEqual({
      columns: 6,
      rows: 2,
      min_columns: 12,
      min_rows: 2,
    });
  });

  it("adds a row per pair of features below the inline one", () => {
    const rows = [1, 2, 3, 4, 5, 6].map(
      (count) =>
        gridOptions({ features_position: "inline", features: features(count) })
          .rows
    );
    expect(rows).toEqual([1, 2, 2, 3, 3, 4]);
  });

  it("keeps a single row for one inline feature", () => {
    expect(
      gridOptions({ features_position: "inline", features: features(1) })
    ).toEqual({
      columns: 6,
      rows: 1,
      min_columns: 12,
      min_rows: 1,
    });
  });

  it("stacks all features and narrows columns in vertical mode", () => {
    // vertical forces bottom positioning and adds its own row
    expect(
      gridOptions({
        vertical: true,
        features_position: "inline",
        features: features(2),
      })
    ).toEqual({
      columns: 6,
      rows: 4,
      min_columns: 3,
      min_rows: 4,
    });
  });
});

// shouldUpdate gates re-renders on unrelated entity updates while preserving
// timer-finish detection, zone badge updates for person/device_tracker, and
// hass forwarding to custom card features.
describe("hui-tile-card update gating", () => {
  const mounted: HuiTileCard[] = [];

  const makeState = (
    entityId: string,
    state: string,
    attributes: Record<string, unknown> = {}
  ): HassEntity =>
    ({
      entity_id: entityId,
      state,
      attributes,
      last_changed: "",
      last_updated: "",
      context: { id: "", parent_id: null, user_id: null },
    }) as HassEntity;

  const makeHass = (states: HassEntities): HomeAssistant =>
    ({
      connected: true,
      themes: { darkMode: false, themes: {}, default_theme: "default" },
      locale: { language: "en" },
      localize: (key: string) => key,
      config: { state: "RUNNING" },
      hassUrl: (path = "") => path,
      formatEntityState: (stateObj: HassEntity) => stateObj.state,
      formatEntityAttributeName: (_s: HassEntity, attr: string) => attr,
      formatEntityAttributeValue: (stateObj: HassEntity, attr: string) =>
        String(stateObj.attributes[attr] ?? ""),
      formatEntityName: (stateObj: HassEntity) => stateObj.entity_id,
      entities: {},
      states,
    }) as unknown as HomeAssistant;

  const mountCard = async (
    config: Partial<TileCardConfig>,
    hass: HomeAssistant
  ): Promise<HuiTileCard> => {
    const card = document.createElement("hui-tile-card") as HuiTileCard;
    card.setConfig({
      type: "tile",
      entity: "light.test",
      ...config,
    } as TileCardConfig);
    card.hass = hass;
    document.body.appendChild(card);
    mounted.push(card);
    await card.updateComplete;
    return card;
  };

  afterEach(() => {
    mounted.forEach((el) => el.remove());
    mounted.length = 0;
    vi.restoreAllMocks();
  });

  it("skips re-rendering on unrelated entity updates and updates on its own entity or formatter changes", async () => {
    const light = makeState("light.test", "off");
    const initialHass = makeHass({
      "light.test": light,
      "sensor.other": makeState("sensor.other", "1"),
    });
    const card = await mountCard({ entity: "light.test" }, initialHass);
    const renderSpy = vi.spyOn(
      card as unknown as { render: () => unknown },
      "render"
    );

    card.hass = {
      ...initialHass,
      states: {
        "light.test": light,
        "sensor.other": makeState("sensor.other", "2"),
      },
    };
    await card.updateComplete;
    expect(renderSpy).not.toHaveBeenCalled();

    card.hass = {
      ...card.hass,
      states: {
        ...card.hass.states,
        "light.test": makeState("light.test", "on"),
      },
    };
    await card.updateComplete;
    expect(renderSpy).toHaveBeenCalledTimes(1);

    card.hass = {
      ...card.hass,
      formatEntityName: (stateObj: HassEntity) =>
        `Renamed ${stateObj.entity_id}`,
    };
    await card.updateComplete;
    expect(renderSpy).toHaveBeenCalledTimes(2);
  });

  it("detects timer completion after skipping unrelated entity updates", async () => {
    const finishesAt = new Date(Date.now() - 1000).toISOString();
    const activeTimer = makeState("timer.kitchen", "active", {
      finishes_at: finishesAt,
    });
    const initialHass = makeHass({
      "timer.kitchen": activeTimer,
      "sensor.other": makeState("sensor.other", "1"),
    });
    const card = await mountCard({ entity: "timer.kitchen" }, initialHass);

    // Unrelated update is skipped.
    card.hass = {
      ...initialHass,
      states: {
        "timer.kitchen": activeTimer,
        "sensor.other": makeState("sensor.other", "2"),
      },
    };
    await card.updateComplete;

    // Timer transitions from active to idle right after finishing.
    card.hass = {
      ...card.hass,
      states: {
        ...card.hass.states,
        "timer.kitchen": makeState("timer.kitchen", "idle", {
          last_transition: "finished",
        }),
      },
    };
    await card.updateComplete;

    expect(
      (card as unknown as { _timerFinished: boolean })._timerFinished
    ).toBe(true);
  });

  it("re-renders a person tile when its active zone changes while skipping unrelated entities", async () => {
    const person = makeState("person.alex", "Work");
    const workZone = makeState("zone.work", "1", {
      friendly_name: "Work",
      icon: "mdi:briefcase",
    });
    const initialHass = makeHass({
      "person.alex": person,
      "zone.work": workZone,
      "sensor.other": makeState("sensor.other", "1"),
    });
    const card = await mountCard({ entity: "person.alex" }, initialHass);
    const renderSpy = vi.spyOn(
      card as unknown as { render: () => unknown },
      "render"
    );

    card.hass = {
      ...initialHass,
      states: {
        "person.alex": person,
        "zone.work": workZone,
        "sensor.other": makeState("sensor.other", "2"),
      },
    };
    await card.updateComplete;
    expect(renderSpy).not.toHaveBeenCalled();

    card.hass = {
      ...card.hass,
      states: {
        ...card.hass.states,
        "zone.work": makeState("zone.work", "1", {
          friendly_name: "Work",
          icon: "mdi:office-building",
        }),
      },
    };
    await card.updateComplete;
    expect(renderSpy).toHaveBeenCalledTimes(1);
  });

  it("forwards hass to custom card features without re-rendering the tile card", async () => {
    const light = makeState("light.test", "off");
    const initialHass = makeHass({
      "light.test": light,
      "sensor.other": makeState("sensor.other", "1"),
    });
    const card = await mountCard(
      {
        entity: "light.test",
        features: [
          { type: "custom:my-feature" } as unknown as LovelaceCardFeatureConfig,
        ],
      },
      initialHass
    );
    const renderSpy = vi.spyOn(
      card as unknown as { render: () => unknown },
      "render"
    );
    const cardFeatures = card.shadowRoot!.querySelector("hui-card-features")!;

    const nextHass = {
      ...initialHass,
      states: {
        "light.test": light,
        "sensor.other": makeState("sensor.other", "2"),
      },
    };
    card.hass = nextHass;
    await card.updateComplete;

    expect(renderSpy).not.toHaveBeenCalled();
    expect(cardFeatures.hass).toBe(nextHass);
  });
});
