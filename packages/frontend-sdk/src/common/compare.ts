export const sameItems = <T>(a: readonly T[], b: readonly T[]): boolean =>
  a.length === b.length && a.every((item, index) => Object.is(item, b[index]));

/** Whether both records have the same keys with the same values. */
export const sameRecord = <T>(
  a: Readonly<Record<string, T>> | null,
  b: Readonly<Record<string, T>> | null
): boolean => {
  if (!a || !b) {
    return a === b;
  }
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => a[key] === b[key])
  );
};
