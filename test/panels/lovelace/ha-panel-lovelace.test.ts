import { afterEach, describe, expect, it, vi } from "vitest";
import { subscribeLovelaceUpdates } from "../../../src/data/lovelace";
import type { LovelaceRawConfig } from "../../../src/data/lovelace/config/types";
import { fetchConfig } from "../../../src/data/lovelace/config/types";
import type { WindowWithPreloads } from "../../../src/data/preloads";
import { provideHass } from "../../../src/fake_data/provide_hass";
import "../../../src/panels/lovelace/ha-panel-lovelace";
import { generateLovelaceDashboardStrategy } from "../../../src/panels/lovelace/strategies/get-strategy";

type LovelacePanel = HTMLElement & {
  hass: unknown;
  panel: { url_path: string; component_name: string; config: { mode: string } };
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
vi.mock(
  "../../../src/panels/lovelace/strategies/get-strategy",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    generateLovelaceDashboardStrategy: vi.fn(),
  })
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
  const dashboard = (panel: LovelacePanel) =>
    panel.shadowRoot!.querySelector("hui-root")!;

  const reconnect = async () => {
    window.dispatchEvent(
      new CustomEvent("connection-status", { detail: "connected" })
    );
    await flush();
  };

  it("keeps the config reference when reconnecting with unchanged raw config", async () => {
    const config = { views: [{ sections: [{ title: "Lights", cards: [] }] }] };
    preloadConfig("dashboard-test", Promise.resolve(config));
    const { panel } = await openPanel("dashboard-test");
    const { lovelace } = dashboard(panel);
    vi.mocked(fetchConfig).mockResolvedValueOnce(structuredClone(config));

    await reconnect();

    expect(fetchConfig).toHaveBeenCalledWith(
      expect.anything(),
      "dashboard-test",
      false
    );
    expect(dashboard(panel).lovelace!.config).toBe(lovelace!.config);
  });

  it("applies changed config on reconnect", async () => {
    const { panel } = await openPanel("dashboard-test");
    vi.mocked(fetchConfig).mockResolvedValueOnce({ views: [{ title: "New" }] });
    await reconnect();
    expect(dashboard(panel).lovelace!.config.views[0].title).toBe("New");
  });

  it("applies changes to picture element style order on reconnect", async () => {
    const config = (style: Record<string, string>) => ({
      views: [
        {
          cards: [
            { type: "picture-elements", elements: [{ type: "icon", style }] },
          ],
        },
      ],
    });
    preloadConfig(
      "dashboard-test",
      Promise.resolve(config({ margin: "0", "margin-left": "8px" }))
    );
    const { panel } = await openPanel("dashboard-test");
    const { lovelace } = dashboard(panel);
    vi.mocked(fetchConfig).mockResolvedValueOnce(
      config({ "margin-left": "8px", margin: "0" })
    );

    await reconnect();

    expect(dashboard(panel).lovelace!.config).not.toBe(lovelace!.config);
  });

  it("applies new views from an unchanged strategy on reconnect", async () => {
    const config = { strategy: { type: "areas" } };
    preloadConfig("dashboard-test", Promise.resolve(config));
    vi.mocked(generateLovelaceDashboardStrategy)
      .mockResolvedValueOnce({ views: [] })
      .mockResolvedValueOnce({ views: [{ title: "Kitchen" }] });
    const { panel } = await openPanel("dashboard-test");
    vi.mocked(fetchConfig).mockResolvedValueOnce(config);
    await reconnect();
    expect(dashboard(panel).lovelace!.config.views[0].title).toBe("Kitchen");
  });

  it.each([
    { url_path: "dashboard-other", config: { mode: "storage" } },
    { url_path: "dashboard-test", config: { mode: "yaml" } },
  ])(
    "replaces identical config after switching to $url_path in $config.mode mode",
    async (changes) => {
      const { panel } = await openPanel("dashboard-test");
      const { lovelace } = dashboard(panel);
      panel.panel = { ...panel.panel, ...changes };
      await reconnect();
      expect(dashboard(panel).lovelace!.config).not.toBe(lovelace!.config);
    }
  );

  it("replaces identical config on manual refresh", async () => {
    const { panel } = await openPanel("dashboard-test");
    const root = dashboard(panel);
    const { config } = root.lovelace!;
    root.dispatchEvent(new CustomEvent("config-refresh"));
    await flush();
    expect(fetchConfig).toHaveBeenCalledWith(
      expect.anything(),
      "dashboard-test",
      true
    );
    expect(root.lovelace!.config).not.toBe(config);
  });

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
