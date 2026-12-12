import { beforeEach, describe, expect, it, vi } from "vitest";
import { navigate } from "../../src/common/navigate";
import { reloadForUpdate } from "../../src/util/recover-stale-build";

// The theme mixin reads the color scheme when the module loads.
vi.hoisted(() => {
  window.matchMedia = (() => ({ matches: false })) as any;
});

// The translations mixin fetches the default language when the module loads.
vi.mock("../../src/util/common-translation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getTranslation: vi.fn(() => Promise.resolve({ language: "en", data: {} })),
}));

vi.mock("../../src/common/navigate", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  navigate: vi.fn(() => Promise.resolve(true)),
}));

vi.mock("../../src/util/recover-stale-build", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  reloadForUpdate: vi.fn(),
}));

await import("../../src/layouts/home-assistant");

const PANELS = { config: {}, energy: {} };

// Protects the reload after a Core update: during startup, Core answers a
// reload with a 404 for each panel that is not registered yet.
describe("home-assistant reload for an update", () => {
  let el: Record<string, any>;

  const reloadOn = (panelUrl: string, panels: Promise<object>) => {
    el._panelUrl = panelUrl;
    return el._reloadForUpdate({ sendMessagePromise: () => panels });
  };

  beforeEach(() => {
    vi.mocked(navigate).mockClear();
    vi.mocked(reloadForUpdate).mockClear();
    window.isDirtyState = false;
    el = document.createElement("home-assistant") as unknown as Record<
      string,
      any
    >;
  });

  it("reloads the current page when Core has its panel", async () => {
    await reloadOn("energy", Promise.resolve(PANELS));

    expect(navigate).not.toHaveBeenCalled();
    expect(reloadForUpdate).toHaveBeenCalledTimes(1);
  });

  it("goes to the root first when Core does not have the panel", async () => {
    vi.mocked(navigate).mockImplementationOnce(async () => {
      expect(reloadForUpdate).not.toHaveBeenCalled();
      return true;
    });

    await reloadOn("history", Promise.resolve(PANELS));

    expect(navigate).toHaveBeenCalledWith("/", { replace: true });
    expect(reloadForUpdate).toHaveBeenCalledTimes(1);
  });

  it("stays on the page when it blocks the reload", async () => {
    window.isDirtyState = true;

    await reloadOn("history", Promise.resolve(PANELS));

    expect(navigate).not.toHaveBeenCalled();
    expect(reloadForUpdate).toHaveBeenCalledTimes(1);
  });

  it("reloads the current page when Core does not send its panels", async () => {
    await reloadOn("energy", Promise.reject(new Error("Connection lost")));

    expect(navigate).not.toHaveBeenCalled();
    expect(reloadForUpdate).toHaveBeenCalledTimes(1);
  });
});
