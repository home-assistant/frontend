import memoizeOne from "memoize-one";
import type { HassConfig } from "home-assistant-js-websocket";
import type { CloudStatus } from "../../../../data/cloud";
import { isComponentLoaded } from "../../../../common/config/is_component_loaded";

export const getAvailableAssistants = memoizeOne(
  (cloudStatus: CloudStatus | undefined, config: HassConfig) => {
    const showAssistants: string[] = [];

    if (isComponentLoaded(config, "conversation")) {
      showAssistants.push("conversation");
    }

    if (cloudStatus?.logged_in) {
      if (cloudStatus.prefs.alexa_enabled) {
        showAssistants.push("cloud.alexa");
      }
      if (cloudStatus.prefs.google_enabled) {
        showAssistants.push("cloud.google_assistant");
      }
    }

    return showAssistants;
  }
);
