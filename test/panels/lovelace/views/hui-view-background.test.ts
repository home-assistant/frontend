import { ContextProvider } from "@lit/context";
import { describe, it, expect, vi, afterEach } from "vitest";
import "../../../../src/panels/lovelace/views/hui-view-background";
import type { HUIViewBackground } from "../../../../src/panels/lovelace/views/hui-view-background";
import { apiContext, connectionContext } from "../../../../src/data/context";
import type { LovelaceViewBackgroundConfig } from "../../../../src/data/lovelace/config/view";
import type {
  HomeAssistantApi,
  HomeAssistantConnection,
} from "../../../../src/types";

const IMAGE_A = "media-source://image_upload/a";
const IMAGE_B = "media-source://image_upload/b";

// Resolutions are answered by hand so a slow one can land after a later,
// already-resolved one — the ordering a cache hit makes easy to hit.
const deferredCallWS = () => {
  const pending = new Map<string, (url: string) => void>();
  const callWS = vi.fn(
    ({ media_content_id }: { media_content_id: string }) =>
      new Promise((resolve) => {
        pending.set(media_content_id, (url: string) =>
          resolve({ url, mime_type: "image/jpeg" })
        );
      })
  );
  return { callWS, pending };
};

let hosts: HTMLElement[] = [];

const mount = async (
  callWS: ReturnType<typeof vi.fn>,
  background: string | LovelaceViewBackgroundConfig
) => {
  const host = document.createElement("div");
  new ContextProvider(host, {
    context: apiContext,
    initialValue: { callWS } as unknown as HomeAssistantApi,
  });
  new ContextProvider(host, {
    context: connectionContext,
    initialValue: {
      hassUrl: (path?: string) => path ?? "",
    } as unknown as HomeAssistantConnection,
  });
  const el = document.createElement("hui-view-background") as HUIViewBackground;
  el.background = background;
  host.appendChild(el);
  document.body.appendChild(host);
  hosts.push(host);
  await el.updateComplete;
  return el;
};

const setBackground = async (
  el: HUIViewBackground,
  background: string | LovelaceViewBackgroundConfig
) => {
  el.background = background;
  await el.updateComplete;
};

// Let the resolve chain drain before checking what was applied
const settle = async (el: HUIViewBackground) => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  await el.updateComplete;
};

const imageBackground = (
  mediaContentId: string
): LovelaceViewBackgroundConfig => ({
  image: { media_content_id: mediaContentId },
});

const backgroundUrl = (el: HUIViewBackground) =>
  el.style.getPropertyValue("--view-background");

afterEach(() => {
  hosts.forEach((host) => host.remove());
  hosts = [];
  vi.restoreAllMocks();
});

describe("hui-view-background", () => {
  it("applies the resolved url of a media source background", async () => {
    const { callWS, pending } = deferredCallWS();
    const el = await mount(callWS, imageBackground(IMAGE_A));

    pending.get(IMAGE_A)!("/a.jpg?authSig=a");
    await settle(el);

    expect(backgroundUrl(el)).toContain("/a.jpg?authSig=a");
  });

  it("ignores a resolution that arrives after the background changed", async () => {
    const { callWS, pending } = deferredCallWS();
    const el = await mount(callWS, imageBackground(IMAGE_A));
    await setBackground(el, imageBackground(IMAGE_B));

    // B resolves first, then the stale A resolution lands
    pending.get(IMAGE_B)!("/b.jpg?authSig=b");
    await settle(el);
    pending.get(IMAGE_A)!("/a.jpg?authSig=a");
    await settle(el);

    expect(backgroundUrl(el)).toContain("/b.jpg?authSig=b");
    expect(backgroundUrl(el)).not.toContain("/a.jpg");
  });

  it("keeps a plain css background untouched", async () => {
    const { callWS } = deferredCallWS();
    const el = await mount(callWS, "#3f51b5");

    expect(callWS).not.toHaveBeenCalled();
    expect(backgroundUrl(el)).toBe("#3f51b5");
  });

  it("clears the resolved image when the background is replaced by a color", async () => {
    const { callWS, pending } = deferredCallWS();
    const el = await mount(callWS, imageBackground(IMAGE_A));
    pending.get(IMAGE_A)!("/a.jpg?authSig=a");
    await settle(el);

    await setBackground(el, "#3f51b5");

    expect(backgroundUrl(el)).toBe("#3f51b5");
  });

  it("falls back to the theme background when resolving fails", async () => {
    const el = await mount(
      vi.fn().mockRejectedValue(new Error("unresolvable")),
      imageBackground(IMAGE_A)
    );
    await settle(el);

    expect(backgroundUrl(el)).toBe("");
  });
});
