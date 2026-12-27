/**
 * Reads an own property of a record, so keys like `constructor` never resolve
 * to something from the prototype.
 */
export const getOwn = <T>(
  record: Readonly<Record<string, T>> | undefined,
  key: string
): T | undefined =>
  record && Object.prototype.hasOwnProperty.call(record, key)
    ? record[key]
    : undefined;
