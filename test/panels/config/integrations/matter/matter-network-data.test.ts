import { describe, expect, it } from "vitest";

import type { LocalizeFunc } from "../../../../../src/common/translations/localize";
import type {
  MatterNetworkTopology,
  MatterNetworkTopologyConnection,
  MatterNetworkTopologyNode,
} from "../../../../../src/data/matter";
import {
  createMatterNetworkChartData,
  getBridgedDeviceId,
  getTopologyNodeCategory,
  getTopologyNodeName,
  networkToColorVar,
  strengthToScale,
} from "../../../../../src/panels/config/integrations/integration-panels/matter/matter-network-data";
import type { HomeAssistant } from "../../../../../src/types";

const localize = ((key: string) =>
  key.split(".").pop()) as unknown as LocalizeFunc;

const devicesOf = (
  devices: Record<string, Partial<HomeAssistant["devices"][string]>> = {}
) => devices as HomeAssistant["devices"];

const chartArgs = (
  devices: Record<string, Partial<HomeAssistant["devices"][string]>> = {},
  areas: Record<string, Partial<HomeAssistant["areas"][string]>> = {}
) => [devicesOf(devices), areas as HomeAssistant["areas"], localize] as const;

const node = (
  overrides: Partial<MatterNetworkTopologyNode> & { id: string }
): MatterNetworkTopologyNode => ({
  kind: "matter",
  network_type: "thread",
  ...overrides,
});

const connection = (
  overrides: Partial<MatterNetworkTopologyConnection> & {
    source: string;
    target: string;
  }
): MatterNetworkTopologyConnection => ({
  network: "thread",
  strength: "strong",
  ...overrides,
});

const topology = (
  nodes: MatterNetworkTopologyNode[],
  connections: MatterNetworkTopologyConnection[] = []
): MatterNetworkTopology => ({
  collected_at: 1767888000000,
  nodes,
  connections,
});

const element = document.createElement("div");
document.body.appendChild(element);

// jsdom resolves custom properties set inline, so color lookups can be
// asserted on real values; use a fresh element so nothing leaks into the
// tests that expect the bare element's empty strings
const themedElement = (): HTMLElement => {
  const el = document.createElement("div");
  el.style.setProperty("--primary-color", "#009ac7");
  el.style.setProperty("--purple-color", "#926bc7");
  el.style.setProperty("--orange-color", "#ff9800");
  el.style.setProperty("--disabled-color", "#bdbdbd");
  document.body.appendChild(el);
  return el;
};

describe("strengthToScale", () => {
  it("never returns a falsy value so the graph arrow stays suppressed", () => {
    expect(strengthToScale("strong")).toBe(4);
    expect(strengthToScale("medium")).toBe(3);
    expect(strengthToScale("weak")).toBe(2);
    expect(strengthToScale("none")).toBe(1);
    expect(strengthToScale(undefined)).toBe(1);
    expect(strengthToScale(null)).toBe(1);
  });

  it("renders an unmeasured link as present, above a dead one", () => {
    // "unknown" (no measurement) must not collapse to the "none"/dead bucket
    expect(strengthToScale("unknown")).toBe(2);
    expect(strengthToScale("unknown")).toBeGreaterThan(strengthToScale("none"));
  });
});

describe("networkToColorVar", () => {
  it("separates the two transports and degrades gracefully", () => {
    expect(networkToColorVar("thread")).toBe("--purple-color");
    expect(networkToColorVar("wifi")).toBe("--orange-color");
    expect(networkToColorVar("thread")).not.toBe(networkToColorVar("wifi"));
    // the wire type is a plain string, not a union
    expect(networkToColorVar("ethernet")).toBe("--secondary-text-color");
    expect(networkToColorVar(undefined)).toBe("--secondary-text-color");
  });
});

describe("getTopologyNodeCategory", () => {
  it("maps kinds and roles to categories", () => {
    // category 0 is reserved for the synthesized Home Assistant root node
    expect(
      getTopologyNodeCategory(node({ id: "br", kind: "border_router" }))
    ).toBe(1);
    expect(getTopologyNodeCategory(node({ id: "1", role: "leader" }))).toBe(2);
    expect(getTopologyNodeCategory(node({ id: "2", role: "router" }))).toBe(2);
    expect(getTopologyNodeCategory(node({ id: "3", role: "reed" }))).toBe(2);
    expect(getTopologyNodeCategory(node({ id: "4", role: "end_device" }))).toBe(
      3
    );
    expect(
      getTopologyNodeCategory(node({ id: "5", role: "sleepy_end_device" }))
    ).toBe(3);
    expect(
      getTopologyNodeCategory(
        node({ id: "6", network_type: "wifi", role: "station" })
      )
    ).toBe(3);
    expect(
      getTopologyNodeCategory(
        node({ id: "ap_112233445566", kind: "wifi_ap", network_type: "wifi" })
      )
    ).toBe(4);
    expect(
      getTopologyNodeCategory(
        node({ id: "7", role: "router", available: false })
      )
    ).toBe(5);
    expect(
      getTopologyNodeCategory(node({ id: "unknown_1", kind: "thread_unknown" }))
    ).toBe(6);
    expect(
      getTopologyNodeCategory(
        node({ id: "8", network_type: "ethernet", is_bridge: true })
      )
    ).toBe(7);
    // an offline bridge reads as offline like any other node
    expect(
      getTopologyNodeCategory(
        node({ id: "9", is_bridge: true, available: false })
      )
    ).toBe(5);
  });
});

describe("getTopologyNodeName", () => {
  it("prefers the HA device name", () => {
    const devices = devicesOf({
      dev1: { name_by_user: "Living room plug", name: "Plug" },
    });
    expect(
      getTopologyNodeName(
        node({ id: "1", node_id: 1, ha_device_id: "dev1" }),
        devices,
        localize
      )
    ).toBe("Living room plug");
  });

  it("falls back to wire metadata for external nodes", () => {
    const devices = devicesOf();
    expect(
      getTopologyNodeName(
        node({ id: "br_1", kind: "border_router", vendor_name: "Apple" }),
        devices,
        localize
      )
    ).toBe("Apple");
    expect(
      getTopologyNodeName(
        node({
          id: "ap_112233445566",
          kind: "wifi_ap",
          network_type: "wifi",
          network_name: "MyWiFi",
        }),
        devices,
        localize
      )
    ).toBe("MyWiFi");
    expect(
      getTopologyNodeName(
        node({ id: "unknown_1", kind: "thread_unknown" }),
        devices,
        localize
      )
    ).toBe("unknown_device");
  });

  it("prefers the border router hostname over its generic vendor and model", () => {
    // some vendors report the same vendor/model on every unit they ship, so
    // vendor+model alone labels every border router identically
    expect(
      getTopologyNodeName(
        node({
          id: "br_1",
          kind: "border_router",
          host_name: "Cuisine",
          vendor_name: "Apple",
          model_name: "BorderRouter",
        }),
        devicesOf(),
        localize
      )
    ).toBe("Cuisine");
  });

  it("keeps the HA device name ahead of the border router hostname", () => {
    expect(
      getTopologyNodeName(
        node({
          id: "br_1",
          kind: "border_router",
          ha_device_id: "dev1",
          host_name: "Cuisine",
        }),
        devicesOf({ dev1: { name: "Kitchen hub" } }),
        localize
      )
    ).toBe("Kitchen hub");
  });

  it("falls through to vendor and model when host_name is null", () => {
    // core's serializer always emits the key, so null must behave as absent
    expect(
      getTopologyNodeName(
        node({
          id: "br_1",
          kind: "border_router",
          host_name: null,
          vendor_name: "Apple",
          model_name: "BorderRouter",
        }),
        devicesOf(),
        localize
      )
    ).toBe("Apple BorderRouter");
  });

  it("names a Wi-Fi access point by its SSID, not its radio address", () => {
    expect(
      getTopologyNodeName(
        node({
          id: "ap_1",
          kind: "wifi_ap",
          network_type: "wifi",
          ssid: "we@home",
          network_name: "50:91:00:D9:62:00",
        }),
        devicesOf(),
        localize
      )
    ).toBe("we@home");
  });

  it("falls back to the BSSID when the server sends no SSID", () => {
    expect(
      getTopologyNodeName(
        node({
          id: "ap_1",
          kind: "wifi_ap",
          network_type: "wifi",
          ssid: null,
          network_name: "50:91:00:D9:62:00",
        }),
        devicesOf(),
        localize
      )
    ).toBe("50:91:00:D9:62:00");
  });
});

describe("createMatterNetworkChartData", () => {
  it("maps a thread mesh with a border router", () => {
    const args = chartArgs(
      { dev1: { name: "Leader plug", area_id: "living" } },
      { living: { name: "Living room" } }
    );
    const data = createMatterNetworkChartData(
      topology(
        [
          node({ id: "1", node_id: 1, ha_device_id: "dev1", role: "leader" }),
          node({ id: "2", node_id: 2, role: "end_device", available: true }),
          node({ id: "br_1", kind: "border_router", vendor_name: "Apple" }),
        ],
        [
          connection({
            source: "1",
            target: "2",
            strength: "medium",
            source_to_target: { strength: "medium", lqi: 2 },
            target_to_source: { strength: "medium", lqi: 2 },
          }),
          connection({
            source: "1",
            target: "br_1",
            source_to_target: { strength: "strong", lqi: 3 },
            target_to_source: { strength: "strong", lqi: 3 },
          }),
        ]
      ),
      ...args,
      element
    );

    expect(data.categories).toHaveLength(9);
    // Home Assistant root + the 3 topology nodes
    expect(data.nodes).toHaveLength(4);

    const ha = data.nodes[0];
    expect(ha.id).toBe("ha");
    expect(ha.category).toBe(0);
    expect(ha.fixed).toBe(true);
    expect(ha.polarDistance).toBe(0);

    const leader = data.nodes.find((n) => n.id === "1")!;
    expect(leader.name).toBe("Leader plug");
    expect(leader.context).toBe("Living room");
    expect(leader.category).toBe(2);
    expect(leader.itemStyle?.borderWidth).toBe(2);

    const endDevice = data.nodes.find((n) => n.id === "2")!;
    expect(endDevice.category).toBe(3);
    expect(endDevice.itemStyle?.borderWidth).toBeUndefined();

    const borderRouter = data.nodes.find((n) => n.id === "br_1")!;
    expect(borderRouter.category).toBe(1);
    expect(borderRouter.symbol).toBe("roundRect");

    const meshLink = data.links.find(
      (l) => l.source === "1" && l.target === "2"
    )!;
    expect(meshLink.value).toBe(3);
    expect(meshLink.reverseValue).toBe(3);
    expect(meshLink.lineStyle?.type).toBe("solid");

    // HA anchors to the border router (the mesh's infrastructure), not to
    // the individual routers hanging off it
    const haLink = data.links.find((l) => l.source === "ha")!;
    expect(haLink.target).toBe("br_1");
    expect(haLink.symbol).toBe("none");
    expect(data.links.filter((l) => l.source === "ha")).toHaveLength(1);
  });

  it("marks asymmetric links dashed and keeps one-way arrows", () => {
    const data = createMatterNetworkChartData(
      topology(
        [
          node({ id: "1", node_id: 1, role: "router" }),
          node({ id: "2", node_id: 2, role: "router" }),
          node({ id: "3", node_id: 3, role: "router" }),
        ],
        [
          connection({
            source: "1",
            target: "2",
            source_to_target: { strength: "strong", lqi: 3 },
            target_to_source: { strength: "weak", lqi: 1 },
          }),
          // only observed from node 3's side: 3 → 2
          connection({
            source: "2",
            target: "3",
            strength: "medium",
            target_to_source: { strength: "medium", lqi: 2 },
          }),
        ]
      ),
      ...chartArgs(),
      element
    );

    const asymmetric = data.links.find(
      (l) => l.source === "1" && l.target === "2"
    )!;
    expect(asymmetric.lineStyle?.type).toBe("dashed");
    expect(asymmetric.value).toBe(4);
    expect(asymmetric.reverseValue).toBe(2);

    // one-way link is flipped so the arrow points the observed direction
    const oneWay = data.links.find(
      (l) => l.source === "3" && l.target === "2"
    )!;
    expect(oneWay.reverseValue).toBeUndefined();
    expect(oneWay.symbolSize).toBeGreaterThan(0);
    expect(oneWay.lineStyle?.type).toBe("dashed");
  });

  it("suppresses direction arrows on route-table edges", () => {
    const data = createMatterNetworkChartData(
      topology(
        [
          node({ id: "1", node_id: 1, role: "router" }),
          node({ id: "2", node_id: 2, role: "router" }),
        ],
        [
          connection({
            source: "1",
            target: "2",
            // no measurement is "unknown"; "none" means observed dead
            strength: "unknown",
            via_route_table: true,
            path_cost: 1,
          }),
        ]
      ),
      ...chartArgs(),
      element
    );

    const link = data.links[0];
    expect(link.value).toBe(2);
    expect(link.reverseValue).toBe(2);
    expect(link.lineStyle?.type).toBe("dotted");
  });

  it("keeps every node attached to the force layout", () => {
    const data = createMatterNetworkChartData(
      topology(
        [
          node({ id: "1", node_id: 1, role: "router" }),
          node({ id: "2", node_id: 2, role: "router" }),
          node({ id: "3", node_id: 3, role: "end_device" }),
          node({ id: "br_1", kind: "border_router" }),
        ],
        [
          connection({
            source: "1",
            target: "br_1",
            source_to_target: { strength: "strong", lqi: 3 },
            target_to_source: { strength: "strong", lqi: 3 },
          }),
          connection({
            source: "1",
            target: "2",
            strength: "weak",
            source_to_target: { strength: "weak", lqi: 1 },
            target_to_source: { strength: "weak", lqi: 1 },
          }),
          connection({
            source: "2",
            target: "3",
            strength: "weak",
            source_to_target: { strength: "weak", lqi: 1 },
            target_to_source: { strength: "weak", lqi: 1 },
          }),
        ]
      ),
      ...chartArgs(),
      element
    );

    // hub link stays active, and every node has at least one active link
    const hubLink = data.links.find((l) => l.target === "br_1")!;
    expect(hubLink.ignoreForceLayout).toBe(false);
    data.nodes.forEach((n) => {
      const nodeLinks = data.links.filter(
        (l) => l.source === n.id || l.target === n.id
      );
      expect(
        nodeLinks.some((l) => !l.ignoreForceLayout),
        `node ${n.id} has no active link`
      ).toBe(true);
    });
  });

  it("tolerates minimal nodes and skips connections to unknown nodes", () => {
    const data = createMatterNetworkChartData(
      topology(
        [node({ id: "1" })],
        [connection({ source: "1", target: "missing" })]
      ),
      ...chartArgs(),
      element
    );

    // Home Assistant root + the single topology node
    expect(data.nodes).toHaveLength(2);
    // the bogus connection is skipped, and a node with no visible route to
    // Home Assistant gets no invented edge either
    expect(data.links).toHaveLength(0);
  });

  it("floats routers whose route to Home Assistant is not visible", () => {
    const data = createMatterNetworkChartData(
      topology([
        node({ id: "1", node_id: 1, role: "router" }),
        node({ id: "2", node_id: 2, role: "router" }),
      ]),
      ...chartArgs(),
      element
    );

    // with no border router or access point in the graph there is no known
    // path, and a drawn edge would read as a physical link
    expect(data.links.filter((l) => l.source === "ha")).toHaveLength(0);
    expect(data.nodes.map((n) => n.id).sort()).toEqual(["1", "2", "ha"]);
  });

  it("shows an access point's radio address beside its SSID, and never twice", () => {
    const named = createMatterNetworkChartData(
      topology([
        node({
          id: "ap_1",
          kind: "wifi_ap",
          network_type: "wifi",
          ssid: "we@home",
          bssid: "50:91:00:D9:62:00",
          network_name: "50:91:00:D9:62:00",
        }),
      ]),
      ...chartArgs(),
      element
    );
    const ap = named.nodes.find((n) => n.id === "ap_1")!;
    // the radio address is what distinguishes two radios of one mesh
    expect(ap.name).toBe("we@home");
    expect(ap.context).toBe("50:91:00:D9:62:00");

    const unnamed = createMatterNetworkChartData(
      topology([
        node({
          id: "ap_1",
          kind: "wifi_ap",
          network_type: "wifi",
          network_name: "50:91:00:D9:62:00",
        }),
      ]),
      ...chartArgs(),
      element
    );
    const bare = unnamed.nodes.find((n) => n.id === "ap_1")!;
    // without an SSID the name is already the address, so no context repeat
    expect(bare.name).toBe("50:91:00:D9:62:00");
    expect(bare.context).toBeUndefined();
  });

  it("leaves a component of only unknown neighbours unanchored", () => {
    const data = createMatterNetworkChartData(
      topology(
        [
          node({ id: "1", node_id: 1, role: "router" }),
          node({ id: "unknown_1", kind: "thread_unknown" }),
          node({ id: "unknown_2", kind: "thread_unknown" }),
        ],
        [connection({ source: "unknown_1", target: "unknown_2" })]
      ),
      ...chartArgs(),
      element
    );

    // neither the unknown pair nor the hubless router gets an edge to HA
    expect(data.links.filter((l) => l.source === "ha")).toHaveLength(0);
    // the unknown pair keeps its own mesh edge
    expect(data.links.filter((l) => l.source === "unknown_1")).toHaveLength(1);
  });

  it("anchors an unknown neighbour through its known peer, not through HA", () => {
    const data = createMatterNetworkChartData(
      topology(
        [
          node({ id: "1", node_id: 1, role: "router" }),
          node({ id: "unknown_1", kind: "thread_unknown" }),
        ],
        [connection({ source: "1", target: "unknown_1" })]
      ),
      ...chartArgs(),
      element
    );

    // floating must not mean dropping the node out of the graph
    expect(data.links.filter((l) => l.source === "ha")).toHaveLength(0);
    expect(data.nodes.find((n) => n.id === "unknown_1")).toBeDefined();
    expect(data.links.filter((l) => l.source === "1")).toHaveLength(1);
  });

  it("draws a lone unknown neighbour with no links at all", () => {
    const data = createMatterNetworkChartData(
      topology([node({ id: "unknown_1", kind: "thread_unknown" })]),
      ...chartArgs(),
      element
    );

    expect(data.links).toHaveLength(0);
    // polarDistance is what places an unlinked node in ha-network-graph;
    // at 0 it would stack on the origin instead
    const unknown = data.nodes.find((n) => n.id === "unknown_1")!;
    expect(unknown.polarDistance).toBe(0.8);
  });

  it("colors links by transport, not by signal level", () => {
    const data = createMatterNetworkChartData(
      topology(
        [
          node({ id: "br_1", kind: "border_router" }),
          node({ id: "1", node_id: 1, role: "router" }),
          node({ id: "ap_1", kind: "wifi_ap", network_type: "wifi" }),
          node({ id: "7", node_id: 7, network_type: "wifi", role: "station" }),
        ],
        [
          connection({ source: "1", target: "br_1", strength: "weak" }),
          connection({
            source: "7",
            target: "ap_1",
            network: "wifi",
            strength: "strong",
          }),
        ]
      ),
      ...chartArgs(),
      themedElement()
    );

    // a weak thread link and a strong wi-fi link differ by transport in the
    // color channel and by level in the width channel
    const threadLink = data.links.find((l) => l.source === "1")!;
    const wifiLink = data.links.find((l) => l.source === "7")!;
    expect(threadLink.lineStyle?.color).toBe("#926bc7");
    expect(threadLink.lineStyle?.width).toBe(1);
    expect(wifiLink.lineStyle?.color).toBe("#ff9800");
    expect(wifiLink.lineStyle?.width).toBe(3);

    // each hub node wears the same hue as the links behind it
    expect(data.nodes.find((n) => n.id === "ap_1")!.itemStyle?.color).toBe(
      "#ff9800"
    );
    expect(data.nodes.find((n) => n.id === "br_1")!.itemStyle?.color).toBe(
      "#926bc7"
    );

    // an HA edge carries the hue of the transport behind that hub, so one
    // network reads as one color the whole way back
    const threadSpine = data.links.find(
      (l) => l.source === "ha" && l.target === "br_1"
    )!;
    const wifiSpine = data.links.find(
      (l) => l.source === "ha" && l.target === "ap_1"
    )!;
    expect(threadSpine.lineStyle?.color).toBe("#926bc7");
    expect(wifiSpine.lineStyle?.color).toBe("#ff9800");
  });

  it("does not draw a link whose every direction is dead", () => {
    const data = createMatterNetworkChartData(
      topology(
        [
          node({ id: "br_1", kind: "border_router" }),
          node({ id: "1", node_id: 1, role: "router" }),
        ],
        [connection({ source: "1", target: "br_1", strength: "none" })]
      ),
      ...chartArgs(),
      themedElement()
    );

    // the summary strength is the strongest direction, so "none" means every
    // direction is dead -- a stale entry, not a weak link
    expect(data.links.find((l) => l.source === "1")).toBeUndefined();
    // the border router keeps its own edge to Home Assistant
    expect(data.links.filter((l) => l.source === "ha")).toHaveLength(1);
  });

  it("dashes an edge to an inferred or offline endpoint", () => {
    const data = createMatterNetworkChartData(
      topology(
        [
          node({ id: "1", node_id: 1, role: "router" }),
          node({ id: "unknown_1", kind: "thread_unknown" }),
          node({ id: "6", node_id: 6, role: "end_device", available: false }),
        ],
        [
          connection({
            source: "1",
            target: "unknown_1",
            source_to_target: { strength: "medium", lqi: 2 },
            target_to_source: { strength: "medium", lqi: 2 },
          }),
          connection({
            source: "1",
            target: "6",
            source_to_target: { strength: "medium", lqi: 2 },
            target_to_source: { strength: "medium", lqi: 2 },
          }),
        ]
      ),
      ...chartArgs(),
      element
    );

    // symmetric and two-way, so only the endpoint lowers the confidence
    const inferred = data.links.find((l) => l.target === "unknown_1")!;
    const offline = data.links.find((l) => l.target === "6")!;
    expect(inferred.lineStyle?.type).toBe("dashed");
    expect(offline.lineStyle?.type).toBe("dashed");
  });

  it("links Home Assistant to hubs only, and never to a hubless node", () => {
    const data = createMatterNetworkChartData(
      topology(
        [
          node({ id: "br_1", kind: "border_router", host_name: "Cuisine" }),
          node({ id: "1", node_id: 1, role: "router" }),
          node({ id: "9", node_id: 9, role: "router" }),
        ],
        [connection({ source: "1", target: "br_1" })]
      ),
      ...chartArgs(),
      element
    );

    // HA -> border router is a real path
    const hubLink = data.links.find(
      (l) => l.source === "ha" && l.target === "br_1"
    )!;
    expect(hubLink.lineStyle?.type).toBe("solid");
    // symbol, not the falsy value, is what keeps the arrowhead off
    expect(hubLink.symbol).toBe("none");
    expect(hubLink.reverseValue).toBeUndefined();

    // node 9 has no route we can see, so it is left floating
    expect(
      data.links.find((l) => l.source === "ha" && l.target === "9")
    ).toBeUndefined();

    // the wire host_name reaches the rendered label, not just the helper
    expect(data.nodes.find((n) => n.id === "br_1")!.name).toBe("Cuisine");
  });

  it("links Home Assistant straight to a wired node", () => {
    const data = createMatterNetworkChartData(
      topology([
        node({ id: "36", node_id: 36, network_type: "ethernet" }),
        node({
          id: "37",
          node_id: 37,
          network_type: "ethernet",
          available: false,
        }),
        node({ id: "38", node_id: 38, network_type: "unknown" }),
      ]),
      ...chartArgs(),
      element
    );

    // an Ethernet node has no radio link, but HA reaches it over the LAN
    const online = data.links.find(
      (l) => l.source === "ha" && l.target === "36"
    )!;
    expect(online.lineStyle?.type).toBe("solid");
    expect(online.symbol).toBe("none");
    expect(online.ignoreForceLayout).toBeFalsy();

    const offline = data.links.find(
      (l) => l.source === "ha" && l.target === "37"
    )!;
    expect(offline.lineStyle?.type).toBe("dashed");

    // an unknown transport still has no path we can see
    expect(data.links.map((l) => l.target)).toEqual(["36", "37"]);
  });

  it("routes HA through the Wi-Fi access point, not the stations", () => {
    const data = createMatterNetworkChartData(
      topology(
        [
          node({
            id: "ap_112233445566",
            kind: "wifi_ap",
            network_type: "wifi",
          }),
          node({ id: "7", node_id: 7, network_type: "wifi", role: "station" }),
          node({ id: "8", node_id: 8, network_type: "wifi", role: "station" }),
        ],
        [
          connection({
            source: "7",
            target: "ap_112233445566",
            network: "wifi",
            source_to_target: { strength: "strong", rssi: -55 },
          }),
          connection({
            source: "8",
            target: "ap_112233445566",
            network: "wifi",
            source_to_target: { strength: "medium", rssi: -70 },
          }),
        ]
      ),
      ...chartArgs(),
      element
    );

    const haTargets = data.links
      .filter((l) => l.source === "ha")
      .map((l) => l.target);
    expect(haTargets).toEqual(["ap_112233445566"]);
  });

  it("adds the network name to the context when there are multiple networks", () => {
    const data = createMatterNetworkChartData(
      topology([
        node({
          id: "1",
          node_id: 1,
          ext_pan_id: "AAA",
          network_name: "NetA",
        }),
        node({
          id: "2",
          node_id: 2,
          ext_pan_id: "BBB",
          network_name: "NetB",
        }),
      ]),
      ...chartArgs(),
      element
    );

    expect(data.nodes.find((n) => n.id === "1")!.context).toBe("NetA");
    expect(data.nodes.find((n) => n.id === "2")!.context).toBe("NetB");
  });

  it("hangs the devices behind a bridge off the bridge node", () => {
    const args = chartArgs(
      {
        bridge: { id: "bridge", name: "Gateway" },
        couch: {
          id: "couch",
          name: "Couch",
          via_device_id: "bridge",
          area_id: "living_room",
        },
        window: {
          id: "window",
          name: "Window",
          name_by_user: "Bedroom window",
          via_device_id: "bridge",
        },
        disabled: {
          id: "disabled",
          name: "Disabled",
          via_device_id: "bridge",
          disabled_by: "user",
        },
        other: { id: "other", name: "Other", via_device_id: "plug" },
        plug: { id: "plug", name: "Plug" },
      },
      { living_room: { area_id: "living_room", name: "Living room" } }
    );
    const data = createMatterNetworkChartData(
      topology([
        node({
          id: "3",
          node_id: 3,
          network_type: "ethernet",
          is_bridge: true,
          ha_device_id: "bridge",
        }),
        // only a node flagged as a bridge exposes bridged devices
        node({
          id: "4",
          node_id: 4,
          network_type: "wifi",
          ha_device_id: "plug",
        }),
      ]),
      ...args,
      element,
      new Set(["3"])
    );

    // the bridge is drawn as an aggregator carrying its bridged device count
    const bridge = data.nodes.find((n) => n.id === "3")!;
    expect(bridge.category).toBe(7);
    expect(bridge.symbol).toMatch(/^image:\/\/data:image\/svg\+xml/);
    expect(decodeURIComponent(bridge.symbol!)).toContain(">2</text>");
    expect(data.nodes.find((n) => n.id === "4")!.symbol).toBe("circle");

    const bridged = data.nodes.filter((n) => n.category === 8);
    expect(bridged.map((n) => [n.id, n.name, n.context])).toEqual([
      ["bridged_couch", "Couch", "Living room"],
      ["bridged_window", "Bedroom window", undefined],
    ]);
    expect(getBridgedDeviceId("bridged_couch")).toBe("couch");
    expect(getBridgedDeviceId("3")).toBeUndefined();
    expect(data.categories).toHaveLength(9);

    const bridgedLinks = data.links.filter((l) => l.source === "3");
    expect(bridgedLinks.map((l) => l.target)).toEqual([
      "bridged_couch",
      "bridged_window",
    ]);
    // not a directional radio link, and it pulls the device to its bridge
    expect(bridgedLinks[0].symbol).toBe("none");
    expect(bridgedLinks[0].lineStyle?.type).toBe("solid");
    expect(bridgedLinks[0].ignoreForceLayout).toBeFalsy();
  });

  it("dashes the links to the devices behind an offline bridge", () => {
    const data = createMatterNetworkChartData(
      topology([
        node({
          id: "3",
          node_id: 3,
          network_type: "ethernet",
          is_bridge: true,
          available: false,
          ha_device_id: "bridge",
        }),
      ]),
      ...chartArgs({
        bridge: { id: "bridge", name: "Gateway" },
        couch: { id: "couch", name: "Couch", via_device_id: "bridge" },
      }),
      element,
      new Set(["3"])
    );

    const link = data.links.find((l) => l.target === "bridged_couch")!;
    expect(link.source).toBe("3");
    expect(link.lineStyle?.type).toBe("dashed");
  });

  it("keeps the devices behind a collapsed bridge out of the graph", () => {
    const data = createMatterNetworkChartData(
      topology([
        node({
          id: "3",
          node_id: 3,
          network_type: "ethernet",
          is_bridge: true,
          ha_device_id: "bridge",
        }),
      ]),
      ...chartArgs({
        bridge: { id: "bridge", name: "Gateway" },
        couch: { id: "couch", name: "Couch", via_device_id: "bridge" },
      }),
      element
    );

    expect(data.nodes.filter((n) => n.category === 8)).toHaveLength(0);
    expect(data.links.filter((l) => l.source === "3")).toHaveLength(0);
    // the count still tells what the bridge would expand to
    const bridge = data.nodes.find((n) => n.id === "3")!;
    expect(decodeURIComponent(bridge.symbol!)).toContain(">1</text>");
  });

  it("draws a bridge without a device without a count", () => {
    const data = createMatterNetworkChartData(
      topology([
        node({
          id: "3",
          node_id: 3,
          network_type: "ethernet",
          is_bridge: true,
        }),
      ]),
      ...chartArgs(),
      element
    );

    const bridge = data.nodes.find((n) => n.id === "3")!;
    expect(bridge.category).toBe(7);
    expect(decodeURIComponent(bridge.symbol!)).not.toContain("<text");
    expect(data.nodes.filter((n) => n.category === 8)).toHaveLength(0);
  });
});
