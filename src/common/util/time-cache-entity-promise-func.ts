type ResultCache<T> = Record<string, Promise<T> | undefined>;

/**
 * Call a function with result caching per entity.
 * @param cacheKey key to namespace the cache
 * @param cacheTime time to cache the results
 * @param func function to fetch the data
 * @param cacheHolder object the cache is stored on
 * @param entityId entity to fetch data for
 * @param args extra arguments to pass to the function to fetch the data
 * @returns
 */
export const timeCacheEntityPromiseFunc = async <T, H extends object>(
  cacheKey: string,
  cacheTime: number,
  func: (cacheHolder: H, entityId: string, ...args: any[]) => Promise<T>,
  cacheHolder: H,
  entityId: string,
  ...args: any[]
): Promise<T> => {
  let cache: ResultCache<T> | undefined = (cacheHolder as any)[cacheKey];

  if (!cache) {
    cache = (cacheHolder as any)[cacheKey] = {};
  }

  const lastResult = cache[entityId];

  if (lastResult) {
    return lastResult;
  }

  const result = func(cacheHolder, entityId, ...args);
  cache[entityId] = result;

  result.then(
    // When successful, set timer to clear cache
    () =>
      setTimeout(() => {
        cache[entityId] = undefined;
      }, cacheTime),
    // On failure, clear cache right away
    () => {
      cache[entityId] = undefined;
    }
  );

  return result;
};
