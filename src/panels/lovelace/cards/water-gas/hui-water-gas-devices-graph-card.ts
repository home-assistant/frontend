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

declare global {
  interface HTMLElementTagNameMap {
    "hui-water-devices-graph-card": HuiWaterDevicesGraphCard;
    "hui-gas-devices-graph-card": HuiGasDevicesGraphCard;
  }
}
