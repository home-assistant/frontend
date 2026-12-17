import { ContextProvider } from "@lit/context";
import type { HassConfig } from "home-assistant-js-websocket";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCloudStatus } from "../../../../src/data/cloud";
import {
  apiContext,
  configContext,
  connectionContext,
  internationalizationContext,
} from "../../../../src/data/context";
import { saveCoreConfig } from "../../../../src/data/core";
import type { HttpConfigState } from "../../../../src/data/http";
import { fetchHttpConfig } from "../../../../src/data/http";
import { getNetworkUrls } from "../../../../src/data/network";
import "../../../../src/panels/config/network/ha-config-url-form";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantConnection,
  HomeAssistantInternationalization,
} from "../../../../src/types";

vi.mock("../../../../src/components/ha-alert", () => {
  if (!customElements.get("ha-alert")) {
    customElements.define("ha-alert", class extends HTMLElement {});
  }
  return {};
});
vi.mock("../../../../src/components/ha-button", () => {
  if (!customElements.get("ha-button")) {
    customElements.define("ha-button", class extends HTMLElement {});
  }
  return {};
});
vi.mock("../../../../src/components/ha-card", () => {
  if (!customElements.get("ha-card")) {
    customElements.define("ha-card", class extends HTMLElement {});
  }
  return {};
});
vi.mock("../../../../src/components/input/ha-input-copy", () => {
  if (!customElements.get("ha-input-copy")) {
    customElements.define(
      "ha-input-copy",
      class extends HTMLElement {
        public placeholder = "";

        public value = "";

        public reportValidity() {
          return true;
        }
      }
    );
  }
  return {};
});
vi.mock("../../../../src/components/item/ha-list-item-switch", () => {
  if (!customElements.get("ha-list-item-switch")) {
    customElements.define(
      "ha-list-item-switch",
      class extends HTMLElement {
        public checked = false;

        public disabled = false;
      }
    );
  }
  return {};
});

vi.mock("../../../../src/data/cloud", () => ({
  fetchCloudStatus: vi.fn(),
}));
vi.mock("../../../../src/data/core", () => ({
  saveCoreConfig: vi.fn(),
}));
vi.mock("../../../../src/data/http", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchHttpConfig: vi.fn(),
}));
vi.mock("../../../../src/data/network", () => ({
  getNetworkUrls: vi.fn(),
}));

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

const deferred = <T>(): Deferred<T> => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

interface FakeConnection {
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  subscribeEvents: ReturnType<typeof vi.fn>;
  emit: (eventType: string) => void;
}

const createFakeConnection = (): FakeConnection => {
  const listeners = new Map<string, Set<() => void>>();
  return {
    addEventListener: vi.fn((type: string, cb: () => void) => {
      if (!listeners.has(type)) {
        listeners.set(type, new Set());
      }
      listeners.get(type)!.add(cb);
    }),
    removeEventListener: vi.fn((type: string, cb: () => void) => {
      listeners.get(type)?.delete(cb);
    }),
    subscribeEvents: vi.fn(() => Promise.resolve(vi.fn())),
    emit(eventType: string) {
      for (const cb of [...(listeners.get(eventType) ?? [])]) {
        cb();
      }
    },
  };
};

const i18n = {
  localize: (key: string) => key,
  locale: { language: "en" },
} as unknown as HomeAssistantInternationalization;

const flush = async (el: HTMLElement) => {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
  await (el as any).updateComplete;
};

type CoreConfig = HassConfig & { prefer_internal_url?: boolean };

const makeConfig = (overrides: Partial<CoreConfig> = {}): CoreConfig =>
  ({
    components: [],
    config_source: "storage",
    external_url: "https://example.duckdns.org:8123",
    internal_url: "https://homeassistant.local:8123",
    prefer_internal_url: false,
    ...overrides,
  }) as CoreConfig;

describe("ha-config-url-form prefer_internal_url", () => {
  beforeEach(() => {
    vi.mocked(getNetworkUrls).mockResolvedValue({
      internal: "https://homeassistant.local:8123",
      external: "https://example.duckdns.org:8123",
      cloud: null,
    });
    vi.mocked(saveCoreConfig).mockResolvedValue({} as any);
    vi.mocked(fetchCloudStatus).mockResolvedValue({
      logged_in: false,
      http_use_ssl: false,
    } as any);
    vi.mocked(fetchHttpConfig).mockResolvedValue({
      stable: { server_port: 8123, ssl_certificate: "/ssl/fullchain.pem" },
      pending: null,
      revert_at: null,
      active_config_type: "stable",
      default: { server_port: 8123 },
    });
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.clearAllMocks();
  });

  const mountForm = async (configOverrides: Partial<CoreConfig> = {}) => {
    const host = document.createElement("div");
    const connection = createFakeConnection();
    const callWS = vi.fn();

    new ContextProvider(host, {
      context: internationalizationContext,
      initialValue: i18n,
    });
    new ContextProvider(host, {
      context: configContext,
      initialValue: {
        config: makeConfig(configOverrides),
      } as unknown as HomeAssistantConfig,
    });
    new ContextProvider(host, {
      context: apiContext,
      initialValue: { callWS } as unknown as HomeAssistantApi,
    });
    new ContextProvider(host, {
      context: connectionContext,
      initialValue: {
        connection,
        connected: true,
      } as unknown as HomeAssistantConnection,
    });

    const el = document.createElement("ha-config-url-form");
    host.append(el);
    document.body.append(host);
    await flush(el);
    return { el, host, connection };
  };

  it("omits prefer_internal_url from save payload on older Core without the field", async () => {
    const { el } = await mountForm({ prefer_internal_url: undefined });

    await (el as any)._save();

    expect(saveCoreConfig).toHaveBeenCalledWith(expect.any(Function), {
      external_url: "https://example.duckdns.org:8123",
      internal_url: "https://homeassistant.local:8123",
    });
  });

  it("sends prefer_internal_url in save payload only when changed", async () => {
    const { el } = await mountForm({ prefer_internal_url: false });

    await (el as any)._save();
    expect(saveCoreConfig).toHaveBeenLastCalledWith(expect.any(Function), {
      external_url: "https://example.duckdns.org:8123",
      internal_url: "https://homeassistant.local:8123",
    });

    (el as any)._togglePreferInternalUrl({
      currentTarget: { checked: true },
    });
    await (el as any)._save();
    expect(saveCoreConfig).toHaveBeenLastCalledWith(expect.any(Function), {
      external_url: "https://example.duckdns.org:8123",
      internal_url: "https://homeassistant.local:8123",
      prefer_internal_url: true,
    });
  });

  it("sends prefer_internal_url false when disabling a previously enabled setting", async () => {
    vi.mocked(fetchHttpConfig).mockResolvedValue({
      stable: { server_port: 8123 },
      pending: null,
      revert_at: null,
      active_config_type: "stable",
      default: { server_port: 8123 },
    });

    const { el } = await mountForm({ prefer_internal_url: true });

    (el as any)._togglePreferInternalUrl({
      currentTarget: { checked: false },
    });
    await (el as any)._save();

    expect(saveCoreConfig).toHaveBeenCalledWith(expect.any(Function), {
      external_url: "https://example.duckdns.org:8123",
      internal_url: "https://homeassistant.local:8123",
      prefer_internal_url: false,
    });
  });

  it("refetches active HTTP config on http-config-resolved and ready and ignores stale responses", async () => {
    const firstResolve = deferred<HttpConfigState>();
    const secondResolve = deferred<HttpConfigState>();
    const pendingHttps = {
      server_port: 8443,
      ssl_certificate: "/ssl/fullchain.pem",
    };
    const stableHttp = { server_port: 8123 };

    vi.mocked(fetchHttpConfig)
      .mockResolvedValueOnce({
        stable: stableHttp,
        pending: pendingHttps,
        revert_at: "2026-12-17T12:00:00Z",
        active_config_type: "pending",
        default: stableHttp,
      })
      .mockReturnValueOnce(firstResolve.promise)
      .mockReturnValueOnce(secondResolve.promise);

    const { el, connection } = await mountForm({ prefer_internal_url: false });
    expect((el as any)._httpConfig).toEqual(pendingHttps);

    // Trial resolution fires right before disconnect, then reconnect fires a newer fetch
    window.dispatchEvent(new Event("http-config-resolved"));
    connection.emit("ready");
    expect(fetchHttpConfig).toHaveBeenCalledTimes(3);

    secondResolve.resolve({
      stable: stableHttp,
      pending: null,
      revert_at: null,
      active_config_type: "stable",
      default: stableHttp,
    });
    await flush(el);
    expect((el as any)._httpConfig).toEqual(stableHttp);

    // Late resolution of the older fetch must not overwrite the newer plain-HTTP state
    firstResolve.resolve({
      stable: stableHttp,
      pending: pendingHttps,
      revert_at: "2026-12-17T12:00:00Z",
      active_config_type: "pending",
      default: stableHttp,
    });
    await flush(el);
    expect((el as any)._httpConfig).toEqual(stableHttp);
  });

  it("cleans up ready and http-config-resolved listeners on disconnect", async () => {
    const { el, host, connection } = await mountForm({
      prefer_internal_url: false,
    });
    expect(fetchHttpConfig).toHaveBeenCalledTimes(1);

    host.remove();
    expect(connection.removeEventListener).toHaveBeenCalledWith(
      "ready",
      expect.any(Function)
    );

    window.dispatchEvent(new Event("http-config-resolved"));
    connection.emit("ready");
    await flush(el);

    expect(fetchHttpConfig).toHaveBeenCalledTimes(1);
  });
});
