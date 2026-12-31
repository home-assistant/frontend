import { afterEach, describe, expect, it, vi } from "vitest";
import { rejectEmptyResponsePlugin } from "../../src/util/service-worker-empty-response";

const request = new Request("http://localhost/frontend_latest/1.js");
const event = {} as ExtendableEvent;

const fetchDidSucceed = (response: Response) =>
  rejectEmptyResponsePlugin.fetchDidSucceed!({ request, response, event });

const cacheWillUpdate = (response: Response) =>
  rejectEmptyResponsePlugin.cacheWillUpdate!({ request, response, event });

const cachedResponseWillBeUsed = (cachedResponse?: Response) =>
  rejectEmptyResponsePlugin.cachedResponseWillBeUsed!({
    cacheName: "runtime",
    request,
    cachedResponse,
    event,
  });

describe("rejectEmptyResponsePlugin", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("ignores an empty cached response", async () => {
    expect(await cachedResponseWillBeUsed(new Response(""))).toBeUndefined();
    expect(await cachedResponseWillBeUsed(new Response(null))).toBeUndefined();
    expect(await cachedResponseWillBeUsed()).toBeUndefined();
  });

  it("serves a cached response with its body intact", async () => {
    const response = await cachedResponseWillBeUsed(new Response("content"));

    expect(await response!.text()).toBe("content");
  });

  it("only stores successful responses with content", async () => {
    expect(await cacheWillUpdate(new Response(""))).toBeNull();
    expect(
      await cacheWillUpdate(new Response("missing", { status: 404 }))
    ).toBeNull();

    const response = await cacheWillUpdate(new Response("content"));
    expect(await response!.text()).toBe("content");
  });

  it("fetches an empty response again without the HTTP cache", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("content"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await fetchDidSucceed(new Response(""));

    expect(await response.text()).toBe("content");
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(request, {
      cache: "reload",
    });
  });

  it("passes on content and errors without another fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await fetchDidSucceed(new Response("content"));
    const error = await fetchDidSucceed(new Response("", { status: 404 }));

    expect(await response.text()).toBe("content");
    expect(error.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
