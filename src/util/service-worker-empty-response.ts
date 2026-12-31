import type { WorkboxPlugin } from "workbox-core";

export const isEmptyResponse = async (response: Response): Promise<boolean> => {
  const reader = response.clone().body?.getReader();
  if (!reader) {
    return true;
  }
  let result = await reader.read();
  while (!result.done && !result.value.length) {
    // eslint-disable-next-line no-await-in-loop
    result = await reader.read();
  }
  reader.cancel().catch(() => undefined);
  return result.done;
};

// An empty bundle still imports as a valid module without exports, so serving
// one from a cache-first route breaks that part of the app until the cache is
// cleared. The retry skips the HTTP cache, which can hold the same response.
export const rejectEmptyResponsePlugin: WorkboxPlugin = {
  cachedResponseWillBeUsed: async ({ cachedResponse }) =>
    cachedResponse && !(await isEmptyResponse(cachedResponse))
      ? cachedResponse
      : undefined,
  fetchDidSucceed: async ({ request, response }) =>
    response.status === 200 && (await isEmptyResponse(response))
      ? fetch(request, { cache: "reload" })
      : response,
  cacheWillUpdate: async ({ response }) =>
    response.status === 200 && !(await isEmptyResponse(response))
      ? response
      : null,
};
