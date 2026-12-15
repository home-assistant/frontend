import { afterEach, describe, expect, it, vi } from "vitest";

import { loadJS, loadModule } from "../../../../src/common/dom/load_resource";
import { loadLovelaceResourcesAndWait } from "../../../../src/panels/lovelace/common/load-resources";

vi.mock("../../../../src/common/dom/load_resource", () => ({
  loadCSS: vi.fn(),
  loadJS: vi.fn(),
  loadModule: vi.fn(),
}));

const hassUrl = (path = "") =>
  new URL(path, "http://localhost:8123").toString();

describe("loadLovelaceResourcesAndWait", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs an error naming the resource that failed to load", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const loadError = new Error("load failed");
    vi.mocked(loadModule).mockImplementation(() => Promise.reject(loadError));

    await loadLovelaceResourcesAndWait(
      [{ id: "1", url: "/local/missing.js", type: "module" }],
      hassUrl
    );

    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError.mock.calls[0][0]).toContain(
      "http://localhost:8123/local/missing.js"
    );
    expect(consoleError.mock.calls[0][0]).toContain("module");
    // the rejection reason is forwarded, so any detail it carries is not lost
    expect(consoleError.mock.calls[0][1]).toBe(loadError);
  });

  it("logs only once for a cached resource that failed to load", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    vi.mocked(loadJS).mockImplementation((url) => Promise.reject(url));
    const resources = [
      { id: "2", url: "/local/broken.js", type: "js" as const },
    ];

    await loadLovelaceResourcesAndWait(resources, hassUrl);
    await loadLovelaceResourcesAndWait(resources, hassUrl);

    expect(loadJS).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });
});
