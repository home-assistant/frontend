import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  apiContext,
  connectionContext,
  formattersContext,
  internationalizationContext,
} from "../../../../src/data/context";
import "../../../../src/panels/lovelace/cards/hui-button-card";
import type { ButtonCardConfig } from "../../../../src/panels/lovelace/cards/types";
import type {
  HomeAssistantApi,
  HomeAssistantConnection,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../../../../src/types";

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

describe("hui-button-card image support", () => {
  let hosts: HTMLElement[] = [];

  afterEach(() => {
    hosts.forEach((host) => host.remove());
    hosts = [];
    vi.restoreAllMocks();
  });

  const mountCard = async (
    config: Partial<ButtonCardConfig> = {},
    options: {
      hassUrl?: (url: string) => string;
      callWS?: ReturnType<typeof vi.fn>;
    } = {}
  ) => {
    const host = document.createElement("div");
    new ContextProvider(host, {
      context: formattersContext,
      initialValue: {
        formatEntityName: (_state: unknown, name?: string) => name || "Test",
      } as unknown as HomeAssistantFormatters,
    });
    new ContextProvider(host, {
      context: internationalizationContext,
      initialValue: {
        locale: { language: "en" },
        localize: (key: string) => key,
      } as unknown as HomeAssistantInternationalization,
    });
    if (options.hassUrl) {
      new ContextProvider(host, {
        context: connectionContext,
        initialValue: {
          hassUrl: options.hassUrl,
        } as unknown as HomeAssistantConnection,
      });
    }
    if (options.callWS) {
      new ContextProvider(host, {
        context: apiContext,
        initialValue: {
          callWS: options.callWS,
        } as unknown as HomeAssistantApi,
      });
    }

    const card = document.createElement(
      "hui-button-card"
    ) as HTMLElementTagNameMap["hui-button-card"];
    card.setConfig({
      type: "button",
      ...config,
    });
    host.appendChild(card);
    document.body.appendChild(host);
    hosts.push(host);
    await card.updateComplete;
    return { card, host };
  };

  it("sets up config with image URL and respects icon_height", async () => {
    const { card } = await mountCard({
      image: "https://example.com/test.png",
      icon_height: "50px",
    });

    const img = card.shadowRoot?.querySelector("img.image") as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute("src")).toBe("https://example.com/test.png");
    expect(img.style.height).toBe("50px");
    expect(img.style.width).toBe("auto");

    const stateIcon = card.shadowRoot?.querySelector("ha-state-icon");
    expect(stateIcon).toBeNull();
  });

  it("sets up config with local HA image path and prefixes with hassUrl", async () => {
    const { card } = await mountCard(
      {
        image: "/local/my_icon.png",
      },
      {
        hassUrl: (url: string) => `http://hass.local${url}`,
      }
    );

    const img = card.shadowRoot?.querySelector("img.image") as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute("src")).toBe("http://hass.local/local/my_icon.png");
    expect(img.style.height).toBe("");
  });

  it("handles MediaSelectorValue image object and resolves media-source", async () => {
    const mockCallWS = vi.fn().mockResolvedValue({ url: "/api/image/test123" });
    const { card } = await mountCard(
      {
        image: { media_content_id: "media-source://image_upload/test123" },
        icon_height: "64px",
      },
      {
        callWS: mockCallWS,
        hassUrl: (url: string) => `http://hass.local${url}`,
      }
    );

    expect(mockCallWS).toHaveBeenCalledWith({
      type: "media_source/resolve_media",
      media_content_id: "media-source://image_upload/test123",
    });

    // Wait for promise resolution and re-render
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    await card.updateComplete;

    const img = card.shadowRoot?.querySelector("img.image") as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute("src")).toBe("http://hass.local/api/image/test123");
    expect(img.style.height).toBe("64px");
  });

  it("renders ha-state-icon when no image is specified", async () => {
    const { card } = await mountCard({
      icon: "mdi:lightbulb",
      icon_height: "40px",
    });

    const img = card.shadowRoot?.querySelector("img.image");
    expect(img).toBeNull();

    const stateIcon = card.shadowRoot?.querySelector(
      "ha-state-icon"
    ) as HTMLElement;
    expect(stateIcon).toBeTruthy();
    expect(stateIcon.style.height).toBe("40px");
  });

  it("does not render image when show_icon is false", async () => {
    const { card } = await mountCard({
      image: "https://example.com/test.png",
      show_icon: false,
    });

    const img = card.shadowRoot?.querySelector("img.image");
    expect(img).toBeNull();

    const stateIcon = card.shadowRoot?.querySelector("ha-state-icon");
    expect(stateIcon).toBeNull();
  });

  it("guards media resolution callbacks with a request identity so stale responses or rejections are ignored", async () => {
    let rejectFirst!: (err: unknown) => void;
    let resolveSecond!: (val: unknown) => void;
    const firstPromise = new Promise((_, reject) => {
      rejectFirst = reject;
    });
    const secondPromise = new Promise((resolve) => {
      resolveSecond = resolve;
    });

    const mockCallWS = vi
      .fn()
      .mockReturnValueOnce(firstPromise)
      .mockReturnValueOnce(secondPromise);

    const { card } = await mountCard(
      {
        image: { media_content_id: "media-source://image_upload/imageA" },
      },
      {
        callWS: mockCallWS,
        hassUrl: (url: string) => `http://hass.local${url}`,
      }
    );

    // Change to imageB then back to imageA
    card.setConfig({
      type: "button",
      image: "https://example.com/other.png",
    });
    await card.updateComplete;

    card.setConfig({
      type: "button",
      image: { media_content_id: "media-source://image_upload/imageA" },
    });
    await card.updateComplete;

    // First request rejects
    rejectFirst(new Error("Failed"));
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });

    // Second request resolves
    resolveSecond({ url: "/api/image/second" });
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    await card.updateComplete;

    const img = card.shadowRoot?.querySelector("img.image") as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute("src")).toBe("http://hass.local/api/image/second");
  });

  it("cleans up streaming image on disconnect and restores it on reconnect", async () => {
    const { card, host } = await mountCard(
      {
        image: "/api/camera_proxy_stream/camera.front_door",
      },
      {
        hassUrl: (url: string) => `http://hass.local${url}`,
      }
    );

    const img = card.shadowRoot?.querySelector("img.image") as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute("src")).toBe(
      "http://hass.local/api/camera_proxy_stream/camera.front_door"
    );

    // Disconnect the card from the DOM
    card.remove();

    // The stream src should be removed immediately on disconnect to avoid leaking bandwidth
    expect(img.hasAttribute("src")).toBe(false);

    // Reconnect the card
    host.appendChild(card);
    await card.updateComplete;

    expect(img.getAttribute("src")).toBe(
      "http://hass.local/api/camera_proxy_stream/camera.front_door"
    );
  });
});
