import { fireEvent } from "../../../../../common/dom/fire_event";
import { getGraphColorByIndex } from "../../../../../common/color/colors";
import { getEntityEntryContext } from "../../../../../common/entity/context/get_entity_context";
import type {
  Link,
  Node,
} from "../../../../../components/chart/ha-sankey-chart";
import type { DeviceConsumptionEnergyPreference } from "../../../../../data/energy";
import type {
  HomeAssistant,
  HomeAssistantRegistries,
} from "../../../../../types";

// Devices below this fraction of the home total are grouped into an "Other" node
export const MIN_SANKEY_THRESHOLD_FACTOR = 0.001; // 0.1% of home total

// Readable capacity of the default 400px card: ~18px per node including the
// 6px nodeGap. Past this, bars collapse toward the 1px minimum and the labels
// shrink with them.
export const DEFAULT_MAX_SANKEY_DEVICES = 20;

// While the graph is assembled, device nodes carry an ad-hoc `parent` field
// that is not part of the chart's Node interface. The chart ignores it.
export type SankeyDeviceNode = Node & { parent?: string; floorId?: string };

interface SmallConsumer {
  id: string;
  includedInStat: string | undefined;
  name: string | undefined;
  value: number;
  effectiveParent: string | undefined;
  idx: number;
}

const OTHER_LABEL_KEY =
  "ui.panel.lovelace.cards.energy.energy_devices_detail_graph.other";
const UNTRACKED_LABEL_KEY =
  "ui.panel.lovelace.cards.energy.energy_devices_detail_graph.untracked_consumption";
const UNTRACKED_SUFFIX_KEY =
  "ui.panel.lovelace.cards.energy.energy_devices_detail_graph.untracked";

/** Open more-info for a clicked sankey node that maps to an entity. */
export const fireSankeyNodeMoreInfo = (el: HTMLElement, node: Node): void => {
  if (node.entityId) {
    fireEvent(el, "hass-more-info", { entityId: node.entityId });
  }
};

export interface FindDevicesOverCapOptions {
  devices: DeviceConsumptionEnergyPreference[];
  /** Max named children per parent. Falsy or non-positive disables the cap. */
  maxDevices: number | undefined;
  rootNodeId: string;
  renderedIds: ReadonlySet<string>;
  deviceValues: ReadonlyMap<string, number>;
  getId: (device: DeviceConsumptionEnergyPreference) => string | undefined;
  /** First ancestor rendered as its own node, else undefined. */
  getEffectiveParent: (
    device: DeviceConsumptionEnergyPreference
  ) => string | undefined;
}

/**
 * Node ids to drop from the rendered set because their parent has more rendered
 * children than `maxDevices`. Callers group the result into the parent's "Other"
 * node, so the smallest devices merge instead of disappearing.
 */
export const findDevicesOverCap = ({
  devices,
  maxDevices,
  rootNodeId,
  renderedIds,
  deviceValues,
  getId,
  getEffectiveParent,
}: FindDevicesOverCapOptions): Set<string> => {
  const grouped = new Set<string>();
  if (!maxDevices || !Number.isFinite(maxDevices) || maxDevices <= 0) {
    return grouped;
  }

  const childrenByParent = new Map<
    string,
    { id: string; value: number; idx: number }[]
  >();
  const seenIds = new Set<string>();
  devices.forEach((device, idx) => {
    const id = getId(device);
    if (!id || !renderedIds.has(id) || seenIds.has(id)) {
      return;
    }
    seenIds.add(id);
    const parentKey = getEffectiveParent(device) ?? rootNodeId;
    if (!childrenByParent.has(parentKey)) {
      childrenByParent.set(parentKey, []);
    }
    childrenByParent.get(parentKey)!.push({
      id,
      value: deviceValues.get(id)!,
      idx,
    });
  });

  // Taking the whole subtree stops a grouped device's children from re-parenting
  // upward while its value, which already includes them, rolls into "Other".
  const groupSubtree = (id: string): void => {
    if (grouped.has(id)) {
      return;
    }
    grouped.add(id);
    childrenByParent.get(id)?.forEach((child) => groupSubtree(child.id));
  };

  const queue = [rootNodeId];
  const visited = new Set(queue);
  while (queue.length) {
    const children = childrenByParent.get(queue.shift()!);
    if (!children) {
      continue;
    }
    let kept = children;
    if (children.length > maxDevices) {
      // Raw value includes children, so a parent never sorts below its own
      // child; declaration order breaks ties so the layout is stable.
      const ranked = [...children].sort(
        (a, b) => a.value - b.value || a.idx - b.idx
      );
      // At least two, because a lone grouped device is rendered by name instead
      // and would void the cap.
      ranked
        .slice(0, Math.max(children.length - maxDevices, 2))
        .forEach((child) => groupSubtree(child.id));
      kept = children.filter((child) => !grouped.has(child.id));
    }
    kept.forEach((child) => {
      if (!visited.has(child.id)) {
        visited.add(child.id);
        queue.push(child.id);
      }
    });
  }

  return grouped;
};

/**
 * Re-parent each device to its nearest ancestor that has data, so a device
 * whose parent has no usable value is not orphaned or double-counted.
 */
export const resolveSankeyParents = (
  devices: DeviceConsumptionEnergyPreference[],
  isUsable: (device: DeviceConsumptionEnergyPreference) => boolean
): DeviceConsumptionEnergyPreference[] => {
  const usable = new Set(
    devices.filter(isUsable).map((d) => d.stat_consumption)
  );
  const parentByStat = new Map(
    devices.map((d) => [d.stat_consumption, d.included_in_stat])
  );
  return devices.map((d) => {
    const seen = new Set([d.stat_consumption]);
    let parent = d.included_in_stat;
    while (parent && !usable.has(parent) && !seen.has(parent)) {
      seen.add(parent);
      parent = parentByStat.get(parent);
    }
    if (parent && !usable.has(parent)) {
      parent = undefined;
    }
    return parent === d.included_in_stat
      ? d
      : { ...d, included_in_stat: parent };
  });
};

export interface BuildSankeyDeviceNodesOptions {
  devices: DeviceConsumptionEnergyPreference[];
  computedStyle: CSSStyleDeclaration;
  localize: HomeAssistant["localize"];
  /** Node small consumers and untracked flow attach to (usually "home"). */
  rootNodeId: string;
  /** Flows below this value are grouped into an "Other" node. */
  minThreshold: number;
  /**
   * Max named child nodes per parent. Once a parent has more rendered children
   * than this, the smallest are grouped into that parent's "Other" node.
   * Undefined means no cap.
   */
  maxDevices?: number;
  /** Per-parent untracked residual only shown when above this value. */
  untrackedFloor: number;
  /** Show per-parent untracked nodes. Defaults to true. */
  showUntracked?: boolean;
  /** Round the "Other" node value up (instantaneous cards only). */
  ceilOtherValue: boolean;
  /** Starting untracked total (the home/root value). */
  initialUntracked: number;
  getId: (device: DeviceConsumptionEnergyPreference) => string | undefined;
  getValue: (id: string) => number;
  getLabel: (id: string, name: string | undefined) => string;
  getEntityId: (id: string) => string | undefined;
}

/**
 * Build the device layer of a sankey card: one node per device, small devices
 * folded into per-parent "Other" nodes, and per-parent untracked residuals.
 * Value/label/id/entityId are supplied via callbacks so both cumulative
 * (statistic growth) and instantaneous (live power/flow) cards can share it.
 */
export const buildSankeyDeviceNodes = (
  options: BuildSankeyDeviceNodesOptions
): {
  deviceNodes: SankeyDeviceNode[];
  parentLinks: Record<string, string>;
  links: Link[];
  untrackedConsumption: number;
} => {
  const {
    devices,
    computedStyle,
    localize,
    rootNodeId,
    minThreshold,
    maxDevices,
    untrackedFloor,
    showUntracked = true,
    ceilOtherValue,
    initialUntracked,
    getId,
    getValue,
    getLabel,
    getEntityId,
  } = options;

  const unavailableColor = computedStyle
    .getPropertyValue("--state-unavailable-color")
    .trim();

  const links: Link[] = [];
  const deviceNodes: SankeyDeviceNode[] = [];
  const parentLinks: Record<string, string> = {};
  const smallConsumersByParent = new Map<string, SmallConsumer[]>();
  const smallConsumerStats = new Set<string>();
  let untrackedConsumption = initialUntracked;

  // Resolve every device's node id and value once. `included_in_stat` always
  // names a stat_consumption, so the hierarchy is keyed by that, while the
  // rendered set holds node ids (stat_consumption or stat_rate, per `getId`).
  const deviceByStat = new Map<string, DeviceConsumptionEnergyPreference>();
  const deviceValues = new Map<string, number>();
  const renderedIds = new Set<string>();
  devices.forEach((device) => {
    deviceByStat.set(device.stat_consumption, device);
    const id = getId(device);
    // Falsy check (not `=== undefined`) mirrors the cards' original `!stat_rate` guard.
    if (!id) {
      return;
    }
    const value = getValue(id);
    deviceValues.set(id, value);
    if (value >= minThreshold) {
      renderedIds.add(id);
    }
  });

  /** Node id of a device rendered as its own node, else undefined. */
  const renderedId = (statConsumption: string): string | undefined => {
    const device = deviceByStat.get(statConsumption);
    if (!device) {
      return undefined;
    }
    const id = getId(device);
    return id && renderedIds.has(id) ? id : undefined;
  };

  // Walk up the included_in_stat chain to the first ancestor that is rendered.
  // Bounded because a hand-edited config can make included_in_stat cyclic.
  const findEffectiveParent = (
    includedInStat: string | undefined
  ): string | undefined => {
    let current = includedInStat;
    for (let hops = 0; current && hops < devices.length; hops++) {
      const rendered = renderedId(current);
      if (rendered) {
        return rendered;
      }
      const device = deviceByStat.get(current);
      if (!device) {
        return undefined;
      }
      current = device.included_in_stat;
    }
    return undefined;
  };

  // The value threshold only catches devices that are a negligible share of the
  // home total, so a panel of dozens of similar-sized circuits never groups.
  findDevicesOverCap({
    devices,
    maxDevices,
    rootNodeId,
    renderedIds,
    deviceValues,
    getId,
    getEffectiveParent: (device) =>
      findEffectiveParent(device.included_in_stat),
  }).forEach((id) => renderedIds.delete(id));

  devices.forEach((device, idx) => {
    const id = getId(device);
    if (!id) {
      return;
    }
    const value = deviceValues.get(id)!;
    const effectiveParent = findEffectiveParent(device.included_in_stat);

    if (!renderedIds.has(id)) {
      // Below the value threshold or demoted by the count cap. Collect it
      // instead of folding it into untracked.
      const parentKey = effectiveParent ?? rootNodeId;
      if (!smallConsumersByParent.has(parentKey)) {
        smallConsumersByParent.set(parentKey, []);
      }
      smallConsumersByParent.get(parentKey)!.push({
        id,
        includedInStat: device.included_in_stat,
        name: device.name,
        value,
        effectiveParent,
        idx,
      });
      smallConsumerStats.add(device.stat_consumption);
      return;
    }

    const node: SankeyDeviceNode = {
      id,
      label: getLabel(id, device.name),
      value,
      color: getGraphColorByIndex(idx, computedStyle),
      index: 4,
      parent: effectiveParent,
      floorId: device.floor_id,
      entityId: getEntityId(id),
    };
    if (node.parent) {
      parentLinks[node.id] = node.parent;
      links.push({ source: node.parent, target: node.id });
    } else {
      untrackedConsumption -= value;
    }
    deviceNodes.push(node);
  });

  // Process small consumers - show a lone one directly, group clusters as "Other"
  smallConsumersByParent.forEach((allConsumers, parentKey) => {
    // A small consumer whose included_in_stat chain reaches another small
    // consumer is already counted inside that ancestor's value - drop it so
    // totals don't double-count nested devices. A rendered ancestor ends the
    // walk: the consumer links to it and never touches untracked, so it can't
    // be double-counted through anything further up.
    const consumers = allConsumers.filter((consumer) => {
      let ancestor = consumer.includedInStat;
      for (let hops = 0; ancestor && hops < devices.length; hops++) {
        if (renderedId(ancestor)) {
          return true;
        }
        if (smallConsumerStats.has(ancestor)) {
          return false;
        }
        ancestor = deviceByStat.get(ancestor)?.included_in_stat;
      }
      return true;
    });

    const totalValue = consumers.reduce((sum, c) => sum + c.value, 0);
    if (totalValue <= 0) {
      return;
    }

    if (consumers.length === 1) {
      const consumer = consumers[0];
      const node: SankeyDeviceNode = {
        id: consumer.id,
        label: getLabel(consumer.id, consumer.name),
        value: consumer.value,
        color: getGraphColorByIndex(consumer.idx, computedStyle),
        index: 4,
        parent: consumer.effectiveParent,
        floorId: devices[consumer.idx].floor_id,
        entityId: getEntityId(consumer.id),
      };
      if (node.parent) {
        parentLinks[node.id] = node.parent;
        links.push({ source: node.parent, target: node.id });
      } else {
        untrackedConsumption -= consumer.value;
      }
      deviceNodes.push(node);
    } else {
      const otherNodeId = `other_${parentKey}`;
      const otherNode: SankeyDeviceNode = {
        id: otherNodeId,
        label: localize(OTHER_LABEL_KEY),
        value: ceilOtherValue ? Math.ceil(totalValue) : totalValue,
        color: unavailableColor,
        index: 4,
      };
      if (parentKey !== rootNodeId) {
        parentLinks[otherNodeId] = parentKey;
        links.push({ source: parentKey, target: otherNodeId });
      } else {
        untrackedConsumption -= totalValue;
      }
      deviceNodes.push(otherNode);
    }
  });

  // Add untracked consumption nodes for parent devices whose child devices
  // don't account for the parent's full consumption
  const parentDeviceIds = new Set(Object.values(parentLinks));
  parentDeviceIds.forEach((parentId) => {
    const parentNode = deviceNodes.find((node) => node.id === parentId);
    if (!parentNode) {
      return;
    }
    const childrenSum = deviceNodes.reduce(
      (sum, node) =>
        parentLinks[node.id] === parentId ? sum + node.value : sum,
      0
    );
    const untracked = parentNode.value - childrenSum;
    if (showUntracked && untracked > untrackedFloor) {
      const untrackedNodeId = `untracked_${parentId}`;
      deviceNodes.push({
        id: untrackedNodeId,
        label: parentNode.label
          ? `${parentNode.label} (${localize(UNTRACKED_SUFFIX_KEY)})`
          : localize(UNTRACKED_LABEL_KEY),
        value: untracked,
        color: unavailableColor,
        index: 4,
      });
      parentLinks[untrackedNodeId] = parentId;
      links.push({
        source: parentId,
        target: untrackedNodeId,
        value: untracked,
      });
    }
  });

  return { deviceNodes, parentLinks, links, untrackedConsumption };
};

/** Bucket device nodes by their entity's area and floor. */
export const groupSankeyDevicesByFloorAndArea = (
  registries: HomeAssistantRegistries,
  deviceNodes: SankeyDeviceNode[]
): {
  areas: Record<string, { value: number; devices: Node[] }>;
  floors: Record<string, { value: number; areas: string[] }>;
} => {
  const areas: Record<string, { value: number; devices: Node[] }> = {
    no_area: {
      value: 0,
      devices: [],
    },
  };
  const floors: Record<string, { value: number; areas: string[] }> = {
    no_floor: {
      value: 0,
      areas: ["no_area"],
    },
  };
  deviceNodes.forEach((deviceNode) => {
    // A floor meter is already the floor total, even if installed elsewhere.
    const entity = deviceNode.floorId
      ? undefined
      : registries.entities[deviceNode.id];
    const { area, floor } = entity
      ? getEntityEntryContext(
          entity,
          registries.entities,
          registries.devices,
          registries.areas,
          registries.floors
        )
      : { area: null, floor: null };
    if (area) {
      if (area.area_id in areas) {
        areas[area.area_id].value += deviceNode.value;
        areas[area.area_id].devices.push(deviceNode);
      } else {
        areas[area.area_id] = {
          value: deviceNode.value,
          devices: [deviceNode],
        };
      }
      // see if the area has a floor
      if (floor) {
        if (floor.floor_id in floors) {
          floors[floor.floor_id].value += deviceNode.value;
          if (!floors[floor.floor_id].areas.includes(area.area_id)) {
            floors[floor.floor_id].areas.push(area.area_id);
          }
        } else {
          floors[floor.floor_id] = {
            value: deviceNode.value,
            areas: [area.area_id],
          };
        }
      } else {
        floors.no_floor.value += deviceNode.value;
        if (!floors.no_floor.areas.includes(area.area_id)) {
          floors.no_floor.areas.unshift(area.area_id);
        }
      }
    } else {
      areas.no_area.value += deviceNode.value;
      areas.no_area.devices.push(deviceNode);
    }
  });
  return { areas, floors };
};

const getDeviceSections = (
  parentLinks: Record<string, string>,
  deviceNodes: Node[]
): Node[][] => {
  const parentSection: Node[] = [];
  const childSection: Node[] = [];
  const parentIds = Object.values(parentLinks);
  const remainingLinks: Record<string, string> = {};

  deviceNodes.forEach((deviceNode) => {
    const isChild = deviceNode.id in parentLinks;
    const isParent = parentIds.includes(deviceNode.id);
    if (isParent && !isChild) {
      // Top-level parents (have children but no parents themselves)
      parentSection.push(deviceNode);
    } else {
      childSection.push(deviceNode);
    }
  });

  // Filter out links where parent is already in current parent section
  Object.entries(parentLinks).forEach(([child, parent]) => {
    if (!parentSection.some((node) => node.id === parent)) {
      remainingLinks[child] = parent;
    }
  });

  if (parentSection.length > 0) {
    // Recursively process child section with remaining links
    return [parentSection, ...getDeviceSections(remainingLinks, childSection)];
  }

  // Base case: no more parent-child relationships to process
  return [deviceNodes];
};

/**
 * Organize device nodes into hierarchical sections based on parent-child
 * relationships (top-level parents first, then their children, recursively).
 * A parent's untracked node goes in the section right after its parent.
 */
export const getSankeyDeviceSections = (
  parentLinks: Record<string, string>,
  deviceNodes: Node[]
): Node[][] => {
  const isUntracked = (id: string) =>
    id in parentLinks && id === `untracked_${parentLinks[id]}`;
  const untrackedNodes = deviceNodes.filter((node) => isUntracked(node.id));
  const links = Object.fromEntries(
    Object.entries(parentLinks).filter(([child]) => !isUntracked(child))
  );
  const sections = getDeviceSections(
    links,
    deviceNodes.filter((node) => !isUntracked(node.id))
  );
  untrackedNodes.forEach((node) => {
    const parentIndex = sections.findIndex((section) =>
      section.some((n) => n.id === parentLinks[node.id])
    );
    const index = parentIndex + 1;
    if (index >= sections.length) {
      sections.push([]);
    }
    sections[index].push(node);
  });
  return sections;
};

export interface BuildSankeyLayoutOptions {
  registries: HomeAssistantRegistries;
  computedStyle: CSSStyleDeclaration;
  localize: HomeAssistant["localize"];
  deviceNodes: SankeyDeviceNode[];
  parentLinks: Record<string, string>;
  rootNodeId: string;
  groupByFloor: boolean;
  groupByArea: boolean;
  untrackedConsumption: number;
  untrackedFloor: number;
  /** Show the top-level untracked node. Defaults to true. */
  showUntracked?: boolean;
}

/**
 * Build the floor/area grouping layer, emit the device section nodes with
 * their final section indices, and add the top-level untracked node.
 */
export const buildSankeyLayout = (
  options: BuildSankeyLayoutOptions
): { nodes: Node[]; links: Link[] } => {
  const {
    registries,
    computedStyle,
    localize,
    deviceNodes,
    parentLinks,
    rootNodeId,
    groupByFloor,
    groupByArea,
    untrackedConsumption,
    untrackedFloor,
    showUntracked = true,
  } = options;

  const nodes: Node[] = [];
  const links: Link[] = [];
  const primaryColor = computedStyle.getPropertyValue("--primary-color").trim();

  const devicesWithoutParent = deviceNodes.filter(
    (node) => !parentLinks[node.id]
  );

  if (groupByArea || groupByFloor) {
    const { areas, floors } = groupSankeyDevicesByFloorAndArea(
      registries,
      devicesWithoutParent
    );

    Object.keys(floors)
      .sort(
        (a, b) =>
          (registries.floors[b]?.level ?? -Infinity) -
          (registries.floors[a]?.level ?? -Infinity)
      )
      .forEach((floorId) => {
        let floorNodeId = `floor_${floorId}`;
        if (floorId === "no_floor" || !groupByFloor) {
          // link "no_floor" areas to the root
          floorNodeId = rootNodeId;
        } else {
          nodes.push({
            id: floorNodeId,
            label: registries.floors[floorId].name,
            value: floors[floorId].value,
            index: 2,
            color: primaryColor,
          });
          links.push({
            source: rootNodeId,
            target: floorNodeId,
          });
        }
        floors[floorId].areas.forEach((areaId) => {
          let targetNodeId: string;

          if (areaId === "no_area" || !groupByArea) {
            // If group_by_area is false, link devices to floor or root
            targetNodeId = floorNodeId;
          } else {
            // Create area node and link it to floor
            const areaNodeId = `area_${areaId}`;
            nodes.push({
              id: areaNodeId,
              label: registries.areas[areaId]?.name || areaId,
              value: areas[areaId].value,
              index: 3,
              color: primaryColor,
            });
            links.push({
              source: floorNodeId,
              target: areaNodeId,
              value: areas[areaId].value,
            });
            targetNodeId = areaNodeId;
          }

          // Link devices to the appropriate target (area, floor, or root)
          areas[areaId].devices.forEach((device) => {
            links.push({
              source: targetNodeId,
              target: device.id,
              value: device.value,
            });
          });
        });
      });
  } else {
    devicesWithoutParent.forEach((deviceNode) => {
      links.push({
        source: rootNodeId,
        target: deviceNode.id,
        value: deviceNode.value,
      });
    });
  }

  const deviceSections = getSankeyDeviceSections(parentLinks, deviceNodes);
  deviceSections.forEach((section, index) => {
    section.forEach((node: Node) => {
      nodes.push({ ...node, index: 4 + index });
    });
  });

  // untracked consumption
  if (showUntracked && untrackedConsumption > untrackedFloor) {
    nodes.push({
      id: "untracked",
      label: localize(UNTRACKED_LABEL_KEY),
      value: untrackedConsumption,
      color: computedStyle.getPropertyValue("--state-unavailable-color").trim(),
      index: 3 + deviceSections.length,
    });
    links.push({
      source: rootNodeId,
      target: "untracked",
      value: untrackedConsumption,
    });
  }

  return { nodes, links };
};

/** Node id and weight of one side of a split flow; non-positive weights get no share. */
export type SankeyFlowShare = [id: string, weight: number];

/**
 * Split `value` across every source/target pair by their shares on both ends
 * and add the parts to `links`, keyed by pair so repeated calls accumulate.
 */
export const addSplitSankeyLinks = (
  links: Map<string, Link & { value: number }>,
  value: number,
  sources: SankeyFlowShare[],
  targets: SankeyFlowShare[]
): void => {
  const sumShares = (shares: SankeyFlowShare[]) =>
    shares.reduce((sum, [, weight]) => sum + Math.max(weight, 0), 0);
  const sourceTotal = sumShares(sources);
  const targetTotal = sumShares(targets);
  if (!(value > 0) || sourceTotal <= 0 || targetTotal <= 0) {
    return;
  }
  for (const [source, sourceWeight] of sources) {
    if (sourceWeight <= 0) {
      continue;
    }
    for (const [target, targetWeight] of targets) {
      if (targetWeight <= 0) {
        continue;
      }
      const part =
        (value * sourceWeight * targetWeight) / (sourceTotal * targetTotal);
      const key = `${source}\n${target}`;
      const link = links.get(key);
      if (link) {
        link.value += part;
      } else {
        links.set(key, { source, target, value: part });
      }
    }
  }
};
