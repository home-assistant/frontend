import { html, nothing } from "lit";
import { computeDomain } from "../../../../common/entity/compute_domain";
import type { DataEntryFlowStep } from "../../../../data/data_entry_flow";
import {
  createConfigFlow,
  deleteConfigFlow,
  handleConfigFlowStep,
} from "../../../../data/config_flow";
import type { PowerConfig } from "../../../../data/energy";
import type { StatisticsMetaData } from "../../../../data/recorder";
import { getStatisticLabel } from "../../../../data/recorder";
import { findRelated } from "../../../../data/search";
import { showConfirmationDialog } from "../../../../dialogs/generic/show-dialog-box";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantFormatters,
} from "../../../../types";
import type { PowerType } from "./power-config";

export type IntegralDeviceClass = "energy" | "gas" | "water";

const TIME_UNITS = ["s", "min", "h", "d"];

export interface IntegralUnits {
  unit_time: string;
  unit_prefix?: "k";
}

/** Sign of the values a split sensor keeps from a signed power sensor. */
export type PowerSign = "positive" | "negative";

export interface IntegralRequest {
  /** Rate statistic to integrate, or the signed sensor to split first. */
  rate: string;
  units: IntegralUnits;
  /** Name of the helper, if one is created. */
  name: string;
  /** Template sensor that keeps one sign of the rate, created before the helper. */
  split?: { sign: PowerSign; name: string };
}

/**
 * Returns the Integral helper units that turn a rate into one of the total
 * units, or undefined when the rate does not integrate to one of them.
 */
export function integralUnits(
  rateUnit: string | undefined,
  totalUnits: string[]
): IntegralUnits | undefined {
  if (!rateUnit) {
    return undefined;
  }
  // The helper multiplies the unit by its time unit, which cancels a matching
  // divisor
  const divisor = rateUnit.lastIndexOf("/");
  if (divisor !== -1) {
    const unitTime = rateUnit.slice(divisor + 1);
    return TIME_UNITS.includes(unitTime) &&
      totalUnits.includes(rateUnit.slice(0, divisor))
      ? { unit_time: unitTime }
      : undefined;
  }
  const unit = `${rateUnit}h`;
  // Energy sensors usually report kWh
  if (unit === "Wh") {
    return { unit_time: "h", unit_prefix: "k" };
  }
  return totalUnits.includes(unit) ? { unit_time: "h" } : undefined;
}

export interface PowerIntegral<
  Energy extends string = "stat_energy_from" | "stat_energy_to",
> extends Omit<IntegralRequest, "name" | "split"> {
  /** Energy statistic the helper provides. */
  energy: Energy;
  /** Sign of the rate values that flow into this statistic. */
  sign?: PowerSign;
}

/**
 * Returns the energy statistics of a source that are not set yet and can be
 * calculated from the power sensor paired with them.
 */
export function pendingIntegrals<Energy extends string>(
  states: HomeAssistant["states"],
  source: Partial<Record<Energy, string | null>>,
  pairs: readonly (readonly [Energy, string | undefined])[],
  totalUnits: string[]
): PowerIntegral<Energy>[] {
  return pairs.flatMap(([energy, rate]) => {
    if (!rate || source[energy]) {
      return [];
    }
    const units = integralUnits(
      states[rate]?.attributes.unit_of_measurement,
      totalUnits
    );
    return units ? [{ energy, rate, units }] : [];
  });
}

/**
 * Returns the energy statistics of a source that are not set yet and can be
 * calculated from its power sensors. Nothing qualifies unless powerChanged. A
 * signed sensor also needs both energy statistics unset. Its integrals carry
 * the sign they keep.
 */
export function pendingPowerIntegrals(
  states: HomeAssistant["states"],
  source: Partial<Record<PowerIntegral["energy"], string | null>>,
  powerType: PowerType,
  powerConfig: PowerConfig,
  totalUnits: string[],
  powerChanged: boolean
): PowerIntegral[] {
  if (!powerChanged) {
    return [];
  }
  if (powerType === "standard" || powerType === "inverted") {
    // A grid that only imports keeps a signed sensor next to its import energy
    if (source.stat_energy_from || source.stat_energy_to) {
      return [];
    }
    const rate =
      powerType === "standard"
        ? powerConfig.stat_rate
        : powerConfig.stat_rate_inverted;
    // A standard sensor is positive while importing from the grid or
    // discharging the battery
    const positiveEnergy =
      powerType === "standard" ? "stat_energy_from" : "stat_energy_to";
    return pendingIntegrals(
      states,
      source,
      [
        ["stat_energy_from", rate],
        ["stat_energy_to", rate],
      ],
      totalUnits
    ).map((integral): PowerIntegral => ({
      ...integral,
      sign: integral.energy === positiveEnergy ? "positive" : "negative",
    }));
  }
  if (powerType !== "two_sensors") {
    return [];
  }
  return pendingIntegrals(
    states,
    source,
    [
      ["stat_energy_from", powerConfig.stat_rate_from],
      ["stat_energy_to", powerConfig.stat_rate_to],
    ],
    totalUnits
  );
}

/**
 * Returns the unit the Integral helper reports for the rate unit.
 */
export function integralTotalUnit(
  rateUnit: string,
  units: IntegralUnits
): string {
  const divisor = `/${units.unit_time}`;
  const unit = rateUnit.endsWith(divisor)
    ? rateUnit.slice(0, -divisor.length)
    : `${rateUnit}${units.unit_time}`;
  return `${units.unit_prefix ?? ""}${unit}`;
}

/**
 * Finds an Integral helper that already integrates the rate statistic.
 */
export function findIntegral(
  states: HomeAssistant["states"],
  entities: HomeAssistant["entities"],
  rate: string,
  deviceClass: IntegralDeviceClass,
  exclude: string[] = []
): string | undefined {
  return Object.values(states).find(
    (stateObj) =>
      stateObj.attributes.source === rate &&
      stateObj.attributes.device_class === deviceClass &&
      entities[stateObj.entity_id]?.platform === "integration" &&
      !exclude.includes(stateObj.entity_id)
  )?.entity_id;
}

/**
 * Builds the input for the Integral helper config flow.
 */
export function integralFlowInput(
  name: string,
  rate: string,
  units: IntegralUnits,
  deviceClass: IntegralDeviceClass
) {
  return {
    name,
    source: rate,
    // Rate states hold their value until they change, so the left rule is
    // exact, and the interval books a constant rate at least every 5 minutes
    method: "left",
    max_sub_interval: { hours: 0, minutes: 5, seconds: 0 },
    round: 3,
    ...units,
    // The helper only infers energy from a power device class and never gas or
    // water from a flow rate, and the energy dashboard needs it
    device_class: deviceClass,
  };
}

/**
 * Builds the input for the sensor step of the template helper config flow. The
 * sensor keeps the values of one sign as positive power and reports 0 otherwise.
 */
export function splitFlowInput(
  name: string,
  source: string,
  sign: PowerSign,
  unit: string,
  deviceId?: string | null
) {
  const value =
    sign === "positive"
      ? `states('${source}') | float`
      : `-(states('${source}') | float)`;
  return {
    name,
    state: `{{ [0, ${value}] | max }}`,
    device_class: "power",
    state_class: "measurement",
    unit_of_measurement: unit,
    ...(deviceId ? { device_id: deviceId } : {}),
    additional_options: {
      availability: `{{ has_value('${source}') }}`,
    },
  };
}

// Split sensors created by this frontend session, keyed by source and sign.
// A retry after a failed Integral helper reuses them.
const createdSplits = new Map<string, string>();

const splitKey = (source: string, sign: PowerSign) => `${source}|${sign}`;

function findSplit(
  entities: HomeAssistant["entities"],
  source: string,
  sign: PowerSign
): string | undefined {
  const entityId = createdSplits.get(splitKey(source, sign));
  return entityId && entities[entityId] ? entityId : undefined;
}

/**
 * Runs a helper config flow through the steps and returns the sensor of the
 * created entry.
 */
async function createHelper(
  api: HomeAssistantApi,
  localize: LocalizeFunc,
  domain: string,
  steps: Record<string, unknown>[]
): Promise<string> {
  let flowId: string | undefined;
  let entityId: string | undefined;
  try {
    flowId = (await createConfigFlow(api.callApi, domain)).flow_id;
    let step: DataEntryFlowStep | undefined;
    for (const input of steps) {
      // eslint-disable-next-line no-await-in-loop
      step = await handleConfigFlowStep(api.callApi, flowId, input);
    }
    if (step?.type === "create_entry" && step.result) {
      flowId = undefined;
      const related = await findRelated(
        api,
        "config_entry",
        step.result.entry_id
      );
      entityId = related.entity?.find((id) => computeDomain(id) === "sensor");
    }
  } catch (_err) {
    // Reported below, the REST errors carry no readable message
  }
  if (flowId) {
    // Rejected input keeps the flow open
    await deleteConfigFlow(api, flowId).catch(() => undefined);
  }
  if (!entityId) {
    throw new Error(localize("ui.panel.config.energy.integral.create_failed"));
  }
  return entityId;
}

const createIntegral = (
  api: HomeAssistantApi,
  localize: LocalizeFunc,
  request: IntegralRequest,
  deviceClass: IntegralDeviceClass
): Promise<string> =>
  createHelper(api, localize, "integration", [
    integralFlowInput(request.name, request.rate, request.units, deviceClass),
  ]);

async function createSplit(
  api: HomeAssistantApi,
  localize: LocalizeFunc,
  states: HomeAssistant["states"],
  entities: HomeAssistant["entities"],
  source: string,
  split: NonNullable<IntegralRequest["split"]>
): Promise<string> {
  const entityId = await createHelper(api, localize, "template", [
    { next_step_id: "sensor" },
    splitFlowInput(
      split.name,
      source,
      split.sign,
      // The integral units were derived from this unit
      states[source].attributes.unit_of_measurement!,
      entities[source]?.device_id
    ),
  ]);
  createdSplits.set(splitKey(source, split.sign), entityId);
  return entityId;
}

export interface ConfirmIntegralsOptions {
  api: HomeAssistantApi;
  localize: LocalizeFunc;
  formatEntityName: HomeAssistantFormatters["formatEntityName"];
  deviceClass: IntegralDeviceClass;
  /** Live states and entities, so a retry finds the helpers already created. */
  states: HomeAssistant["states"];
  entities: HomeAssistant["entities"];
  requests: IntegralRequest[];
  /** Why the sensors are needed, shown first. */
  intro: string;
  /** Sensors that are already used elsewhere and can't be reused. */
  exclude?: string[];
  statsMetadata?: Record<string, StatisticsMetaData>;
}

/**
 * Asks to create Integral helpers for the requests, or to use helpers that
 * already integrate the same rates. Returns their entity ids in request order,
 * or undefined when declined.
 */
export async function confirmIntegrals(
  element: HTMLElement,
  options: ConfirmIntegralsOptions
): Promise<string[] | undefined> {
  const { api, localize, formatEntityName, deviceClass, states, entities } =
    options;
  const label = (statisticId: string) =>
    getStatisticLabel(
      states,
      formatEntityName,
      statisticId,
      options.statsMetadata?.[statisticId]
    );

  const plan = options.requests.map((request) => {
    const split =
      request.split && findSplit(entities, request.rate, request.split.sign);
    const rate = request.split ? split : request.rate;
    return {
      request,
      split,
      existing:
        rate &&
        findIntegral(states, entities, rate, deviceClass, options.exclude),
    };
  });
  const createCount = plan.reduce(
    (count, { request, split, existing }) =>
      count + (existing ? 0 : 1) + (request.split && !split ? 1 : 0),
    0
  );
  const items: { names: string[]; rate: string; existing?: string }[] = [];
  for (const { request, split, existing } of plan) {
    const rate = split ?? request.rate;
    const previous = items.length ? items[items.length - 1] : undefined;
    // Both directions of a signed sensor share one sentence
    if (
      request.split &&
      !split &&
      previous?.rate === rate &&
      previous.names.length === 1
    ) {
      previous.names.push(request.name);
    } else {
      items.push({ names: [request.name], rate, existing });
    }
  }
  const paragraphs = [
    options.intro,
    ...items.map(({ names, rate, existing }) =>
      existing
        ? localize(`ui.panel.config.energy.integral.${deviceClass}.use_item`, {
            total: label(existing),
            rate: label(rate),
          })
        : names.length === 2
          ? localize("ui.panel.config.energy.integral.energy.create_items", {
              first: names[0],
              second: names[1],
              rate: label(rate),
            })
          : localize(
              `ui.panel.config.energy.integral.${deviceClass}.create_item`,
              {
                name: names[0],
                rate: label(rate),
              }
            )
    ),
    createCount
      ? localize("ui.panel.config.energy.integral.counting_note")
      : "",
  ].filter(Boolean);

  let result: string[] | undefined;
  let error: unknown;
  const confirmed = await showConfirmationDialog(element, {
    title: createCount
      ? localize(
          `ui.panel.config.energy.integral.${deviceClass}.create_title`,
          {
            count: createCount,
          }
        )
      : localize(`ui.panel.config.energy.integral.${deviceClass}.use_title`, {
          count: plan.length,
        }),
    text: html`${paragraphs.map(
      (paragraph, index) =>
        html`${index ? html`<br /><br />` : nothing}${paragraph}`
    )}`,
    confirmText: createCount
      ? localize("ui.common.create")
      : localize("ui.panel.config.energy.integral.use", {
          count: plan.length,
        }),
    // The dialog shows its progress while the helpers are created. It waits for
    // all of them, so a retry after a failure reuses the ones that were created
    action: async () => {
      const settled = await Promise.allSettled(
        plan.map(async ({ request, split, existing }) => {
          if (existing) {
            return existing;
          }
          const rate = request.split
            ? (split ??
              (await createSplit(
                api,
                localize,
                states,
                entities,
                request.rate,
                request.split
              )))
            : request.rate;
          return createIntegral(
            api,
            localize,
            { ...request, rate },
            deviceClass
          );
        })
      );
      const failure = settled.find(
        (item): item is PromiseRejectedResult => item.status === "rejected"
      );
      if (failure) {
        error = failure.reason;
        return;
      }
      result = settled.flatMap((item) =>
        item.status === "fulfilled" ? [item.value] : []
      );
    },
  });
  if (!confirmed) {
    return undefined;
  }
  if (error) {
    throw error;
  }
  return result;
}
