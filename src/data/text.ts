import type {
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";
import type { HomeAssistant } from "../types";

interface TextEntityAttributes extends HassEntityStateAttributeBase {
  min?: number;
  max?: number;
  pattern?: string;
  mode?: "text" | "password";
}

export interface TextEntity extends HassEntityStateBase {
  attributes: TextEntityAttributes;
}

export const setValue = (
  callService: HomeAssistant["callService"],
  entity: string,
  value: string
) => callService("text", "set_value", { value }, { entity_id: entity });
