import { ContextProvider } from "@lit/context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../../src/data/context";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
} from "../../../../src/types";
import type * as HostModule from "../../../../src/data/hassio/host";
import type * as MountsModule from "../../../../src/data/supervisor/mounts";
import {
  fetchHassioHostInfo,
  fetchHostDisksUsage,
} from "../../../../src/data/hassio/host";
import {
  fetchSupervisorMounts,
  SupervisorMountState,
  SupervisorMountType,
  SupervisorMountUsage,
} from "../../../../src/data/supervisor/mounts";
import "../../../../src/panels/config/storage/ha-config-section-storage";

// Heavy children are irrelevant here and drag in echarts / ResizeObserver.
vi.mock("../../../../src/panels/config/storage/storage-breakdown-chart", () => {
  customElements.define(
    "storage-breakdown-chart",
    class extends HTMLElement {}
  );
  return {};
});
vi.mock("../../../../src/layouts/hass-subpage", () => {
  customElements.define("hass-subpage", class extends HTMLElement {});
  return {};
});
vi.mock("../../../../src/panels/config/core/ha-config-analytics", () => ({}));
vi.mock("../../../../src/components/ha-segmented-bar", () => {
  customElements.define("ha-segmented-bar", class extends HTMLElement {});
  return {};
});
vi.mock("../../../../src/components/ha-card", () => {
  customElements.define("ha-card", class extends HTMLElement {});
  return {};
});
vi.mock("../../../../src/components/ha-alert", () => {
  customElements.define("ha-alert", class extends HTMLElement {});
  return {};
});
vi.mock("../../../../src/components/ha-button", () => {
  customElements.define("ha-button", class extends HTMLElement {});
  return {};
});
vi.mock("../../../../src/components/chips/ha-assist-chip", () => {
  customElements.define("ha-assist-chip", class extends HTMLElement {});
  return {};
});
vi.mock("../../../../src/components/ha-icon-button", () => {
  customElements.define("ha-icon-button", class extends HTMLElement {});
  return {};
});
vi.mock("../../../../src/components/ha-icon-next", () => {
  customElements.define("ha-icon-next", class extends HTMLElement {});
  return {};
});
vi.mock("../../../../src/components/ha-svg-icon", () => {
  customElements.define("ha-svg-icon", class extends HTMLElement {});
  return {};
});
vi.mock("../../../../src/components/ha-bar", () => {
  customElements.define("ha-bar", class extends HTMLElement {});
  return {};
});
vi.mock("../../../../src/components/ha-spinner", () => {
  customElements.define("ha-spinner", class extends HTMLElement {});
  return {};
});

vi.mock("../../../../src/data/hassio/host", async (importOriginal) => ({
  ...(await importOriginal<typeof HostModule>()),
  fetchHassioHostInfo: vi.fn(),
  fetchHostDisksUsage: vi.fn(),
}));

vi.mock("../../../../src/data/supervisor/mounts", async (importOriginal) => ({
  ...(await importOriginal<typeof MountsModule>()),
  fetchSupervisorMounts: vi.fn(),
  reloadSupervisorMount: vi.fn(),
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

const mount = (name: string, state: SupervisorMountState) => ({
  name,
  usage: SupervisorMountUsage.MEDIA,
  type: SupervisorMountType.CIFS,
  server: `${name}.local`,
  port: 445,
  share: "media",
  state,
});

const i18n = {
  localize: (key: string, params?: Record<string, unknown>) =>
    key === "ui.panel.config.storage.detailed_description"
      ? `${params!.used} of ${params!.total} used`
      : key,
  // _renderDiskLifeTime formats a percentage, which needs the locale.
  locale: { language: "en" },
} as unknown as HomeAssistantInternationalization;

const nextTask = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

describe("ha-config-section-storage per-mount usage", () => {
  let usageCalls: Record<string, Deferred<any>>;

  beforeEach(() => {
    usageCalls = {};
    vi.mocked(fetchHassioHostInfo).mockResolvedValue({
      features: ["mount"],
      disk_life_time: 5,
    } as any);
    vi.mocked(fetchSupervisorMounts).mockResolvedValue({
      default_backup_mount: null,
      mounts: [
        mount("alpha", SupervisorMountState.ACTIVE),
        mount("beta", SupervisorMountState.ACTIVE),
        mount("broken", SupervisorMountState.FAILED),
      ],
    } as any);
    vi.mocked(fetchHostDisksUsage).mockImplementation(
      (_callWS, disk = "default") => {
        // The panel's own disk-metrics call must not interfere with the row calls.
        if (disk === "default") {
          return new Promise(() => {
            // never settles
          });
        }
        usageCalls[disk] = deferred<any>();
        return usageCalls[disk].promise;
      }
    );
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.clearAllMocks();
  });

  const render = async () => {
    const host = document.createElement("div");
    new ContextProvider(host, {
      context: internationalizationContext,
      initialValue: i18n,
    });
    new ContextProvider(host, {
      context: configContext,
      initialValue: {
        config: { components: ["hassio"] },
      } as unknown as HomeAssistantConfig,
    });
    new ContextProvider(host, {
      context: apiContext,
      initialValue: { callWS: vi.fn() } as unknown as HomeAssistantApi,
    });
    const el = document.createElement("ha-config-section-storage");
    host.append(el);
    document.body.append(host);
    await nextTask();
    await (el as any).updateComplete;
    return el as HTMLElement;
  };

  it("asks only active mounts for usage", async () => {
    await render();
    const asked = vi
      .mocked(fetchHostDisksUsage)
      .mock.calls.map((call) => call[1])
      .filter((disk) => disk !== "default");
    expect(asked).toEqual(["alpha", "beta"]);
    expect(asked).not.toContain("broken");
  });
});
