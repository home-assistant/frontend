import type {
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";

export enum WaterHeaterEntityFeature {
  TARGET_TEMPERATURE = 1,
  OPERATION_MODE = 2,
  AWAY_MODE = 4,
  ON_OFF = 8,
}

export const OPERATION_MODES = [
  "electric",
  "gas",
  "heat_pump",
  "eco",
  "performance",
  "high_demand",
  "off",
] as const;

export type OperationMode = (typeof OPERATION_MODES)[number];

export type WaterHeaterEntity = HassEntityStateBase & {
  attributes: HassEntityStateAttributeBase & {
    target_temp_step?: number;
    min_temp: number;
    max_temp: number;
    current_temperature?: number;
    temperature?: number;
    target_temp_high?: number;
    target_temp_low?: number;
    operation_mode?: OperationMode;
    operation_list?: OperationMode[];
    away_mode?: "on" | "off";
  };
};

const waterHeaterOperationModeOrdering = OPERATION_MODES.reduce(
  (order, mode, index) => {
    order[mode] = index;
    return order;
  },
  {} as Record<OperationMode, number>
);

export const compareWaterHeaterOperationMode = (
  mode1: OperationMode,
  mode2: OperationMode
) =>
  waterHeaterOperationModeOrdering[mode1] -
  waterHeaterOperationModeOrdering[mode2];
