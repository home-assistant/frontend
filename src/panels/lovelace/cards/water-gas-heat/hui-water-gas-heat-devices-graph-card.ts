import { customElement, state } from "lit/decorators";
import { storage } from "../../../../common/decorators/storage";
import { HuiEnergyDevicesGraphCard } from "../energy/hui-energy-devices-graph-card";
import type { DevicesGraphCardConfig } from "../types";

@customElement("hui-water-devices-graph-card")
class HuiWaterDevicesGraphCard extends HuiEnergyDevicesGraphCard {
  protected readonly resource = "water";

  @state()
  @storage({
    key: "water-devices-graph-chart-type",
    state: true,
    subscribe: false,
  })
  protected _chartType?: "bar" | "pie";

  @state()
  @storage({
    key: "water-devices-pie-hidden-stats",
    state: true,
    subscribe: false,
  })
  protected _hiddenStats: string[] = [];

  public static getStubConfig(): DevicesGraphCardConfig {
    return { type: "water-devices-graph" };
  }
}

@customElement("hui-gas-devices-graph-card")
class HuiGasDevicesGraphCard extends HuiEnergyDevicesGraphCard {
  protected readonly resource = "gas";

  @state()
  @storage({
    key: "gas-devices-graph-chart-type",
    state: true,
    subscribe: false,
  })
  protected _chartType?: "bar" | "pie";

  @state()
  @storage({
    key: "gas-devices-pie-hidden-stats",
    state: true,
    subscribe: false,
  })
  protected _hiddenStats: string[] = [];

  public static getStubConfig(): DevicesGraphCardConfig {
    return { type: "gas-devices-graph" };
  }
}

@customElement("hui-heat-devices-graph-card")
class HuiHeatDevicesGraphCard extends HuiEnergyDevicesGraphCard {
  protected readonly resource = "heat";

  @state()
  @storage({
    key: "heat-devices-graph-chart-type",
    state: true,
    subscribe: false,
  })
  protected _chartType?: "bar" | "pie";

  @state()
  @storage({
    key: "heat-devices-pie-hidden-stats",
    state: true,
    subscribe: false,
  })
  protected _hiddenStats: string[] = [];

  public static getStubConfig(): DevicesGraphCardConfig {
    return { type: "heat-devices-graph" };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-water-devices-graph-card": HuiWaterDevicesGraphCard;
    "hui-gas-devices-graph-card": HuiGasDevicesGraphCard;
    "hui-heat-devices-graph-card": HuiHeatDevicesGraphCard;
  }
}
