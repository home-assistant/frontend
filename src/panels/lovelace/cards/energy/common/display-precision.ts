import type { EntityStatesLookup } from "../../../../../common/entity/entity_state_lookup";
import { getEntityState } from "../../../../../common/entity/entity_state_lookup";

/**
 * The highest display precision of the entities of statistics that are shown
 * in their own unit. Statistics converted to another unit keep the default.
 */
export const getStatsDisplayPrecision = (
  statIds: readonly string[],
  unit: string | undefined,
  states: EntityStatesLookup,
  displayPrecisions: Record<string, number | undefined> | undefined
): number | undefined => {
  const precisions = statIds
    .filter(
      (statId) =>
        getEntityState(states, statId)?.attributes.unit_of_measurement === unit
    )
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
