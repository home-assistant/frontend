/**
 * What changed in a collection, like the entity states or a registry, since
 * the last call: `changed` maps the IDs of the entries that changed, were
 * added or were removed to their previous value. `replace` is `true` when all
 * entries are new, and `changed` is empty then.
 */
export interface CollectionChange<T> {
  readonly replace: boolean;
  readonly changed: ReadonlyMap<string, T | undefined>;
}

/** All entries are new, or there are none: on the first call and on (re)load. */
export const REPLACED: CollectionChange<never> = Object.freeze({
  replace: true,
  changed: new Map<string, never>(),
});

type CollectionRecord<T> = Readonly<Record<string, T>>;

type Changed<T> = CollectionChange<T>["changed"];

const hasOwn = (record: object, key: string) =>
  Object.prototype.hasOwnProperty.call(record, key);

const findChanged = <T>(
  previous: CollectionRecord<T>,
  next: CollectionRecord<T>
): Changed<T> => {
  const changed = new Map<string, T | undefined>();
  for (const id of Object.keys(next)) {
    const before = hasOwn(previous, id) ? previous[id] : undefined;
    if (before !== next[id]) {
      changed.set(id, before);
    }
  }
  for (const id of Object.keys(previous)) {
    if (!hasOwn(next, id)) {
      changed.set(id, previous[id]);
    }
  }
  return changed;
};

// Every subscriber gets the same pair of records for an update, so they share
// one comparison. Both records are weak keys, so old records can go away.
const sharedChanges = new WeakMap<object, WeakMap<object, Changed<unknown>>>();

const sharedChanged = <T>(
  previous: CollectionRecord<T>,
  next: CollectionRecord<T>
): Changed<T> => {
  let fromPrevious = sharedChanges.get(previous);
  if (!fromPrevious) {
    fromPrevious = new WeakMap();
    sharedChanges.set(previous, fromPrevious);
  }
  let changed = fromPrevious.get(next) as Changed<T> | undefined;
  if (!changed) {
    changed = findChanged(previous, next);
    fromPrevious.set(next, changed);
  }
  return changed;
};

/**
 * The change between two records of a context, in the form a hub reports it:
 * changed entries mapped to their previous value. Comparing goes over all
 * entries, so it only happens when `changed` is read.
 */
export const diffRecords = <T>(
  previous: CollectionRecord<T>,
  next: CollectionRecord<T>
): CollectionChange<T> => {
  let changed: Changed<T> | undefined;
  return {
    replace: false,
    get changed() {
      changed ??= sharedChanged(previous, next);
      return changed;
    },
  };
};
