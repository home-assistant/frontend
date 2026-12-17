import { afterEach, describe, expect, it, vi } from "vitest";
import { subscribeLovelaceUpdates } from "../../../src/data/lovelace";
import type { LovelaceRawConfig } from "../../../src/data/lovelace/config/types";
import { fetchConfig } from "../../../src/data/lovelace/config/types";
import type { WindowWithPreloads } from "../../../src/data/preloads";
import { provideHass } from "../../../src/fake_data/provide_hass";
import "../../../src/panels/lovelace/ha-panel-lovelace";

type LovelacePanel = HTMLElement & {
  hass: unknown;
  panel: unknown;
  updateComplete: Promise<boolean>;
};

// The dashboard loading screen measures its width while the config loads
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe = vi.fn();

    unobserve = vi.fn();

    disconnect = vi.fn();
  }
);
vi.mock("../../../src/panels/lovelace/hui-root", () => ({}));
vi.mock("../../../src/layouts/hass-loading-screen", () => ({}));
vi.mock("../../../src/layouts/hass-error-screen", () => ({}));
vi.mock("../../../src/data/lovelace", () => ({
  subscribeLovelaceUpdates: vi.fn(),
}));
vi.mock("../../../src/data/lovelace/config/types", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchConfig: vi.fn(),
}));
vi.mock("../../../src/data/lovelace/resource", () => ({
  fetchResources: vi.fn(async () => []),
}));
vi.mock("../../../src/panels/lovelace/common/load-resources", () => ({
  loadLovelaceResources: vi.fn(),
}));

const flush = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve);
  });

const openPanel = async (urlPath: string) => {
  let notifyUpdated: () => void = () => undefined;
  const unsub = vi.fn(async () => {
    notifyUpdated = () => undefined;
  });
  vi.mocked(subscribeLovelaceUpdates).mockImplementation(
    (_conn, _urlPath, onChange) => {
      notifyUpdated = onChange;
      return Promise.resolve(unsub);
    }
  );
  vi.mocked(fetchConfig).mockResolvedValue({ views: [{ cards: [] }] });

  const host = document.createElement("div");
  const hass = provideHass(host);
  document.body.append(host);
  const panel = document.createElement(
    "ha-panel-lovelace"
  ) as unknown as LovelacePanel;
  panel.hass = hass;
  panel.panel = {
    url_path: urlPath,
    component_name: "lovelace",
    config: { mode: "storage" },
  };
  host.append(panel);
  await panel.updateComplete;
  await flush();
  return { host, panel, unsub, notifyUpdated: () => notifyUpdated() };
};

const preloadWindow = window as WindowWithPreloads;

const preloadConfig = (
  urlPath: string,
  confProm: Promise<LovelaceRawConfig>
) => {
  confProm.catch(() => undefined);
  preloadWindow.llConfUrlPath = urlPath;
  preloadWindow.llConfProm = confProm;
};

afterEach(() => {
  document.body.replaceChildren();
  vi.clearAllMocks();
  delete preloadWindow.llConfProm;
  delete preloadWindow.llConfUrlPath;
});

describe("ha-panel-lovelace config preload", () => {
  it("uses the preloaded config of its own dashboard", async () => {
    preloadConfig("dashboard-test", Promise.resolve({ views: [] }));
    await openPanel("dashboard-test");
    expect(fetchConfig).not.toHaveBeenCalled();
    expect(preloadWindow.llConfProm).toBeUndefined();
  });

  it("ignores the preloaded config of another dashboard", async () => {
    preloadConfig("dashboard-other", Promise.resolve({ views: [] }));
    await openPanel("dashboard-test");
    expect(fetchConfig).toHaveBeenCalledTimes(1);
    expect(fetchConfig).toHaveBeenCalledWith(
      expect.anything(),
      "dashboard-test",
      false
    );
    expect(preloadWindow.llConfProm).toBeUndefined();
  });

  it("fetches the config again when its preload failed", async () => {
    preloadConfig("dashboard-test", Promise.reject(new Error("closed")));
    await openPanel("dashboard-test");
    expect(fetchConfig).toHaveBeenCalledTimes(1);
    expect(fetchConfig).toHaveBeenCalledWith(
      expect.anything(),
      "dashboard-test",
      false
    );
  });
});

describe("ha-panel-lovelace config updates", () => {
  it("refetches the cached lovelace dashboard when it was updated while away", async () => {
    const { host, panel, unsub, notifyUpdated } = await openPanel("lovelace");
    expect(fetchConfig).toHaveBeenCalledTimes(1);

    // Navigate away: the panel resolver keeps this element cached.
    panel.remove();
    await flush();
    expect(unsub).not.toHaveBeenCalled();

    // Config saved from elsewhere, e.g. "Add to dashboard" on a device page.
    notifyUpdated();
    expect(fetchConfig).toHaveBeenCalledTimes(1);

    host.append(panel);
    await flush();
    expect(fetchConfig).toHaveBeenCalledTimes(2);

    // Coming back again without a change uses the cached config.
    panel.remove();
    host.append(panel);
    await flush();
    expect(fetchConfig).toHaveBeenCalledTimes(2);
  });

  it("unsubscribes other dashboards when they are removed", async () => {
    const { panel, unsub } = await openPanel("dashboard-test");
    panel.remove();
    await flush();
    expect(unsub).toHaveBeenCalledTimes(1);
  });
});

describe("ha-panel-lovelace strategy dependencies", () => {
  it("regenerates via context dependencies and ignores hass.states updates", async () => {
    const generate = vi.fn(async () => ({ views: [{ cards: [] }] }));
    const tag = "ll-strategy-dashboard-ctx-test";
    if (!customElements.get(tag)) {
      customElements.define(
        tag,
        class extends HTMLElement {
          static registryDependencies = ["areas"] as const;

          static generate = generate;
        }
      );
    }

    vi.mocked(subscribeLovelaceUpdates).mockResolvedValue(vi.fn());
    vi.mocked(fetchConfig).mockResolvedValue({
      strategy: { type: "custom:ctx-test" },
    });

    const host = document.createElement("div");
    const hass = provideHass(host);
    document.body.append(host);
    const panel = document.createElement(
      "ha-panel-lovelace"
    ) as unknown as LovelacePanel;
    panel.hass = hass;
    panel.panel = {
      url_path: "dashboard-strategy-test",
      component_name: "lovelace",
      config: { mode: "storage" },
    };
    host.append(panel);
    await panel.updateComplete;
    await flush();

    expect(generate).toHaveBeenCalledTimes(1);

    // State and undeclared registry updates must not regenerate
    hass.updateHass({ states: {}, floors: {} });
    panel.hass = { ...hass };
    await new Promise((resolve) => {
      setTimeout(resolve, 250);
    });
    expect(generate).toHaveBeenCalledTimes(1);

    // Declared dependency update via context triggers debounced regeneration
    hass.updateHass({ areas: {} });
    await new Promise((resolve) => {
      setTimeout(resolve, 250);
    });
    expect(generate).toHaveBeenCalledTimes(2);
  });
});
