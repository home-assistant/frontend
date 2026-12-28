import { sameRecord } from "./compare";
import { getOwn } from "./get-own";

/**
 * The values of `source` that `filter` matches, keyed like `source`.
 * `changedKeys` limits filtering to those keys, with `undefined` for all of
 * them. Returns `previous` when no match was added, removed or changed.
 */
export const updateFilteredRecord = <T>(
  previous: Readonly<Record<string, T>> | null,
  source: ReadonlyMap<string, T>,
  changedKeys: Iterable<string> | undefined,
  filter: (key: string, value: T) => boolean
): Readonly<Record<string, T>> => {
  if (!previous || !changedKeys) {
    const next: Record<string, T> = {};
    for (const [key, value] of source) {
      if (filter(key, value)) {
        next[key] = value;
      }
    }
    return previous && sameRecord(previous, next) ? previous : next;
  }
  let next: Record<string, T> | undefined;
  for (const key of changedKeys) {
    const value = source.get(key);
    const match = value !== undefined && filter(key, value) ? value : undefined;
    if (getOwn(next ?? previous, key) === match) {
      continue;
    }
    next ??= { ...previous };
    if (match === undefined) {
      delete next[key];
    } else {
      next[key] = match;
    }
  }
  return next ?? previous;
};
