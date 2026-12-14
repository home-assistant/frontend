/**
 * The highest display precision of the entities of statistics that are shown
 * in their own unit. Statistics converted to another unit keep the default.
 */
export const getStatsDisplayPrecision = (
  statIds: readonly string[],
  unit: string | undefined,
  entityUnits: Record<string, string | undefined> | undefined,
  displayPrecisions: Record<string, number | undefined> | undefined
): number | undefined => {
  const precisions = statIds
    .filter((statId) => entityUnits?.[statId] === unit)
    .map((statId) => displayPrecisions?.[statId])
    .filter((precision): precision is number => precision !== undefined);
  return precisions.length ? Math.max(...precisions) : undefined;
};

export const precisionFormatOptions = (
  displayPrecision: number | undefined
): Intl.NumberFormatOptions | undefined =>
  displayPrecision !== undefined
    ? {
        minimumFractionDigits: displayPrecision,
        maximumFractionDigits: displayPrecision,
      }
    : undefined;
