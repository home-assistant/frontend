import type { HomeAssistant } from "../types";

export interface WakeWord {
  id: string;
  name: string;
  phrase: string | null;
}

export const fetchWakeWordInfo = (
  callWS: HomeAssistant["callWS"],
  entity_id: string
) =>
  callWS<{ wake_words: WakeWord[] }>({
    type: "wake_word/info",
    entity_id,
  });
