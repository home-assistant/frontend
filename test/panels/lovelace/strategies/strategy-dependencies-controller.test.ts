import { ReactiveElement } from "lit";
import { customElement } from "lit/decorators";
import { afterEach, describe, expect, it, vi } from "vitest";
import { provideHass } from "../../../../src/fake_data/provide_hass";
import "../../../../src/panels/lovelace/sections/hui-section";
import { StrategyDependenciesController } from "../../../../src/panels/lovelace/strategies/strategy-dependencies-controller";

// These modules require layout observers and a worker in the browser.
vi.mock("../../../../src/components/skeleton/ha-skeleton-overlay", () => ({}));
vi.mock("../../../../src/resources/render-markdown", () => ({
  renderMarkdown: vi.fn(async () => []),
}));

@customElement("ll-strategy-section-test-reconnect-strategy")
class TestReconnectStrategy extends HTMLElement {
  static registryDependencies = [];

  static generate = vi.fn();
}

@customElement("test-strategy-dependencies-host")
class TestStrategyHost extends ReactiveElement {}

declare global {
  interface HTMLElementTagNameMap {
    "ll-strategy-section-test-reconnect-strategy": TestReconnectStrategy;
    "test-strategy-dependencies-host": TestStrategyHost;
  }
}

afterEach(() => {
  document.body.replaceChildren();
  TestReconnectStrategy.generate.mockReset();
});

const createController = (regenerateOnReconnect?: boolean) => {
  const parent = document.createElement("div");
  const hass = provideHass(parent);
  const host = new TestStrategyHost();
  const onRegenerate = vi.fn();
  const controller = new StrategyDependenciesController(host, {
    onRegenerate,
    regenerateOnReconnect,
  });

  document.body.append(parent);
  parent.append(host);
  controller.setStrategy("section", { type: "custom:test-reconnect-strategy" });
  return { hass, controller, host, parent, onRegenerate };
};

describe("strategy reconnect regeneration", () => {
  it("retries a strategy with no registry dependencies on reconnect", () => {
    const { hass, controller, onRegenerate } = createController(true);
    expect(onRegenerate).not.toHaveBeenCalled();

    hass.updateHass({ connected: false });
    expect(onRegenerate).not.toHaveBeenCalled();

    hass.updateHass({ connected: true });
    expect(onRegenerate).toHaveBeenCalledTimes(1);

    controller.clear();
    hass.updateHass({ connected: false });
    hass.updateHass({ connected: true });
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });

  it("recovers a failed strategy section without replacing unchanged cards", async () => {
    const parent = document.createElement("div");
    const hass = provideHass(parent);
    const section = document.createElement("hui-section");
    section.hass = hass;
    section.preview = true;
    section.config = { strategy: { type: "custom:test-reconnect-strategy" } };
    TestReconnectStrategy.generate
      .mockRejectedValueOnce(new Error("Connection dropped"))
      .mockImplementation(async () => ({
        cards: [{ type: "markdown", content: "Recovered" }],
      }));

    document.body.append(parent);
    parent.append(section);

    const card = () => section.querySelector("hui-grid-section")?.cards[0];
    const reconnect = () => {
      hass.updateHass({ connected: false });
      hass.updateHass({ connected: true });
    };
    await vi.waitFor(() =>
      expect(card()?.config?.content).toContain("Connection dropped")
    );

    reconnect();
    await vi.waitFor(() => expect(card()?.config?.content).toBe("Recovered"));
    const recoveredCard = card();

    reconnect();
    await vi.waitFor(() =>
      expect(TestReconnectStrategy.generate).toHaveBeenCalledTimes(3)
    );
    await TestReconnectStrategy.generate.mock.results[2].value;
    expect(card()).toBe(recoveredCard);

    // Applying a config change supersedes the pending reconnect retry.
    vi.useFakeTimers();
    try {
      reconnect();
      section.config = { cards: [{ type: "markdown", content: "Manual" }] };
      await section.updateComplete;
      const manualCard = card();
      expect(manualCard?.config?.content).toBe("Manual");
      await vi.advanceTimersByTimeAsync(200);
      expect(card()).toBe(manualCard);
    } finally {
      vi.useRealTimers();
    }
  });

  it("detects a reconnect while the strategy host was detached", () => {
    const { hass, host, parent, onRegenerate } = createController(true);
    host.remove();
    hass.updateHass({ connected: false });
    hass.connection.socket = { ...hass.connection.socket! };
    hass.updateHass({ connected: true });
    expect(onRegenerate).not.toHaveBeenCalled();

    parent.append(host);
    expect(onRegenerate).toHaveBeenCalledTimes(1);

    host.remove();
    parent.append(host);
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });

  it("only retries on reconnect when enabled", () => {
    const { hass, onRegenerate } = createController();
    hass.updateHass({ connected: false });
    hass.updateHass({ connected: true });
    expect(onRegenerate).not.toHaveBeenCalled();
  });

  it("waits for Core to finish starting before retrying", () => {
    const { hass, onRegenerate } = createController(true);
    hass.updateHass({
      connected: false,
      config: { ...hass.config, state: "STARTING" },
    });
    hass.updateHass({ connected: true });
    expect(onRegenerate).not.toHaveBeenCalled();

    hass.updateHass({ config: { ...hass.config, state: "RUNNING" } });
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });
});
