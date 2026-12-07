import { customElement, state } from "lit/decorators";
import { storage } from "../../../../common/decorators/storage";
import { HuiEnergyDevicesDetailGraphCard } from "../energy/hui-energy-devices-detail-graph-card";
import type {
  GasDevicesDetailGraphCardConfig,
  WaterDevicesDetailGraphCardConfig,
} from "../types";

@customElement("hui-water-devices-detail-graph-card")
class HuiWaterDevicesDetailGraphCard extends HuiEnergyDevicesDetailGraphCard {
  protected readonly resource = "water";

  @state()
  @storage({
    key: "water-devices-hidden-stats",
    state: true,
    subscribe: false,
  })
  protected _hiddenStats: string[] = [];

  public static getStubConfig(): WaterDevicesDetailGraphCardConfig {
    return { type: "water-devices-detail-graph" };
  }
}

@customElement("hui-gas-devices-detail-graph-card")
class HuiGasDevicesDetailGraphCard extends HuiEnergyDevicesDetailGraphCard {
  protected readonly resource = "gas";

  // Separate from electricity: the untracked series share their ids
  @state()
  @storage({
    key: "gas-devices-hidden-stats",
    state: true,
    subscribe: false,
  })
  protected _hiddenStats: string[] = [];

  public static getStubConfig(): GasDevicesDetailGraphCardConfig {
    return { type: "gas-devices-detail-graph" };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-water-devices-detail-graph-card": HuiWaterDevicesDetailGraphCard;
    "hui-gas-devices-detail-graph-card": HuiGasDevicesDetailGraphCard;
  }
}
