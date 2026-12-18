import type { Connection, HassEntityState } from "home-assistant-js-websocket";
import { supportsFeature } from "../common/entity/supports-feature";
import type { HomeAssistant } from "../types";
import { UNAVAILABLE } from "./entity/entity";

export enum AssistSatelliteEntityFeature {
  ANNOUNCE = 1,
}

export interface WakeWordInterceptMessage {
  wake_word_phrase: string | null;
}

export interface WakeWordOption {
  id: string;
  wake_word: string;
  trained_languages: string[];
}

export interface AssistSatelliteConfiguration {
  active_wake_words: string[];
  available_wake_words: WakeWordOption[];
  max_active_wake_words: number;
  pipeline_entity_id: string | null;
  vad_entity_id: string | null;
}

export const interceptWakeWord = (
  connection: Connection,
  entity_id: string,
  callback: (result: WakeWordInterceptMessage) => void
) =>
  connection.subscribeMessage(callback, {
    type: "assist_satellite/intercept_wake_word",
    entity_id,
  });

export const testAssistSatelliteConnection = (
  callWS: HomeAssistant["callWS"],
  entity_id: string
) =>
  callWS<{
    status: "success" | "timeout";
  }>({
    type: "assist_satellite/test_connection",
    entity_id,
  });

export const assistSatelliteAnnounce = (
  callService: HomeAssistant["callService"],
  entity_id: string,
  args: {
    message?: string;
    media_id?: string;
    preannounce?: boolean;
    preannounce_media_id?: string;
  }
) => callService("assist_satellite", "announce", args, { entity_id });

export const fetchAssistSatelliteConfiguration = (
  callWS: HomeAssistant["callWS"],
  entity_id: string
) =>
  callWS<AssistSatelliteConfiguration>({
    type: "assist_satellite/get_configuration",
    entity_id,
  });

export const setWakeWords = (
  callWS: HomeAssistant["callWS"],
  entity_id: string,
  wake_word_ids: string[]
) =>
  callWS({
    type: "assist_satellite/set_wake_words",
    entity_id,
    wake_word_ids,
  });

export const assistSatelliteSupportsSetupFlow = (
  assistSatelliteEntity: HassEntityState | undefined
) =>
  assistSatelliteEntity &&
  assistSatelliteEntity.state !== UNAVAILABLE &&
  supportsFeature(assistSatelliteEntity, AssistSatelliteEntityFeature.ANNOUNCE);
